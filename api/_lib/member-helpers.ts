import { randomInt } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { DEFAULT_SETTINGS, type SettingsData, type StatusMember } from '../../src/shared/types.js';
import { getSupabaseAdmin } from './supabase.js';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export interface MemberRow {
  id: string;
  kode: string;
  nama: string;
  status: StatusMember;
  pin_hash?: string | null;
  qr_versi: number;
  dibuat_pada: string;
}

export interface TransactionRow {
  id: string;
  member_id: string;
  tanggal: string;
  harga_jasa: number;
  potongan_rupiah: number;
  nominal: number;
  metode: 'cash' | 'qris';
  poin_didapat: number;
  sisa_poin: number;
  tanggal_hangus: string;
}

export interface MemberComputedSummary {
  id: string;
  kode: string;
  nama: string;
  status: StatusMember;
  qr_versi: number;
  dibuat_pada: string;
  poin_aktif: number;
  setara_potongan: number;
  poin_segera_hangus: number;
  order_terakhir: string | null;
  hari_sejak_order: number | null;
  perlu_diingatkan: boolean;
}

export function getJakartaToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function addDaysYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function toJakartaYmd(isoString: string): string {
  return getJakartaToday(new Date(isoString));
}

export function diffDaysYmd(fromYmd: string, toYmd: string): number {
  const [fy, fm, fd] = fromYmd.split('-').map(Number);
  const [ty, tm, td] = toYmd.split('-').map(Number);
  const fromMs = Date.UTC(fy, fm - 1, fd);
  const toMs = Date.UTC(ty, tm - 1, td);
  return Math.floor((toMs - fromMs) / 86_400_000);
}

export async function fetchSettings(): Promise<SettingsData> {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from('settings')
    .select(
      'rupiah_per_poin, nilai_tukar_poin, batas_potongan_persen, masa_berlaku_hari, batas_pengingat_hari, harga_emoney_poin, harga_tag_poin, harga_paket_poin'
    )
    .eq('id', 1)
    .maybeSingle();

  return (data as SettingsData | null) ?? DEFAULT_SETTINGS;
}

export function computeMemberSummary(
  member: MemberRow,
  transactions: TransactionRow[],
  settings: SettingsData,
  todayYmd: string = getJakartaToday()
): MemberComputedSummary {
  const expireCutoffYmd = addDaysYmd(todayYmd, 30);

  let poinAktif = 0;
  let poinSegeraHangus = 0;
  let orderTerakhir: string | null = null;

  for (const tx of transactions) {
    if (tx.tanggal_hangus >= todayYmd) {
      poinAktif += tx.sisa_poin;
      if (tx.tanggal_hangus <= expireCutoffYmd) {
        poinSegeraHangus += tx.sisa_poin;
      }
    }
    if (!orderTerakhir || tx.tanggal > orderTerakhir) {
      orderTerakhir = tx.tanggal;
    }
  }

  const hariSejakOrder = orderTerakhir
    ? Math.max(0, diffDaysYmd(toJakartaYmd(orderTerakhir), todayYmd))
    : null;

  const perluDiingatkan =
    member.status === 'aktif' &&
    hariSejakOrder !== null &&
    hariSejakOrder > settings.batas_pengingat_hari;

  return {
    id: member.id,
    kode: member.kode,
    nama: member.nama,
    status: member.status,
    qr_versi: member.qr_versi,
    dibuat_pada: member.dibuat_pada,
    poin_aktif: poinAktif,
    setara_potongan: poinAktif * settings.nilai_tukar_poin,
    poin_segera_hangus: poinSegeraHangus,
    order_terakhir: orderTerakhir,
    hari_sejak_order: hariSejakOrder,
    perlu_diingatkan: perluDiingatkan,
  };
}

export function generateRandomMemberCode(): string {
  let code = 'ZC-';
  for (let i = 0; i < 6; i += 1) {
    code += CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)];
  }
  return code;
}

export function getRouteParam(
  req: IncomingMessage & { query?: Record<string, string | string[] | undefined> },
  name: string,
  indexFromEnd: number
): string | null {
  const queryVal = req.query?.[name];
  if (typeof queryVal === 'string' && queryVal.trim()) {
    return queryVal.trim();
  }
  if (Array.isArray(queryVal) && queryVal[0]?.trim()) {
    return queryVal[0].trim();
  }

  const pathname = (req.url ?? '').split('?')[0];
  const segments = pathname.split('/').filter(Boolean);
  const idx = segments.length - 1 - indexFromEnd;
  if (idx >= 0 && segments[idx]) {
    return decodeURIComponent(segments[idx]);
  }
  return null;
}

export function getQueryParams(req: IncomingMessage): URLSearchParams {
  const url = req.url ?? '/';
  const qIdx = url.indexOf('?');
  return new URLSearchParams(qIdx >= 0 ? url.slice(qIdx + 1) : '');
}
