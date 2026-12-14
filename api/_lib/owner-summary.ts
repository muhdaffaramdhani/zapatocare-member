import { formatPesanPengingat, formatTanggal } from '../../src/shared/format.js';
import {
  type MemberRow,
  type TransactionRow,
  computeMemberSummary,
  fetchSettings,
  getJakartaToday,
  toJakartaYmd,
} from './member-helpers.js';
import { getSupabaseAdmin } from './supabase.js';

export interface OwnerSummaryData {
  todayYmd: string;
  todayFormatted: string;
  transaksiHariIni: number;
  omzetHariIni: number;
  omzetBulanIni: number;
  transaksiBulanIni: number;
  memberAktif: number;
  poinBeredar: number;
  totalPengingat: number;
  pengingatTeratas: Array<{
    kode: string;
    nama: string;
    poin_aktif: number;
    hari_sejak_order: number | null;
    pesan: string;
  }>;
  aktivitasTerbaru: Array<{
    id: string;
    kode: string;
    nama: string;
    tanggal: string;
    harga_jasa: number;
    potongan_rupiah: number;
    nominal: number;
    metode: 'cash' | 'qris';
    poin_didapat: number;
  }>;
  grafikMingguan: Array<{
    label: string;
    transaksi: number;
    omzet: number;
  }>;
}

export async function loadOwnerSummary(): Promise<OwnerSummaryData> {
  const supabase = getSupabaseAdmin();
  const [settings, membersRes, txRes] = await Promise.all([
    fetchSettings(),
    supabase
      .from('members')
      .select('id, kode, nama, status, qr_versi, dibuat_pada'),
    supabase
      .from('transactions')
      .select(
        'id, member_id, tanggal, harga_jasa, potongan_rupiah, nominal, metode, poin_didapat, sisa_poin, tanggal_hangus'
      )
      .order('tanggal', { ascending: false }),
  ]);

  if (membersRes.error || txRes.error) {
    throw new Error('GAGAL_MUAT_RINGKASAN');
  }

  const members = (membersRes.data ?? []) as MemberRow[];
  const transactions = (txRes.data ?? []) as TransactionRow[];
  const memberById = new Map<string, MemberRow>();
  const txByMember = new Map<string, TransactionRow[]>();

  for (const m of members) {
    memberById.set(m.id, m);
  }
  for (const tx of transactions) {
    const list = txByMember.get(tx.member_id) ?? [];
    list.push(tx);
    txByMember.set(tx.member_id, list);
  }

  const todayYmd = getJakartaToday();
  const currentYm = todayYmd.slice(0, 7);

  let transaksiHariIni = 0;
  let omzetHariIni = 0;
  let transaksiBulanIni = 0;
  let omzetBulanIni = 0;
  let poinBeredar = 0;

  const weeklyBuckets = [
    { label: 'Minggu 1', transaksi: 0, omzet: 0 },
    { label: 'Minggu 2', transaksi: 0, omzet: 0 },
    { label: 'Minggu 3', transaksi: 0, omzet: 0 },
    { label: 'Minggu 4', transaksi: 0, omzet: 0 },
  ];

  for (const tx of transactions) {
    const txYmd = toJakartaYmd(tx.tanggal);
    if (txYmd === todayYmd) {
      transaksiHariIni += 1;
      omzetHariIni += tx.nominal;
    }
    if (txYmd.startsWith(currentYm)) {
      transaksiBulanIni += 1;
      omzetBulanIni += tx.nominal;
      const dayOfMonth = Number(txYmd.slice(8, 10));
      const weekIndex = Math.min(3, Math.floor((dayOfMonth - 1) / 7));
      weeklyBuckets[weekIndex].transaksi += 1;
      weeklyBuckets[weekIndex].omzet += tx.nominal;
    }
    if (tx.tanggal_hangus >= todayYmd) {
      poinBeredar += tx.sisa_poin;
    }
  }

  const activeSummaries = members
    .filter((m) => m.status === 'aktif')
    .map((m) => computeMemberSummary(m, txByMember.get(m.id) ?? [], settings, todayYmd));

  const pengingatAll = activeSummaries
    .filter((m) => m.perlu_diingatkan)
    .sort((a, b) => (b.hari_sejak_order ?? 0) - (a.hari_sejak_order ?? 0))
    .map((m) => ({
      kode: m.kode,
      nama: m.nama,
      poin_aktif: m.poin_aktif,
      hari_sejak_order: m.hari_sejak_order,
      pesan: formatPesanPengingat(m.nama, m.poin_aktif),
    }));

  const aktivitasTerbaru = transactions.slice(0, 4).map((tx) => {
    const m = memberById.get(tx.member_id);
    return {
      id: tx.id,
      kode: m?.kode ?? '-',
      nama: m?.nama ?? 'Member',
      tanggal: tx.tanggal,
      harga_jasa: tx.harga_jasa,
      potongan_rupiah: tx.potongan_rupiah,
      nominal: tx.nominal,
      metode: tx.metode,
      poin_didapat: tx.poin_didapat,
    };
  });

  return {
    todayYmd,
    todayFormatted: formatTanggal(new Date()),
    transaksiHariIni,
    omzetHariIni,
    omzetBulanIni,
    transaksiBulanIni,
    memberAktif: activeSummaries.length,
    poinBeredar,
    totalPengingat: pengingatAll.length,
    pengingatTeratas: pengingatAll.slice(0, 3),
    aktivitasTerbaru,
    grafikMingguan: weeklyBuckets,
  };
}
