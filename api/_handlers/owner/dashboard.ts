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
      kpi: {
        omzet_bulan_ini: summary.omzetBulanIni,
        transaksi_bulan_ini: summary.transaksiBulanIni,
        member_aktif: summary.memberAktif,
        poin_beredar: summary.poinBeredar,
        perlu_diingatkan: summary.totalPengingat,
      },
      grafik_mingguan: summary.grafikMingguan,
      pengingat_teratas: summary.pengingatTeratas.slice(0, 3),
      aktivitas_terbaru: summary.aktivitasTerbaru.slice(0, 4),
    });
  } catch (err) {
    console.error('GET /api/owner/dashboard error:', err);
    sendError(res, 500, 'KESALAHAN_SERVER', 'Gagal memuat dashboard owner.');
  }
}
