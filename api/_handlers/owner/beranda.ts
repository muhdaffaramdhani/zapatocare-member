import type { IncomingMessage, ServerResponse } from 'node:http';
import { sendError, sendJson } from '../../_lib/http.js';
import { loadOwnerSummary } from '../../_lib/owner-summary.js';
import { ensureMethod, requireOwnerSession } from '../../_lib/session.js';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!ensureMethod(req, res, 'GET')) return;
  if (!(await requireOwnerSession(req, res))) return;

  try {
    const summary = await loadOwnerSummary();
    sendJson(res, 200, {
      tanggal_hari_ini: summary.todayYmd,
      tanggal_label: summary.todayFormatted,
      transaksi_hari_ini: summary.transaksiHariIni,
      omzet_hari_ini: summary.omzetHariIni,
      pengingat_teratas: summary.pengingatTeratas.slice(0, 3),
      aktivitas_terbaru: summary.aktivitasTerbaru.slice(0, 3),
    });
  } catch (err) {
    console.error('GET /api/owner/beranda error:', err);
    sendError(res, 500, 'KESALAHAN_SERVER', 'Gagal memuat beranda owner.');
  }
}
