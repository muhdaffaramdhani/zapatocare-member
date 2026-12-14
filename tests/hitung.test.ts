import assert from 'node:assert/strict';
import { HitungError, hitungTransaksi } from '../src/shared/hitung.js';
import {
  formatBulanTahun,
  formatPesanPengingat,
  formatPoin,
  formatRupiah,
  formatTanggal,
} from '../src/shared/format.js';

interface TestCase {
  id: string;
  label: string;
  run: () => void;
}

const cases: TestCase[] = [
  {
    id: 'T-01',
    label: 'H=35.000, P=133, Cash, q=75 → p=60, potongan=3.000, bayar=32.000, baru=32, setelah=105',
    run: () => {
      const res = hitungTransaksi({
        hargaJasa: 35000,
        poinAktif: 133,
        metode: 'cash',
        poinDiminta: 75,
      });
      assert.equal(res.poin_dipakai, 60);
      assert.equal(res.potongan, 3000);
      assert.equal(res.total_bayar, 32000);
      assert.equal(res.poin_baru, 32);
      assert.equal(res.poin_setelah, 105);
      assert.equal(res.disesuaikan, true);
    },
  },
  {
    id: 'T-02',
    label: 'H=35.000, P=133, QRIS, q=75 → p=75, potongan=3.750, bayar=31.250, baru=31, setelah=89',
    run: () => {
      const res = hitungTransaksi({
        hargaJasa: 35000,
        poinAktif: 133,
        metode: 'qris',
        poinDiminta: 75,
      });
      assert.equal(res.poin_dipakai, 75);
      assert.equal(res.potongan, 3750);
      assert.equal(res.total_bayar, 31250);
      assert.equal(res.poin_baru, 31);
      assert.equal(res.poin_setelah, 89);
      assert.equal(res.disesuaikan, false);
    },
  },
  {
    id: 'T-03',
    label: 'H=35.000, P=133, Cash, pakai_maks → p=120, potongan=6.000, bayar=29.000, baru=29, setelah=42',
    run: () => {
      const res = hitungTransaksi({
        hargaJasa: 35000,
        poinAktif: 133,
        metode: 'cash',
        pakaiMaks: true,
      });
      assert.equal(res.poin_maks, 133);
      assert.equal(res.poin_dipakai, 120);
      assert.equal(res.potongan, 6000);
      assert.equal(res.total_bayar, 29000);
      assert.equal(res.poin_baru, 29);
      assert.equal(res.poin_setelah, 42);
      assert.equal(res.disesuaikan, true);
    },
  },
  {
    id: 'T-04',
    label: 'H=35.000, P=133, QRIS, pakai_maks → p=133, potongan=6.650, bayar=28.350, baru=28, setelah=28',
    run: () => {
      const res = hitungTransaksi({
        hargaJasa: 35000,
        poinAktif: 133,
        metode: 'qris',
        pakaiMaks: true,
      });
      assert.equal(res.poin_dipakai, 133);
      assert.equal(res.potongan, 6650);
      assert.equal(res.total_bayar, 28350);
      assert.equal(res.poin_baru, 28);
      assert.equal(res.poin_setelah, 28);
      assert.equal(res.disesuaikan, false);
    },
  },
  {
    id: 'T-05',
    label: 'H=20.000, P=500, QRIS, pakai_maks → p=200 (batas 50%), potongan=10.000, bayar=10.000, baru=10, setelah=310',
    run: () => {
      const res = hitungTransaksi({
        hargaJasa: 20000,
        poinAktif: 500,
        metode: 'qris',
        pakaiMaks: true,
      });
      assert.equal(res.poin_maks, 200);
      assert.equal(res.poin_dipakai, 200);
      assert.equal(res.potongan, 10000);
      assert.equal(res.total_bayar, 10000);
      assert.equal(res.poin_baru, 10);
      assert.equal(res.poin_setelah, 310);
    },
  },
  {
    id: 'T-06',
    label: 'H=35.000, P=133, Cash, q=0 → p=0, potongan=0, bayar=35.000, baru=35, setelah=168',
    run: () => {
      const res = hitungTransaksi({
        hargaJasa: 35000,
        poinAktif: 133,
        metode: 'cash',
        poinDiminta: 0,
      });
      assert.equal(res.poin_dipakai, 0);
      assert.equal(res.potongan, 0);
      assert.equal(res.total_bayar, 35000);
      assert.equal(res.poin_baru, 35);
      assert.equal(res.poin_setelah, 168);
    },
  },
  {
    id: 'VAL-01',
    label: 'Validasi poin melebihi batas (POIN_MELEBIHI_BATAS) & harga tidak kelipatan 500 (HARGA_TIDAK_VALID)',
    run: () => {
      assert.throws(
        () =>
          hitungTransaksi({
            hargaJasa: 35000,
            poinAktif: 133,
            metode: 'qris',
            poinDiminta: 150,
          }),
        (err: unknown) =>
          err instanceof HitungError &&
          err.kode === 'POIN_MELEBIHI_BATAS' &&
          err.maks === 133
      );

      assert.throws(
        () =>
          hitungTransaksi({
            hargaJasa: 35250,
            poinAktif: 100,
            metode: 'cash',
          }),
        (err: unknown) => err instanceof HitungError && err.kode === 'HARGA_TIDAK_VALID'
      );
    },
  },
  {
    id: 'FMT-01',
    label: 'Format Rupiah, tanggal, poin, tanda minus Unicode, dan pesan pengingat',
    run: () => {
      assert.equal(formatRupiah(35000), 'Rp35.000');
      assert.equal(formatRupiah(-3000), '−Rp3.000');
      assert.equal(formatPoin(133), '133 poin');
      assert.equal(formatPoin(-60), '−60 poin');
      assert.equal(formatTanggal('2026-12-05T10:00:00+07:00'), '5 Des 2026');
      assert.equal(formatBulanTahun('2026-12-05T10:00:00+07:00'), 'Desember 2026');
      assert.equal(
        formatPesanPengingat('Salsa', 310),
        'Halo kak Salsa, sudah lebih dari 2 bulan sepatumu belum dirawat di ZapatoCare. Yuk kembali, poin member kakak masih aktif 310 poin.'
      );
    },
  },
];

let passed = 0;
for (const tc of cases) {
  tc.run();
  passed += 1;
  console.log(`✓ ${tc.id}: ${tc.label}`);
}

console.log(`\nSemua uji lulus: ${passed}/${cases.length} PASS`);
