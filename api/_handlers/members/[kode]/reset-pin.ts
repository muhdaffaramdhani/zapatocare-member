import type { IncomingMessage, ServerResponse } from 'node:http';
import { normalizeMemberCode } from '../../../_lib/auth.js';
import { sendError, sendJson } from '../../../_lib/http.js';
import { getRouteParam } from '../../../_lib/member-helpers.js';
import { ensureMethod, requireOwnerSession } from '../../../_lib/session.js';
import { getSupabaseAdmin } from '../../../_lib/supabase.js';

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

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('members')
      .update({
        pin_hash: null,
        pin_gagal: 0,
        pin_terkunci_sampai: null,
      })
      .eq('kode', kode)
      .select('id, kode')
      .maybeSingle();

    if (error) {
      sendError(res, 500, 'GAGAL_RESET', 'Gagal mereset PIN member.');
      return;
    }
    if (!data) {
      sendError(res, 404, 'MEMBER_TIDAK_ADA', 'Member tidak ditemukan.');
      return;
    }

    sendJson(res, 200, { ok: true, kode: data.kode });
  } catch (err) {
    console.error('POST /api/members/:kode/reset-pin error:', err);
    sendError(res, 500, 'KESALAHAN_SERVER', 'Terjadi kesalahan pada server.');
  }
}
