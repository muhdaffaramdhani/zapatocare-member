import type { IncomingMessage, ServerResponse } from 'node:http';
import { readJsonBody, sendError, sendJson } from '../../_lib/http.js';
import { getRouteParam } from '../../_lib/member-helpers.js';
import { ensureMethod, requireOwnerSession } from '../../_lib/session.js';
import { getSupabaseAdmin } from '../../_lib/supabase.js';

interface UpdateKartuBody {
  status?: unknown;
}

const VALID_STATUS = new Set(['dipesan', 'diserahkan', 'hilang']);

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!ensureMethod(req, res, 'PATCH')) return;
  if (!(await requireOwnerSession(req, res))) return;

  try {
    const id = getRouteParam(req, 'id', 0);
    if (!id || !/^[0-9a-f-]{36}$/i.test(id)) {
      sendError(res, 400, 'ID_TIDAK_VALID', 'ID kartu fisik tidak valid.');
      return;
    }

    const body = await readJsonBody<UpdateKartuBody>(req);
    const status = typeof body.status === 'string' ? body.status : '';
    if (!VALID_STATUS.has(status)) {
      sendError(res, 400, 'STATUS_TIDAK_VALID', 'Status kartu harus dipesan, diserahkan, atau hilang.');
      return;
    }

    const supabase = getSupabaseAdmin();
    const { data: kartu, error: findErr } = await supabase
      .from('kartu_fisik')
      .select('id, member_id, status')
      .eq('id', id)
      .maybeSingle();

    if (findErr || !kartu) {
      sendError(res, 404, 'KARTU_TIDAK_ADA', 'Kartu fisik tidak ditemukan.');
      return;
    }

    const { error: updateErr } = await supabase
      .from('kartu_fisik')
      .update({ status })
      .eq('id', id);

    if (updateErr) {
      sendError(res, 500, 'GAGAL_SIMPAN', 'Gagal memperbarui status kartu fisik.');
      return;
    }

    let qrVersi: number | undefined;
    if (status === 'hilang' && kartu.status !== 'hilang') {
      const { data: member } = await supabase
        .from('members')
        .select('qr_versi')
        .eq('id', kartu.member_id)
        .single();

      if (member) {
        const nextVersi = member.qr_versi + 1;
        await supabase
          .from('members')
          .update({ qr_versi: nextVersi })
          .eq('id', kartu.member_id);
        qrVersi = nextVersi;
      }
    }

    sendJson(res, 200, {
      id,
      status,
      ...(qrVersi !== undefined ? { qr_versi: qrVersi } : {}),
    });
  } catch (err) {
    console.error('PATCH /api/kartu/:id error:', err);
    sendError(res, 500, 'KESALAHAN_SERVER', 'Terjadi kesalahan pada server.');
  }
}
