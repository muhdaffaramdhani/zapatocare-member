import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  OWNER_COOKIE_NAME,
  OWNER_TTL_SECONDS,
  buildSessionCookie,
  isLockedOut,
  isValidPin,
  nextLockoutState,
  signOwnerToken,
  verifyPin,
} from '../../_lib/auth.js';
import { appendSetCookie, readJsonBody, sendError, sendJson } from '../../_lib/http.js';
import { ensureMethod } from '../../_lib/session.js';
import { getSupabaseAdmin } from '../../_lib/supabase.js';

interface OwnerMasukBody {
  pin?: unknown;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!ensureMethod(req, res, 'POST')) return;

  try {
    const body = await readJsonBody<OwnerMasukBody>(req);
    if (!isValidPin(body.pin)) {
      sendError(res, 400, 'PIN_TIDAK_VALID', 'PIN harus berupa 6 digit angka.');
      return;
    }

    const supabase = getSupabaseAdmin();
    const { data: owner, error } = await supabase
      .from('owner_auth')
      .select('id, pin_hash, pin_gagal, pin_terkunci_sampai')
      .eq('id', 1)
      .single();

    if (error || !owner) {
      sendError(res, 500, 'OWNER_BELUM_DISETUP', 'Akun owner belum diinisialisasi.');
      return;
    }

    if (isLockedOut(owner.pin_terkunci_sampai)) {
      sendError(res, 429, 'AKUN_TERKUNCI', 'Terlalu banyak percobaan. Coba lagi dalam 5 menit.');
      return;
    }

    const match = await verifyPin(body.pin, owner.pin_hash);
    if (!match) {
      const next = nextLockoutState(owner.pin_gagal);
      await supabase
        .from('owner_auth')
        .update({
          pin_gagal: next.pin_gagal,
          pin_terkunci_sampai: next.pin_terkunci_sampai,
        })
        .eq('id', 1);

      if (next.locked) {
        sendError(res, 429, 'AKUN_TERKUNCI', 'Terlalu banyak percobaan. Coba lagi dalam 5 menit.');
        return;
      }
      sendError(res, 401, 'PIN_SALAH', 'PIN owner salah.');
      return;
    }

    await supabase
      .from('owner_auth')
      .update({ pin_gagal: 0, pin_terkunci_sampai: null })
      .eq('id', 1);

    const token = await signOwnerToken();
    appendSetCookie(res, buildSessionCookie(OWNER_COOKIE_NAME, token, OWNER_TTL_SECONDS));
    sendJson(res, 200, { ok: true });
  } catch (err) {
    console.error('owner/masuk error:', err);
    sendError(res, 500, 'KESALAHAN_SERVER', 'Terjadi kesalahan pada server.');
  }
}
