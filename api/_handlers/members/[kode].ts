import type { IncomingMessage, ServerResponse } from 'node:http';
import { normalizeMemberCode } from '../../_lib/auth.js';
import { readJsonBody, sendError, sendJson } from '../../_lib/http.js';
import {
  type MemberRow,
  type TransactionRow,
  computeMemberSummary,
  fetchSettings,
  getRouteParam,
} from '../../_lib/member-helpers.js';
import { encryptQrPayload } from '../../_lib/qr.js';
import { ensureMethod, requireOwnerSession } from '../../_lib/session.js';
import { getSupabaseAdmin } from '../../_lib/supabase.js';

interface UpdateMemberBody {
  nama?: unknown;
  status?: unknown;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!ensureMethod(req, res, ['GET', 'PATCH', 'DELETE'])) return;
  if (!(await requireOwnerSession(req, res))) return;

  const rawKode = getRouteParam(req, 'kode', 0);
  const kode = normalizeMemberCode(rawKode);
  if (!kode) {
    sendError(res, 400, 'KODE_TIDAK_VALID', 'Kode member tidak valid.');
    return;
  }

  if (req.method === 'GET') {
    await handleGetMemberDetail(kode, res);
    return;
  }
  if (req.method === 'PATCH') {
    await handleUpdateMember(kode, req, res);
    return;
  }
  await handleDeleteMember(kode, res);
}

async function handleGetMemberDetail(kode: string, res: ServerResponse): Promise<void> {
  try {
    const supabase = getSupabaseAdmin();
    const { data: memberData, error: memberError } = await supabase
      .from('members')
      .select('id, kode, nama, status, pin_hash, qr_versi, dibuat_pada')
      .eq('kode', kode)
      .maybeSingle();

    if (memberError || !memberData) {
      sendError(res, 404, 'MEMBER_TIDAK_ADA', 'Member tidak ditemukan.');
      return;
    }

    const member = memberData as MemberRow;
    const [settings, txRes, kartuRes] = await Promise.all([
      fetchSettings(),
      supabase
        .from('transactions')
        .select(
          'id, member_id, tanggal, harga_jasa, potongan_rupiah, nominal, metode, poin_didapat, sisa_poin, tanggal_hangus'
        )
        .eq('member_id', member.id)
        .order('tanggal', { ascending: false }),
      supabase
        .from('kartu_fisik')
        .select('id, jenis, cara, poin_dipakai, status, dicatat_pada')
        .eq('member_id', member.id)
        .order('dicatat_pada', { ascending: false }),
    ]);

    if (txRes.error || kartuRes.error) {
      sendError(res, 500, 'GAGAL_MUAT', 'Gagal memuat detail member.');
      return;
    }

    const transactions = (txRes.data ?? []) as TransactionRow[];
    const summary = computeMemberSummary(member, transactions, settings);

    sendJson(res, 200, {
      ...summary,
      punya_pin: Boolean(member.pin_hash),
      qr: encryptQrPayload(member.kode, member.qr_versi),
      kartu_fisik: kartuRes.data ?? [],
      riwayat: transactions,
    });
  } catch (err) {
    console.error('GET /api/members/:kode error:', err);
    sendError(res, 500, 'KESALAHAN_SERVER', 'Terjadi kesalahan pada server.');
  }
}

async function handleUpdateMember(
  kode: string,
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  try {
    const body = await readJsonBody<UpdateMemberBody>(req);
    const updates: Record<string, string> = {};

    if (body.nama !== undefined) {
      const nama = typeof body.nama === 'string' ? body.nama.trim() : '';
      if (nama.length < 1 || nama.length > 40) {
        sendError(res, 400, 'NAMA_TIDAK_VALID', 'Nama member harus 1 sampai 40 karakter.');
        return;
      }
      updates.nama = nama;
    }

    if (body.status !== undefined) {
      if (body.status !== 'aktif' && body.status !== 'nonaktif') {
        sendError(res, 400, 'STATUS_TIDAK_VALID', 'Status member harus aktif atau nonaktif.');
        return;
      }
      updates.status = body.status;
    }

    if (Object.keys(updates).length === 0) {
      sendError(res, 400, 'INPUT_TIDAK_VALID', 'Tidak ada perubahan yang dikirim.');
      return;
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('members')
      .update(updates)
      .eq('kode', kode)
      .select('id, kode, nama, status, qr_versi, dibuat_pada')
      .maybeSingle();

    if (error) {
      sendError(res, 500, 'GAGAL_SIMPAN', 'Gagal memperbarui data member.');
      return;
    }
    if (!data) {
      sendError(res, 404, 'MEMBER_TIDAK_ADA', 'Member tidak ditemukan.');
      return;
    }

    sendJson(res, 200, data);
  } catch (err) {
    console.error('PATCH /api/members/:kode error:', err);
    sendError(res, 500, 'KESALAHAN_SERVER', 'Terjadi kesalahan pada server.');
  }
}

async function handleDeleteMember(kode: string, res: ServerResponse): Promise<void> {
  try {
    const supabase = getSupabaseAdmin();
    const { data: member, error: findErr } = await supabase
      .from('members')
      .select('id, kode')
      .eq('kode', kode)
      .maybeSingle();

    if (findErr) {
      sendError(res, 500, 'GAGAL_MUAT', 'Gagal mencari member.');
      return;
    }
    if (!member) {
      sendError(res, 404, 'MEMBER_TIDAK_ADA', 'Member tidak ditemukan.');
      return;
    }

    const { data: reds } = await supabase
      .from('redemptions')
      .select('id')
      .eq('member_id', member.id);

    const redIds = (reds ?? []).map((r) => r.id);
    if (redIds.length > 0) {
      await supabase.from('redemption_items').delete().in('redemption_id', redIds);
      await supabase.from('redemptions').delete().in('id', redIds);
    }
    await supabase.from('kartu_fisik').delete().eq('member_id', member.id);
    await supabase.from('transactions').delete().eq('member_id', member.id);

    const { error: delErr } = await supabase.from('members').delete().eq('id', member.id);
    if (delErr) {
      sendError(res, 500, 'GAGAL_HAPUS', 'Gagal menghapus member.');
      return;
    }

    sendJson(res, 200, { ok: true, kode: member.kode });
  } catch (err) {
    console.error('DELETE /api/members/:kode error:', err);
    sendError(res, 500, 'KESALAHAN_SERVER', 'Terjadi kesalahan pada server.');
  }
}
