import type { IncomingMessage, ServerResponse } from 'node:http';
import type { SettingsData } from '../../../src/shared/types.js';
import { readJsonBody, sendError, sendJson } from '../../_lib/http.js';
import { fetchSettings } from '../../_lib/member-helpers.js';
import { ensureMethod, requireOwnerSession } from '../../_lib/session.js';
import { getSupabaseAdmin } from '../../_lib/supabase.js';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!ensureMethod(req, res, ['GET', 'PUT'])) return;
  if (!(await requireOwnerSession(req, res))) return;

  if (req.method === 'GET') {
    const settings = await fetchSettings();
    sendJson(res, 200, settings);
    return;
  }

  try {
    const body = await readJsonBody<Partial<Record<keyof SettingsData, unknown>>>(req);
    const current = await fetchSettings();

    const next: SettingsData = {
      rupiah_per_poin: Number(body.rupiah_per_poin ?? current.rupiah_per_poin),
      nilai_tukar_poin: Number(body.nilai_tukar_poin ?? current.nilai_tukar_poin),
      batas_potongan_persen: Number(body.batas_potongan_persen ?? current.batas_potongan_persen),
      masa_berlaku_hari: Number(body.masa_berlaku_hari ?? current.masa_berlaku_hari),
      batas_pengingat_hari: Number(body.batas_pengingat_hari ?? current.batas_pengingat_hari),
      harga_emoney_poin: Number(body.harga_emoney_poin ?? current.harga_emoney_poin),
      harga_tag_poin: Number(body.harga_tag_poin ?? current.harga_tag_poin),
      harga_paket_poin: Number(body.harga_paket_poin ?? current.harga_paket_poin),
    };

    const invalid =
      !Number.isInteger(next.rupiah_per_poin) ||
      next.rupiah_per_poin <= 0 ||
      !Number.isInteger(next.nilai_tukar_poin) ||
      next.nilai_tukar_poin <= 0 ||
      !Number.isInteger(next.batas_potongan_persen) ||
      next.batas_potongan_persen < 0 ||
      next.batas_potongan_persen > 100 ||
      !Number.isInteger(next.masa_berlaku_hari) ||
      next.masa_berlaku_hari <= 0 ||
      !Number.isInteger(next.batas_pengingat_hari) ||
      next.batas_pengingat_hari <= 0 ||
      !Number.isInteger(next.harga_emoney_poin) ||
      next.harga_emoney_poin < 0 ||
      !Number.isInteger(next.harga_tag_poin) ||
      next.harga_tag_poin < 0 ||
      !Number.isInteger(next.harga_paket_poin) ||
      next.harga_paket_poin < 0;

    if (invalid) {
      sendError(res, 400, 'PENGATURAN_TIDAK_VALID', 'Nilai pengaturan tidak valid.');
      return;
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('settings')
      .update(next)
      .eq('id', 1)
      .select(
        'rupiah_per_poin, nilai_tukar_poin, batas_potongan_persen, masa_berlaku_hari, batas_pengingat_hari, harga_emoney_poin, harga_tag_poin, harga_paket_poin'
      )
      .single();

    if (error || !data) {
      sendError(res, 500, 'GAGAL_SIMPAN', 'Gagal menyimpan pengaturan.');
      return;
    }

    sendJson(res, 200, data);
  } catch (err) {
    console.error('PUT /api/settings error:', err);
    sendError(res, 500, 'KESALAHAN_SERVER', 'Terjadi kesalahan pada server.');
  }
}
