import type { IncomingMessage, ServerResponse } from 'node:http';
import { normalizeMemberCode } from '../../../_lib/auth.js';
import { readJsonBody, sendError, sendJson } from '../../../_lib/http.js';
import { getRouteParam } from '../../../_lib/member-helpers.js';
import { encryptQrPayload } from '../../../_lib/qr.js';
import { ensureMethod, requireOwnerSession } from '../../../_lib/session.js';
import { getSupabaseAdmin } from '../../../_lib/supabase.js';

interface TerbitkanKartuBody {
  jenis?: unknown;
  cara?: unknown;
}

function mapKartuRpcError(message: string): { status: number; kode: string; pesan: string } {
  if (message.includes('MEMBER_TIDAK_ADA')) {
    return { status: 404, kode: 'MEMBER_TIDAK_ADA', pesan: 'Member tidak ditemukan.' };
  }
  if (message.includes('MEMBER_NONAKTIF')) {
    return { status: 403, kode: 'MEMBER_NONAKTIF', pesan: 'Member nonaktif tidak dapat menerbitkan kartu.' };
  }
  if (message.includes('POIN_TIDAK_CUKUP')) {
    return { status: 422, kode: 'POIN_TIDAK_CUKUP', pesan: 'Poin aktif tidak mencukupi.' };
  }
  if (message.includes('INPUT_TIDAK_VALID')) {
    return { status: 400, kode: 'INPUT_TIDAK_VALID', pesan: 'Jenis kartu atau cara bayar tidak valid.' };
  }
  return { status: 500, kode: 'KESALAHAN_SERVER', pesan: 'Gagal menerbitkan kartu fisik.' };
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!ensureMethod(req, res, 'POST')) return;
  if (!(await requireOwnerSession(req, res))) return;

  try {
    const rawKode = getRouteParam(req, 'kode', 1);
    const kode = normalizeMemberCode(rawKode);
    if (!kode) {
      sendError(res, 400, 'KODE_TIDAK_VALID', 'Kode member tidak valid.');
      return;
    }

    const body = await readJsonBody<TerbitkanKartuBody>(req);
    const jenis = typeof body.jenis === 'string' ? body.jenis : '';
    const cara = typeof body.cara === 'string' ? body.cara : '';

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase.rpc('terbitkan_kartu', {
      p_kode: kode,
      p_jenis: jenis,
      p_cara: cara,
    });

    if (error) {
      const mapped = mapKartuRpcError(error.message ?? '');
      sendError(res, mapped.status, mapped.kode, mapped.pesan);
      return;
    }

    const { data: member } = await supabase
      .from('members')
      .select('qr_versi')
      .eq('kode', kode)
      .single();

    const qrVersi = member?.qr_versi ?? 1;
    sendJson(res, 201, {
      kode,
      ...((data as Record<string, unknown>) ?? {}),
      qr_versi: qrVersi,
      qr: encryptQrPayload(kode, qrVersi),
    });
  } catch (err) {
    console.error('POST /api/members/:kode/kartu error:', err);
    sendError(res, 500, 'KESALAHAN_SERVER', 'Terjadi kesalahan pada server.');
  }
}
