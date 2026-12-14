import type { IncomingMessage, ServerResponse } from 'node:http';
import { hashPin, isValidPin, verifyPin } from '../../_lib/auth.js';
import { readJsonBody, sendError, sendJson } from '../../_lib/http.js';
import { ensureMethod, requireCustomerSession } from '../../_lib/session.js';
import { getSupabaseAdmin } from '../../_lib/supabase.js';

interface UbahPinBody {
  pin_lama?: unknown;
  pin_baru?: unknown;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!ensureMethod(req, res, 'POST')) return;
  const session = await requireCustomerSession(req, res);
  if (!session) return;

  try {
    const body = await readJsonBody<UbahPinBody>(req);
    if (!isValidPin(body.pin_lama) || !isValidPin(body.pin_baru)) {
      sendError(res, 400, 'PIN_TIDAK_VALID', 'PIN lama dan PIN baru harus 6 digit angka.');
      return;
    }

    const supabase = getSupabaseAdmin();
    const { data: member, error } = await supabase
      .from('members')
      .select('id, pin_hash')
      .eq('id', session.memberId)
      .maybeSingle();

    if (error || !member || !member.pin_hash) {
      sendError(res, 401, 'TIDAK_TEROTORISASI', 'Akun member tidak valid.');
      return;
    }

    const match = await verifyPin(body.pin_lama, member.pin_hash);
    if (!match) {
      sendError(res, 401, 'PIN_SALAH', 'PIN lama salah.');
      return;
    }

    const newHash = await hashPin(body.pin_baru);
    const { error: updateError } = await supabase
      .from('members')
      .update({ pin_hash: newHash, pin_gagal: 0, pin_terkunci_sampai: null })
      .eq('id', member.id);

    if (updateError) {
      sendError(res, 500, 'GAGAL_SIMPAN', 'Gagal menyimpan PIN baru.');
      return;
    }

    sendJson(res, 200, { ok: true });
  } catch (err) {
    console.error('pelanggan/ubah-pin error:', err);
    sendError(res, 500, 'KESALAHAN_SERVER', 'Terjadi kesalahan pada server.');
  }
}
