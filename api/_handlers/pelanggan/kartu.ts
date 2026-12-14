import type { IncomingMessage, ServerResponse } from 'node:http';
import { sendError, sendJson } from '../../_lib/http.js';
import {
  type MemberRow,
  type TransactionRow,
  computeMemberSummary,
  fetchSettings,
} from '../../_lib/member-helpers.js';
import { encryptQrPayload } from '../../_lib/qr.js';
import { ensureMethod, requireCustomerSession } from '../../_lib/session.js';
import { getSupabaseAdmin } from '../../_lib/supabase.js';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!ensureMethod(req, res, 'GET')) return;
  const session = await requireCustomerSession(req, res);
  if (!session) return;

  try {
    const supabase = getSupabaseAdmin();
    const { data: memberData, error: memberError } = await supabase
      .from('members')
      .select('id, kode, nama, status, qr_versi, dibuat_pada')
      .eq('id', session.memberId)
      .maybeSingle();

    if (memberError || !memberData) {
      sendError(res, 404, 'MEMBER_TIDAK_ADA', 'Member tidak ditemukan.');
      return;
    }

    const member = memberData as MemberRow;
    const [settings, txRes] = await Promise.all([
      fetchSettings(),
      supabase
        .from('transactions')
        .select(
          'id, member_id, tanggal, harga_jasa, potongan_rupiah, nominal, metode, poin_didapat, sisa_poin, tanggal_hangus'
        )
        .eq('member_id', member.id)
        .order('tanggal', { ascending: false }),
    ]);

    if (txRes.error) {
      sendError(res, 500, 'GAGAL_MUAT', 'Gagal memuat data kartu member.');
      return;
    }

    const transactions = (txRes.data ?? []) as TransactionRow[];
    const summary = computeMemberSummary(member, transactions, settings);

    sendJson(res, 200, {
      ...summary,
      batas_pengingat_hari: settings.batas_pengingat_hari,
      nilai_tukar_poin: settings.nilai_tukar_poin,
      qr: encryptQrPayload(member.kode, member.qr_versi),
      riwayat_terbaru: transactions.slice(0, 3),
      grafik_poin: transactions.map((t) => ({
        tanggal: t.tanggal,
        poin_didapat: t.poin_didapat,
      })),
    });
  } catch (err) {
    console.error('GET /api/pelanggan/kartu error:', err);
    sendError(res, 500, 'KESALAHAN_SERVER', 'Terjadi kesalahan pada server.');
  }
}
