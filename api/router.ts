import type { IncomingMessage, ServerResponse } from 'node:http';
import { sendError } from './_lib/http.js';
import kartuUpdate from './_handlers/kartu/[id].js';
import memberDetail from './_handlers/members/[kode].js';
import memberKartu from './_handlers/members/[kode]/kartu.js';
import memberResetPin from './_handlers/members/[kode]/reset-pin.js';
import membersIndex from './_handlers/members/index.js';
import ownerBeranda from './_handlers/owner/beranda.js';
import ownerDashboard from './_handlers/owner/dashboard.js';
import ownerKeluar from './_handlers/owner/keluar.js';
import ownerMasuk from './_handlers/owner/masuk.js';
import ownerScan from './_handlers/owner/scan.js';
import ownerUbahPin from './_handlers/owner/ubah-pin.js';
import pelangganBuatPin from './_handlers/pelanggan/buat-pin.js';
import pelangganKartu from './_handlers/pelanggan/kartu.js';
import pelangganKeluar from './_handlers/pelanggan/keluar.js';
import pelangganMasuk from './_handlers/pelanggan/masuk.js';
import pelangganRiwayat from './_handlers/pelanggan/riwayat.js';
import pelangganUbahPin from './_handlers/pelanggan/ubah-pin.js';
import pengingatIndex from './_handlers/pengingat/index.js';
import settingsIndex from './_handlers/settings/index.js';
import transaksiHitung from './_handlers/transaksi/hitung.js';
import transaksiIndex from './_handlers/transaksi/index.js';

type ApiHandler = (req: IncomingMessage, res: ServerResponse) => Promise<void>;

const STATIC_ROUTES: Record<string, ApiHandler> = {
  '/api/pelanggan/masuk': pelangganMasuk,
  '/api/pelanggan/buat-pin': pelangganBuatPin,
  '/api/pelanggan/ubah-pin': pelangganUbahPin,
  '/api/pelanggan/keluar': pelangganKeluar,
  '/api/pelanggan/kartu': pelangganKartu,
  '/api/pelanggan/riwayat': pelangganRiwayat,
  '/api/owner/masuk': ownerMasuk,
  '/api/owner/keluar': ownerKeluar,
  '/api/owner/ubah-pin': ownerUbahPin,
  '/api/owner/beranda': ownerBeranda,
  '/api/owner/dashboard': ownerDashboard,
  '/api/owner/scan': ownerScan,
  '/api/members': membersIndex,
  '/api/transaksi/hitung': transaksiHitung,
  '/api/transaksi': transaksiIndex,
  '/api/pengingat': pengingatIndex,
  '/api/settings': settingsIndex,
};

type ReqWithQuery = IncomingMessage & { query?: Record<string, string | string[] | undefined> };

export default async function handler(req: ReqWithQuery, res: ServerResponse): Promise<void> {
  const rawUrl = req.url ?? '/';
  const pathname = (rawUrl.split('?')[0].replace(/\/+$/, '') || '/');

  const staticHandler = STATIC_ROUTES[pathname];
  if (staticHandler) {
    await staticHandler(req, res);
    return;
  }

  const memberActionMatch = pathname.match(/^\/api\/members\/([^/]+)\/(reset-pin|kartu)$/);
  if (memberActionMatch) {
    req.query = { ...(req.query ?? {}), kode: decodeURIComponent(memberActionMatch[1]) };
    if (memberActionMatch[2] === 'reset-pin') {
      await memberResetPin(req, res);
      return;
    }
    await memberKartu(req, res);
    return;
  }

  const memberDetailMatch = pathname.match(/^\/api\/members\/([^/]+)$/);
  if (memberDetailMatch) {
    req.query = { ...(req.query ?? {}), kode: decodeURIComponent(memberDetailMatch[1]) };
    await memberDetail(req, res);
    return;
  }

  const kartuMatch = pathname.match(/^\/api\/kartu\/([^/]+)$/);
  if (kartuMatch) {
    req.query = { ...(req.query ?? {}), id: decodeURIComponent(kartuMatch[1]) };
    await kartuUpdate(req, res);
    return;
  }

  sendError(res, 404, 'RUTE_TIDAK_DITEMUKAN', 'Endpoint API tidak ditemukan.');
}
