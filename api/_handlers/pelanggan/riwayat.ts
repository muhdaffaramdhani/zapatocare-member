import type { IncomingMessage, ServerResponse } from 'node:http';
import { formatBulanTahun } from '../../../src/shared/format.js';
import { sendError, sendJson } from '../../_lib/http.js';
import { type TransactionRow, getQueryParams } from '../../_lib/member-helpers.js';
import { ensureMethod, requireCustomerSession } from '../../_lib/session.js';
import { getSupabaseAdmin } from '../../_lib/supabase.js';

interface RedemptionRow {
  id: string;
  tanggal: string;
  poin: number;
  potongan_rupiah: number;
  transaction_id: string | null;
  kartu_id: string | null;
}

interface RiwayatItem {
  id: string;
  jenis: 'transaksi' | 'pakai_poin';
  tanggal: string;
  harga_jasa?: number;
  potongan_rupiah: number;
  nominal?: number;
  metode?: 'cash' | 'qris';
  poin_didapat?: number;
  poin_dipakai: number;
  sumber?: 'transaksi' | 'kartu_fisik';
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!ensureMethod(req, res, 'GET')) return;
  const session = await requireCustomerSession(req, res);
  if (!session) return;

  try {
    const params = getQueryParams(req);
    const jenis = params.get('jenis') === 'pakai' ? 'pakai' : 'semua';

    const supabase = getSupabaseAdmin();
    const [txRes, redRes] = await Promise.all([
      supabase
        .from('transactions')
        .select(
          'id, member_id, tanggal, harga_jasa, potongan_rupiah, nominal, metode, poin_didapat, sisa_poin, tanggal_hangus'
        )
        .eq('member_id', session.memberId)
        .order('tanggal', { ascending: false }),
      supabase
        .from('redemptions')
        .select('id, tanggal, poin, potongan_rupiah, transaction_id, kartu_id')
        .eq('member_id', session.memberId)
        .order('tanggal', { ascending: false }),
    ]);

    if (txRes.error || redRes.error) {
      sendError(res, 500, 'GAGAL_MUAT', 'Gagal memuat riwayat member.');
      return;
    }

    const redByTxId = new Map<string, RedemptionRow>();
    const cardRedemptions: RedemptionRow[] = [];
    for (const r of (redRes.data ?? []) as RedemptionRow[]) {
      if (r.transaction_id) {
        redByTxId.set(r.transaction_id, r);
      } else if (r.kartu_id) {
        cardRedemptions.push(r);
      }
    }

    const items: RiwayatItem[] = [];
    for (const tx of (txRes.data ?? []) as TransactionRow[]) {
      const red = redByTxId.get(tx.id);
      const poinDipakai = red?.poin ?? 0;
      if (jenis === 'pakai' && poinDipakai === 0) continue;

      items.push({
        id: tx.id,
        jenis: poinDipakai > 0 ? 'pakai_poin' : 'transaksi',
        tanggal: tx.tanggal,
        harga_jasa: tx.harga_jasa,
        potongan_rupiah: tx.potongan_rupiah,
        nominal: tx.nominal,
        metode: tx.metode,
        poin_didapat: tx.poin_didapat,
        poin_dipakai: poinDipakai,
        sumber: 'transaksi',
      });
    }

    for (const cr of cardRedemptions) {
      items.push({
        id: cr.id,
        jenis: 'pakai_poin',
        tanggal: cr.tanggal,
        potongan_rupiah: cr.potongan_rupiah,
        poin_dipakai: cr.poin,
        sumber: 'kartu_fisik',
      });
    }

    items.sort((a, b) => (a.tanggal < b.tanggal ? 1 : a.tanggal > b.tanggal ? -1 : 0));

    const groupsMap = new Map<string, RiwayatItem[]>();
    for (const item of items) {
      const label = formatBulanTahun(item.tanggal);
      const bucket = groupsMap.get(label) ?? [];
      bucket.push(item);
      groupsMap.set(label, bucket);
    }

    const groups = Array.from(groupsMap.entries()).map(([bulan, list]) => ({
      bulan,
      items: list,
    }));

    sendJson(res, 200, { jenis, groups });
  } catch (err) {
    console.error('GET /api/pelanggan/riwayat error:', err);
    sendError(res, 500, 'KESALAHAN_SERVER', 'Terjadi kesalahan pada server.');
  }
}
