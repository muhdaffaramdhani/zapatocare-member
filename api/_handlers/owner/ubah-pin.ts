import type { IncomingMessage, ServerResponse } from 'node:http';
import { hashPin, isValidPin, verifyPin } from '../../_lib/auth.js';
import { readJsonBody, sendError, sendJson } from '../../_lib/http.js';
import { ensureMethod, requireOwnerSession } from '../../_lib/session.js';
import { getSupabaseAdmin } from '../../_lib/supabase.js';

interface UbahPinBody {
  pin_lama?: unknown;
  pin_baru?: unknown;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!ensureMethod(req, res, 'POST')) return;
  if (!(await requireOwnerSession(req, res))) return;

  try {
    const body = await readJsonBody<UbahPinBody>(req);
    if (!isValidPin(body.pin_lama) || !isValidPin(body.pin_baru)) {
      sendError(res, 400, 'PIN_TIDAK_VALID', 'PIN lama dan PIN baru harus 6 digit angka.');
      return;
    }

    const supabase = getSupabaseAdmin();
    const { data: owner, error } = await supabase
      .from('owner_auth')
      .select('pin_hash')
      .eq('id', 1)
      .single();

    if (error || !owner) {
      sendError(res, 500, 'OWNER_BELUM_DISETUP', 'Akun owner belum diinisialisasi.');
      return;
    }

    const match = await verifyPin(body.pin_lama, owner.pin_hash);
    if (!match) {
      sendError(res, 401, 'PIN_SALAH', 'PIN lama salah.');
      return;
    }

    const newHash = await hashPin(body.pin_baru);
    const { error: updateError } = await supabase
      .from('owner_auth')
      .update({
        pin_hash: newHash,
        pin_gagal: 0,
        pin_terkunci_sampai: null,
      })
      .eq('id', 1);

    if (updateError) {
      sendError(res, 500, 'GAGAL_SIMPAN', 'Gagal menyimpan PIN baru.');
      return;
    }

    sendJson(res, 200, { ok: true });
  } catch (err) {
    console.error('owner/ubah-pin error:', err);
    sendError(res, 500, 'KESALAHAN_SERVER', 'Terjadi kesalahan pada server.');
  }
}
