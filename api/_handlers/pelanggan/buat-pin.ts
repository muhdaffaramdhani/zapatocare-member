import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  CUSTOMER_COOKIE_NAME,
  CUSTOMER_TTL_SECONDS,
  buildSessionCookie,
  hashPin,
  isValidPin,
  normalizeMemberCode,
  signCustomerToken,
} from '../../_lib/auth.js';
import { appendSetCookie, readJsonBody, sendError, sendJson } from '../../_lib/http.js';
import { ensureMethod } from '../../_lib/session.js';
import { getSupabaseAdmin } from '../../_lib/supabase.js';

interface BuatPinBody {
  kode?: unknown;
  pin?: unknown;
  pin_ulang?: unknown;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!ensureMethod(req, res, 'POST')) return;

  try {
    const body = await readJsonBody<BuatPinBody>(req);
    const kode = normalizeMemberCode(body.kode);
    if (!kode) {
      sendError(res, 400, 'KODE_TIDAK_VALID', 'Kode member tidak valid.');
      return;
    }
    if (!isValidPin(body.pin)) {
      sendError(res, 400, 'PIN_TIDAK_VALID', 'PIN harus berupa 6 digit angka.');
      return;
    }
    if (body.pin !== body.pin_ulang) {
      sendError(res, 400, 'PIN_TIDAK_COCOK', 'Konfirmasi PIN tidak cocok.');
      return;
    }

    const supabase = getSupabaseAdmin();
    const { data: member, error } = await supabase
      .from('members')
      .select('id, kode, nama, status, pin_hash')
      .eq('kode', kode)
      .maybeSingle();

    if (error || !member) {
      sendError(res, 404, 'MEMBER_TIDAK_ADA', 'Member tidak ditemukan.');
      return;
    }
    if (member.status !== 'aktif') {
      sendError(res, 403, 'MEMBER_NONAKTIF', 'Akun member sedang nonaktif.');
      return;
    }
    if (member.pin_hash !== null) {
      sendError(res, 409, 'PIN_SUDAH_ADA', 'PIN sudah pernah dibuat. Gunakan halaman masuk.');
      return;
    }

    const pinHash = await hashPin(body.pin);
    const { error: updateError } = await supabase
      .from('members')
      .update({
        pin_hash: pinHash,
        pin_gagal: 0,
        pin_terkunci_sampai: null,
      })
      .eq('id', member.id)
      .is('pin_hash', null);

    if (updateError) {
      sendError(res, 500, 'GAGAL_SIMPAN', 'Gagal menyimpan PIN.');
      return;
    }

    const token = await signCustomerToken({ memberId: member.id, kode: member.kode });
    appendSetCookie(res, buildSessionCookie(CUSTOMER_COOKIE_NAME, token, CUSTOMER_TTL_SECONDS));
    sendJson(res, 200, {
      ok: true,
      kode: member.kode,
      nama: member.nama,
    });
  } catch (err) {
    console.error('pelanggan/buat-pin error:', err);
    sendError(res, 500, 'KESALAHAN_SERVER', 'Terjadi kesalahan pada server.');
  }
}
