import type { IncomingMessage, ServerResponse } from 'node:http';
import { readJsonBody, sendError, sendJson } from '../../_lib/http.js';
import {
  type MemberRow,
  type TransactionRow,
  computeMemberSummary,
  fetchSettings,
} from '../../_lib/member-helpers.js';
import { decryptQrPayload } from '../../_lib/qr.js';
import { ensureMethod, requireOwnerSession } from '../../_lib/session.js';
import { getSupabaseAdmin } from '../../_lib/supabase.js';

interface ScanBody {
  payload?: unknown;
}

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 30;
const scanHits = new Map<string, { count: number; resetAt: number }>();

function checkScanRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = scanHits.get(key);
  if (!entry || now > entry.resetAt) {
    scanHits.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_MAX_REQUESTS) {
    return false;
  }
  entry.count += 1;
  return true;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!ensureMethod(req, res, 'POST')) return;
  if (!(await requireOwnerSession(req, res))) return;

  const forwarded = req.headers['x-forwarded-for'];
  const clientIp =
    typeof forwarded === 'string'
      ? forwarded.split(',')[0].trim()
      : req.socket?.remoteAddress ?? 'local';

  if (!checkScanRateLimit(clientIp)) {
    sendError(res, 429, 'TERLALU_BANYAK_SCAN', 'Terlalu banyak pemindaian. Coba lagi sebentar.');
    return;
  }

  try {
    const body = await readJsonBody<ScanBody>(req);
    const payload = typeof body.payload === 'string' ? body.payload.trim() : '';
    const decoded = decryptQrPayload(payload);

    if (!decoded) {
      sendError(res, 404, 'QR_TIDAK_VALID', 'QR tidak valid atau sudah kedaluwarsa.');
      return;
    }

    const supabase = getSupabaseAdmin();
    const { data: memberData, error: memberError } = await supabase
      .from('members')
      .select('id, kode, nama, status, qr_versi, dibuat_pada')
      .eq('kode', decoded.kode)
      .maybeSingle();

    if (memberError || !memberData || memberData.qr_versi !== decoded.qrVersi) {
      sendError(res, 404, 'QR_TIDAK_VALID', 'QR tidak valid atau sudah kedaluwarsa.');
      return;
    }

    const member = memberData as MemberRow;
    const [settings, txRes] = await Promise.all([
      fetchSettings(),
      supabase
        .from('transactions')
        .select(
          'id, member_id, tanggal, harga_jasa, potongan_rupiah, nominal, metode, poin_didapat, sisa_poin, tanggal_hangus'
        )
        .eq('member_id', member.id),
    ]);

    if (txRes.error) {
      sendError(res, 500, 'GAGAL_MUAT', 'Gagal memuat data member.');
      return;
    }

    const summary = computeMemberSummary(
      member,
      (txRes.data ?? []) as TransactionRow[],
      settings
    );
    sendJson(res, 200, summary);
  } catch (err) {
    console.error('POST /api/owner/scan error:', err);
    sendError(res, 500, 'KESALAHAN_SERVER', 'Terjadi kesalahan pada server.');
  }
}
