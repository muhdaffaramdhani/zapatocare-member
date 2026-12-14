import type { IncomingMessage, ServerResponse } from 'node:http';
import { readJsonBody, sendError, sendJson } from '../../_lib/http.js';
import {
  type MemberRow,
  type TransactionRow,
  computeMemberSummary,
  fetchSettings,
  generateRandomMemberCode,
  getJakartaToday,
  getQueryParams,
} from '../../_lib/member-helpers.js';
import { encryptQrPayload } from '../../_lib/qr.js';
import { ensureMethod, requireOwnerSession } from '../../_lib/session.js';
import { getSupabaseAdmin } from '../../_lib/supabase.js';

interface CreateMemberBody {
  nama?: unknown;
}

const PAGE_SIZE = 20;

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!ensureMethod(req, res, ['GET', 'POST'])) return;
  if (!(await requireOwnerSession(req, res))) return;

  if (req.method === 'GET') {
    await handleGetMembers(req, res);
    return;
  }
  await handleCreateMember(req, res);
}

async function handleGetMembers(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const params = getQueryParams(req);
    const q = (params.get('q') ?? '').trim().toLowerCase();
    const filter = params.get('filter') === 'perlu' ? 'perlu' : 'semua';
    const halamanRaw = Number(params.get('halaman') ?? '1');
    const halaman = Number.isInteger(halamanRaw) && halamanRaw >= 1 ? halamanRaw : 1;

    const supabase = getSupabaseAdmin();
    const [settings, membersRes, txRes] = await Promise.all([
      fetchSettings(),
      supabase
        .from('members')
        .select('id, kode, nama, status, qr_versi, dibuat_pada')
        .order('dibuat_pada', { ascending: false }),
      supabase
        .from('transactions')
        .select(
          'id, member_id, tanggal, harga_jasa, potongan_rupiah, nominal, metode, poin_didapat, sisa_poin, tanggal_hangus'
        ),
    ]);

    if (membersRes.error || txRes.error) {
      sendError(res, 500, 'GAGAL_MUAT', 'Gagal memuat daftar member.');
      return;
    }

    const txByMember = new Map<string, TransactionRow[]>();
    for (const tx of (txRes.data ?? []) as TransactionRow[]) {
      const list = txByMember.get(tx.member_id) ?? [];
      list.push(tx);
      txByMember.set(tx.member_id, list);
    }

    const todayYmd = getJakartaToday();
    let summaries = ((membersRes.data ?? []) as MemberRow[]).map((m) =>
      computeMemberSummary(m, txByMember.get(m.id) ?? [], settings, todayYmd)
    );

    if (q) {
      summaries = summaries.filter(
        (m) => m.nama.toLowerCase().includes(q) || m.kode.toLowerCase().includes(q)
      );
    }
    if (filter === 'perlu') {
      summaries = summaries.filter((m) => m.perlu_diingatkan);
    }

    const total = summaries.length;
    const totalHalaman = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const start = (halaman - 1) * PAGE_SIZE;
    const items = summaries.slice(start, start + PAGE_SIZE);

    sendJson(res, 200, {
      items,
      total,
      halaman,
      total_halaman: totalHalaman,
    });
  } catch (err) {
    console.error('GET /api/members error:', err);
    sendError(res, 500, 'KESALAHAN_SERVER', 'Terjadi kesalahan pada server.');
  }
}

async function handleCreateMember(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const body = await readJsonBody<CreateMemberBody>(req);
    const nama = typeof body.nama === 'string' ? body.nama.trim() : '';
    if (nama.length < 1 || nama.length > 40) {
      sendError(res, 400, 'NAMA_TIDAK_VALID', 'Nama member harus 1 sampai 40 karakter.');
      return;
    }

    const supabase = getSupabaseAdmin();
    let created: MemberRow | null = null;

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const kode = generateRandomMemberCode();
      const { data, error } = await supabase
        .from('members')
        .insert({ kode, nama, status: 'aktif' })
        .select('id, kode, nama, status, qr_versi, dibuat_pada')
        .single();

      if (!error && data) {
        created = data as MemberRow;
        break;
      }
      if (error && error.code !== '23505') {
        sendError(res, 500, 'GAGAL_SIMPAN', 'Gagal membuat member baru.');
        return;
      }
    }

    if (!created) {
      sendError(res, 500, 'GAGAL_BUAT_KODE', 'Gagal menghasilkan kode member unik.');
      return;
    }

    const qr = encryptQrPayload(created.kode, created.qr_versi);
    sendJson(res, 201, {
      id: created.id,
      kode: created.kode,
      nama: created.nama,
      status: created.status,
      qr_versi: created.qr_versi,
      link_kartu: `/masuk?t=${encodeURIComponent(qr)}`,
      qr,
    });
  } catch (err) {
    console.error('POST /api/members error:', err);
    sendError(res, 500, 'KESALAHAN_SERVER', 'Terjadi kesalahan pada server.');
  }
}
