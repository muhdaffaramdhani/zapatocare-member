import {
  DEFAULT_SETTINGS,
  type HitungTransaksiInput,
  type HitungTransaksiOutput,
} from './types.js';

export class HitungError extends Error {
  readonly kode: string;
  readonly maks?: number;

  constructor(kode: string, pesan: string, maks?: number) {
    super(pesan);
    this.name = 'HitungError';
    this.kode = kode;
    this.maks = maks;
  }
}

/**
 * Menghitung potongan poin, total bayar, dan perolehan poin baru sesuai
 * 7 langkah aturan bisnis Zapatocare (Single Source of Truth klien & server).
 */
export function hitungTransaksi(input: HitungTransaksiInput): HitungTransaksiOutput {
  const {
    hargaJasa,
    poinAktif,
    metode,
    poinDiminta = 0,
    pakaiMaks = false,
    settings = DEFAULT_SETTINGS,
  } = input;

  if (!Number.isInteger(hargaJasa) || hargaJasa <= 0 || hargaJasa % 500 !== 0) {
    throw new HitungError(
      'HARGA_TIDAK_VALID',
      'Harga jasa harus bilangan bulat positif kelipatan Rp500.'
    );
  }
  if (!Number.isInteger(poinAktif) || poinAktif < 0) {
    throw new HitungError('POIN_TIDAK_VALID', 'Poin aktif tidak valid.');
  }
  if (metode !== 'cash' && metode !== 'qris') {
    throw new HitungError('METODE_TIDAK_VALID', 'Metode pembayaran harus cash atau qris.');
  }

  // 1. Batas rupiah potongan maksimal
  const batasRupiah = Math.floor(hargaJasa * (settings.batas_potongan_persen / 100));

  // 2. Poin maksimal yang boleh dipakai
  const pMaks = Math.min(
    poinAktif,
    Math.floor(batasRupiah / settings.nilai_tukar_poin)
  );

  // 3. Poin yang diminta (p0)
  const p0 = pakaiMaks ? pMaks : poinDiminta;
  if (!Number.isInteger(p0) || p0 < 0) {
    throw new HitungError('POIN_TIDAK_VALID', 'Jumlah poin tidak valid.');
  }
  if (p0 > pMaks) {
    throw new HitungError('POIN_MELEBIHI_BATAS', `Maksimal ${pMaks} poin.`, pMaks);
  }

  // 4. Penyesuaian metode Cash agar total bayar kelipatan Rp1.000
  let p = p0;
  if (metode === 'cash') {
    while (p > 0 && (hargaJasa - settings.nilai_tukar_poin * p) % 1000 !== 0) {
      p -= 1;
    }
  }

  // 5. Potongan dan total bayar
  const potongan = settings.nilai_tukar_poin * p;
  const totalBayar = hargaJasa - potongan;

  // 6. Perolehan poin baru
  const poinBaru = Math.floor(totalBayar / settings.rupiah_per_poin);

  // 7. Saldo poin setelah transaksi
  const poinSetelah = poinAktif - p + poinBaru;

  return {
    harga_jasa: hargaJasa,
    metode,
    poin_maks: pMaks,
    poin_diminta: p0,
    poin_dipakai: p,
    potongan,
    total_bayar: totalBayar,
    poin_baru: poinBaru,
    poin_setelah: poinSetelah,
    disesuaikan: p !== p0,
  };
}
