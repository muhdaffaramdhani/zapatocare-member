const BULAN_PENDEK_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

const BULAN_PANJANG_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

export const MINUS_SIGN = '−';

/**
 * Memformat angka dengan pemisah ribuan titik ("35.000").
 */
export function formatAngka(nilai: number): string {
  const abs = Math.abs(Math.trunc(nilai));
  const formatted = new Intl.NumberFormat('id-ID').format(abs);
  return nilai < 0 ? `${MINUS_SIGN}${formatted}` : formatted;
}

/**
 * Memformat nominal Rupiah sesuai desain Figma ("Rp35.000", "−Rp3.000").
 */
export function formatRupiah(nominal: number): string {
  const abs = Math.abs(Math.trunc(nominal));
  const formatted = new Intl.NumberFormat('id-ID').format(abs);
  return nominal < 0 ? `${MINUS_SIGN}Rp${formatted}` : `Rp${formatted}`;
}

/**
 * Memformat poin ("133 poin", "−60 poin").
 */
export function formatPoin(poin: number): string {
  return `${formatAngka(poin)} poin`;
}

function getJakartaDateParts(input: string | Date): {
  day: number;
  monthIndex: number;
  year: number;
} {
  const date = typeof input === 'string' ? new Date(input) : input;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const year = Number(parts.find((p) => p.type === 'year')?.value ?? '1970');
  const monthIndex = Number(parts.find((p) => p.type === 'month')?.value ?? '1') - 1;
  const day = Number(parts.find((p) => p.type === 'day')?.value ?? '1');
  return { day, monthIndex, year };
}

/**
 * Memformat tanggal ringkas bahasa Indonesia ("5 Des 2026").
 */
export function formatTanggal(input: string | Date): string {
  const { day, monthIndex, year } = getJakartaDateParts(input);
  return `${day} ${BULAN_PENDEK_ID[monthIndex]} ${year}`;
}

/**
 * Memformat label pengelompokan bulan ("Desember 2026").
 */
export function formatBulanTahun(input: string | Date): string {
  const { monthIndex, year } = getJakartaDateParts(input);
  return `${BULAN_PANJANG_ID[monthIndex]} ${year}`;
}

/**
 * Membuat template pesan pengingat WhatsApp siap salin.
 */
export function formatPesanPengingat(nama: string, poin: number): string {
  return `Halo kak ${nama}, sudah lebih dari 2 bulan sepatumu belum dirawat di ZapatoCare. Yuk kembali, poin member kakak masih aktif ${formatPoin(poin)}.`;
}
