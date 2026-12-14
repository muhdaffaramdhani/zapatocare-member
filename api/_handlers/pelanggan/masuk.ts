import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  CUSTOMER_COOKIE_NAME,
  CUSTOMER_TTL_SECONDS,
  buildSessionCookie,
  isLockedOut,
  isValidPin,
  nextLockoutState,
  normalizeMemberCode,
  signCustomerToken,
  verifyPin,
} from '../../_lib/auth.js';
import { appendSetCookie, readJsonBody, sendError, sendJson } from '../../_lib/http.js';
import { decryptQrPayload } from '../../_lib/qr.js';
import { ensureMethod } from '../../_lib/session.js';
import { getSupabaseAdmin } from '../../_lib/supabase.js';

interface PelangganMasukBody {
  kode?: unknown;
  token?: unknown;
  pin?: unknown;
}

const UNIFORM_AUTH_ERROR = 'Kode member atau PIN salah.';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!ensureMethod(req, res, 'POST')) return;

  try {
    const body = await readJsonBody<PelangganMasukBody>(req);
    const decodedToken =
      typeof body.token === 'string' && body.token.trim()
        ? decryptQrPayload(body.token.trim())
        : null;
    const kode = decodedToken ? decodedToken.kode : normalizeMemberCode(body.kode);
    if (!kode) {
      sendError(res, 401, 'KREDENSIAL_SALAH', UNIFORM_AUTH_ERROR);
      return;
    }

    const supabase = getSupabaseAdmin();
    const { data: member, error } = await supabase
      .from('members')
      .select('id, kode, nama, status, pin_hash, pin_gagal, pin_terkunci_sampai')
      .eq('kode', kode)
      .maybeSingle();

    if (error || !member) {
      sendError(res, 401, 'KREDENSIAL_SALAH', UNIFORM_AUTH_ERROR);
      return;
    }

    if (member.status !== 'aktif') {
      sendError(res, 403, 'MEMBER_NONAKTIF', 'Akun member sedang nonaktif.');
      return;
    }

    // Login pertama kali: belum pernah membuat PIN
    if (!member.pin_hash) {
      sendJson(res, 200, {
        perlu_buat_pin: true,
        kode: member.kode,
        nama: member.nama,
      });
      return;
    }

    if (isLockedOut(member.pin_terkunci_sampai)) {
      sendError(res, 429, 'AKUN_TERKUNCI', 'Terlalu banyak percobaan. Coba lagi dalam 5 menit.');
      return;
    }

    if (!isValidPin(body.pin)) {
      sendError(res, 401, 'KREDENSIAL_SALAH', UNIFORM_AUTH_ERROR);
      return;
    }

    const match = await verifyPin(body.pin, member.pin_hash);
    if (!match) {
      const next = nextLockoutState(member.pin_gagal);
      await supabase
        .from('members')
        .update({
          pin_gagal: next.pin_gagal,
          pin_terkunci_sampai: next.pin_terkunci_sampai,
        })
        .eq('id', member.id);

      if (next.locked) {
        sendError(res, 429, 'AKUN_TERKUNCI', 'Terlalu banyak percobaan. Coba lagi dalam 5 menit.');
        return;
      }
      sendError(res, 401, 'KREDENSIAL_SALAH', UNIFORM_AUTH_ERROR);
      return;
    }

    await supabase
      .from('members')
      .update({ pin_gagal: 0, pin_terkunci_sampai: null })
      .eq('id', member.id);

    const token = await signCustomerToken({ memberId: member.id, kode: member.kode });
    appendSetCookie(res, buildSessionCookie(CUSTOMER_COOKIE_NAME, token, CUSTOMER_TTL_SECONDS));
    sendJson(res, 200, {
      ok: true,
      perlu_buat_pin: false,
      kode: member.kode,
      nama: member.nama,
    });
  } catch (err) {
    console.error('pelanggan/masuk error:', err);
    sendError(res, 500, 'KESALAHAN_SERVER', 'Terjadi kesalahan pada server.');
  }
}
