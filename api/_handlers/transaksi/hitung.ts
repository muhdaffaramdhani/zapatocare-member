import type { IncomingMessage, ServerResponse } from 'node:http';
import { HitungError, hitungTransaksi } from '../../../src/shared/hitung.js';
import type { MetodePembayaran } from '../../../src/shared/types.js';
import { normalizeMemberCode } from '../../_lib/auth.js';
import { readJsonBody, sendError, sendJson } from '../../_lib/http.js';
import { fetchSettings, getJakartaToday } from '../../_lib/member-helpers.js';
import { ensureMethod, requireOwnerSession } from '../../_lib/session.js';
import { getSupabaseAdmin } from '../../_lib/supabase.js';

interface TransaksiBody {
  kode?: unknown;
  harga?: unknown;
  metode?: unknown;
  poin_diminta?: unknown;
  pakai_maks?: unknown;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!ensureMethod(req, res, 'POST')) return;
  if (!(await requireOwnerSession(req, res))) return;

  try {
    const body = await readJsonBody<TransaksiBody>(req);
    const kode = normalizeMemberCode(body.kode);
    if (!kode) {
      sendError(res, 400, 'KODE_TIDAK_VALID', 'Kode member tidak valid.');
      return;
    }

    const harga = typeof body.harga === 'number' ? body.harga : Number(body.harga);
    const metode = body.metode as MetodePembayaran;
    const pakaiMaks = Boolean(body.pakai_maks);
    const poinDiminta =
      body.poin_diminta === undefined || body.poin_diminta === null
        ? 0
        : Number(body.poin_diminta);

    const supabase = getSupabaseAdmin();
    const { data: member, error: memberError } = await supabase
      .from('members')
      .select('id, status')
      .eq('kode', kode)
      .maybeSingle();

    if (memberError || !member) {
      sendError(res, 404, 'MEMBER_TIDAK_ADA', 'Member tidak ditemukan.');
      return;
    }
    if (member.status !== 'aktif') {
      sendError(res, 403, 'MEMBER_NONAKTIF', 'Member nonaktif tidak dapat bertransaksi.');
      return;
    }

    const todayYmd = getJakartaToday();
    const [settings, txRes] = await Promise.all([
      fetchSettings(),
      supabase
        .from('transactions')
        .select('sisa_poin')
        .eq('member_id', member.id)
        .gte('tanggal_hangus', todayYmd),
    ]);

    if (txRes.error) {
      sendError(res, 500, 'GAGAL_MUAT', 'Gagal menghitung poin aktif member.');
      return;
    }

    const poinAktif = (txRes.data ?? []).reduce((sum, row) => sum + (row.sisa_poin ?? 0), 0);
    const hasil = hitungTransaksi({
      hargaJasa: harga,
      poinAktif,
      metode,
      poinDiminta,
      pakaiMaks,
      settings,
    });

    sendJson(res, 200, {
      kode,
      poin_aktif: poinAktif,
      ...hasil,
    });
  } catch (err) {
    if (err instanceof HitungError) {
      const status = err.kode === 'POIN_MELEBIHI_BATAS' ? 422 : 400;
      sendError(res, status, err.kode, err.message, err.maks);
      return;
    }
    console.error('POST /api/transaksi/hitung error:', err);
    sendError(res, 500, 'KESALAHAN_SERVER', 'Terjadi kesalahan pada server.');
  }
}
