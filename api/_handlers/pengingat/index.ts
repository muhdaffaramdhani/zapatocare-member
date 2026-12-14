import type { IncomingMessage, ServerResponse } from 'node:http';
import { formatPesanPengingat } from '../../../src/shared/format.js';
import { sendError, sendJson } from '../../_lib/http.js';
import {
  type MemberRow,
  type TransactionRow,
  computeMemberSummary,
  fetchSettings,
  getJakartaToday,
} from '../../_lib/member-helpers.js';
import { ensureMethod, requireOwnerSession } from '../../_lib/session.js';
import { getSupabaseAdmin } from '../../_lib/supabase.js';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!ensureMethod(req, res, 'GET')) return;
  if (!(await requireOwnerSession(req, res))) return;

  try {
    const supabase = getSupabaseAdmin();
    const [settings, membersRes, txRes] = await Promise.all([
      fetchSettings(),
      supabase
        .from('members')
        .select('id, kode, nama, status, qr_versi, dibuat_pada')
        .eq('status', 'aktif'),
      supabase
        .from('transactions')
        .select(
          'id, member_id, tanggal, harga_jasa, potongan_rupiah, nominal, metode, poin_didapat, sisa_poin, tanggal_hangus'
        ),
    ]);

    if (membersRes.error || txRes.error) {
      sendError(res, 500, 'GAGAL_MUAT', 'Gagal memuat daftar pengingat.');
      return;
    }

    const txByMember = new Map<string, TransactionRow[]>();
    for (const tx of (txRes.data ?? []) as TransactionRow[]) {
      const list = txByMember.get(tx.member_id) ?? [];
      list.push(tx);
      txByMember.set(tx.member_id, list);
    }

    const todayYmd = getJakartaToday();
    const items = ((membersRes.data ?? []) as MemberRow[])
      .map((m) => computeMemberSummary(m, txByMember.get(m.id) ?? [], settings, todayYmd))
      .filter((m) => m.perlu_diingatkan)
      .sort((a, b) => (b.hari_sejak_order ?? 0) - (a.hari_sejak_order ?? 0))
      .map((m) => ({
        ...m,
        pesan: formatPesanPengingat(m.nama, m.poin_aktif),
      }));

    sendJson(res, 200, {
      batas_pengingat_hari: settings.batas_pengingat_hari,
      total: items.length,
      items,
    });
  } catch (err) {
    console.error('GET /api/pengingat error:', err);
    sendError(res, 500, 'KESALAHAN_SERVER', 'Terjadi kesalahan pada server.');
  }
}
