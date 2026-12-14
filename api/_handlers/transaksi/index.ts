import type { IncomingMessage, ServerResponse } from 'node:http';
import { normalizeMemberCode } from '../../_lib/auth.js';
import { readJsonBody, sendError, sendJson } from '../../_lib/http.js';
import { ensureMethod, requireOwnerSession } from '../../_lib/session.js';
import { getSupabaseAdmin } from '../../_lib/supabase.js';

interface TransaksiBody {
  kode?: unknown;
  harga?: unknown;
  metode?: unknown;
  poin_diminta?: unknown;
  pakai_maks?: unknown;
}

function mapRpcError(message: string): {
  status: number;
  kode: string;
  pesan: string;
  maks?: number;
} {
  if (message.includes('MEMBER_TIDAK_ADA')) {
    return { status: 404, kode: 'MEMBER_TIDAK_ADA', pesan: 'Member tidak ditemukan.' };
  }
  if (message.includes('MEMBER_NONAKTIF')) {
    return { status: 403, kode: 'MEMBER_NONAKTIF', pesan: 'Member nonaktif tidak dapat bertransaksi.' };
  }
  if (message.includes('HARGA_TIDAK_VALID')) {
    return { status: 400, kode: 'HARGA_TIDAK_VALID', pesan: 'Harga jasa harus kelipatan Rp500.' };
  }
  if (message.includes('METODE_TIDAK_VALID')) {
    return { status: 400, kode: 'METODE_TIDAK_VALID', pesan: 'Metode pembayaran harus cash atau qris.' };
  }
  if (message.includes('POIN_TIDAK_VALID')) {
    return { status: 400, kode: 'POIN_TIDAK_VALID', pesan: 'Jumlah poin tidak valid.' };
  }
  const batasMatch = message.match(/POIN_MELEBIHI_BATAS:(\d+)/);
  if (batasMatch) {
    const maks = Number(batasMatch[1]);
    return {
      status: 422,
      kode: 'POIN_MELEBIHI_BATAS',
      pesan: `Maksimal ${maks} poin.`,
      maks,
    };
  }
  if (message.includes('POIN_TIDAK_CUKUP')) {
    return { status: 409, kode: 'POIN_TIDAK_CUKUP', pesan: 'Poin aktif tidak mencukupi.' };
  }
  return { status: 500, kode: 'KESALAHAN_SERVER', pesan: 'Gagal mencatat transaksi.' };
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
    const metode = typeof body.metode === 'string' ? body.metode : '';
    const pakaiMaks = Boolean(body.pakai_maks);
    const poinDiminta =
      body.poin_diminta === undefined || body.poin_diminta === null
        ? 0
        : Number(body.poin_diminta);

    if (!Number.isInteger(harga) || !Number.isInteger(poinDiminta)) {
      sendError(res, 400, 'INPUT_TIDAK_VALID', 'Harga dan poin harus bilangan bulat.');
      return;
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase.rpc('catat_transaksi', {
      p_kode: kode,
      p_harga: harga,
      p_metode: metode,
      p_poin_diminta: poinDiminta,
      p_pakai_maks: pakaiMaks,
    });

    if (error) {
      const mapped = mapRpcError(error.message ?? '');
      sendError(res, mapped.status, mapped.kode, mapped.pesan, mapped.maks);
      return;
    }

    sendJson(res, 201, {
      kode,
      ...((data as Record<string, unknown>) ?? {}),
    });
  } catch (err) {
    console.error('POST /api/transaksi error:', err);
    sendError(res, 500, 'KESALAHAN_SERVER', 'Terjadi kesalahan pada server.');
  }
}
