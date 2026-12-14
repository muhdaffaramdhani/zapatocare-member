import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { generateRandomMemberCode } from '../api/_lib/member-helpers.js';
import { getSupabaseAdmin } from '../api/_lib/supabase.js';
import { requireEnv } from '../api/_lib/env.js';

interface DummyTxSeed {
  tanggalIso: string;
  hargaJasa: number;
  potonganRupiah?: number;
  metode: 'cash' | 'qris';
  poinDidapat: number;
  sisaPoin: number;
  masaBerlakuHari?: number;
}

interface DummyMemberSeed {
  kode: string;
  nama: string;
  status: 'aktif' | 'nonaktif';
  txs: DummyTxSeed[];
}

function addDays(base: Date, days: number): Date {
  const result = new Date(base);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

function toJakartaDateString(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function makeRelTx(
  now: Date,
  hariLalu: number,
  poin: number,
  metode: 'cash' | 'qris' = 'qris'
): DummyTxSeed {
  const dt = addDays(now, -hariLalu);
  return {
    tanggalIso: dt.toISOString(),
    hargaJasa: poin * 1000,
    metode,
    poinDidapat: poin,
    sisaPoin: poin,
  };
}

const EXTRA_NAMES = [
  'Aditya Pratama',
  'Alya Putri',
  'Andi Wijaya',
  'Angga Saputra',
  'Anisa Rahma',
  'Arif Hidayat',
  'Aulia Zahra',
  'Bayu Kurniawan',
  'Bima Santoso',
  'Citra Lestari',
  'Daffa Ramadhan',
  'Dina Marlina',
  'Dwi Cahyono',
  'Eka Prasetya',
  'Fajar Nugroho',
  'Farah Nabila',
  'Galih Permana',
  'Gita Puspita',
  'Hadi Susanto',
  'Hana Pertiwi',
  'Hendra Gunawan',
  'Ilham Maulana',
  'Indah Permata',
  'Intan Sari',
  'Irfan Hakim',
  'Joko Widodo',
  'Kartika Sari',
  'Kurnia Putra',
  'Laila Fitri',
  'Lutfi Hakim',
  'Maya Anggraini',
  'Mega Utami',
  'Nanda Kusuma',
  'Naufal Azhar',
  'Nia Ramadhani',
  'Oki Setiawan',
  'Putra Mahendra',
  'Putri Wulandari',
  'Rafi Akbar',
  'Rahmat Hidayat',
  'Rangga Pratama',
  'Ratna Dewi',
  'Reza Pahlevi',
  'Rina Melati',
  'Rizky Fauzan',
  'Sari Indah',
  'Taufik Hidayat',
  'Vina Oktavia',
  'Wahyu Saputra',
  'Yuda Pratama',
];

const HARGA_PILIHAN = [25000, 30000, 35000, 45000, 50000, 65000, 75000];

function buildDummyMembers(now: Date): DummyMemberSeed[] {
  const base8: DummyMemberSeed[] = [
    {
      kode: 'ZC-8F3K2Q',
      nama: 'Rani',
      status: 'aktif',
      txs: [
        makeRelTx(now, 40, 8),
        makeRelTx(now, 25, 70),
        makeRelTx(now, 10, 55),
      ],
    },
    {
      kode: 'ZC-4M9T7B',
      nama: 'Dimas',
      status: 'aktif',
      txs: [makeRelTx(now, 14, 46)],
    },
    {
      kode: 'ZC-2X6P8D',
      nama: 'Salsa',
      status: 'aktif',
      txs: [makeRelTx(now, 64, 310)],
    },
    {
      kode: 'ZC-9H5N3C',
      nama: 'Kevin',
      status: 'aktif',
      txs: [makeRelTx(now, 18, 205)],
    },
    {
      kode: 'ZC-7R2W4F',
      nama: 'Nabila',
      status: 'aktif',
      txs: [makeRelTx(now, 61, 64)],
    },
    {
      kode: 'ZC-3L8V6J',
      nama: 'Bagas',
      status: 'aktif',
      txs: [makeRelTx(now, 76, 12)],
    },
    {
      kode: 'ZC-5D1Q9K',
      nama: 'Tiara',
      status: 'aktif',
      txs: [makeRelTx(now, 7, 88)],
    },
    {
      kode: 'ZC-6B4Z2M',
      nama: 'Fikri',
      status: 'nonaktif',
      txs: [makeRelTx(now, 30, 33)],
    },
  ];

  // Tambahkan 50 member dummy (total 58 member: 50 aktif & 8 nonaktif) dengan transaksi sejak awal 2025
  const start2025 = Date.UTC(2025, 0, 6, 3, 0, 0); // 6 Jan 2025
  const end2026 = Date.UTC(2026, 11, 13, 10, 0, 0); // 13 Des 2026
  const totalSpan = end2026 - start2025;

  const usedCodes = new Set(base8.map((m) => m.kode));
  const nextUniqueRandomCode = (): string => {
    let code = generateRandomMemberCode();
    while (usedCodes.has(code)) {
      code = generateRandomMemberCode();
    }
    usedCodes.add(code);
    return code;
  };

  const extra50: DummyMemberSeed[] = EXTRA_NAMES.map((nama, idx) => {
    const kode = nextUniqueRandomCode();
    const isNonaktif = idx % 7 === 6; // ~7 member nonaktif + Fikri = 8 nonaktif, 50 aktif
    const txCount = 2 + (idx % 3); // 2-4 transaksi per member sejak awal 2025
    const txs: DummyTxSeed[] = [];

    for (let t = 0; t < txCount; t += 1) {
      // Sebar transaksi dari Jan 2025 hingga Des 2026; transaksi terakhir sebagian di Des 2026
      const ratio =
        t === txCount - 1 && idx % 3 === 0
          ? 0.985 + (idx % 10) * 0.001 // Minggu 1-2 Des 2026
          : ((idx * 17 + t * 31) % 95) / 100;
      const txMs = start2025 + Math.floor(totalSpan * Math.min(0.999, ratio));
      const txDate = new Date(txMs);
      const harga = HARGA_PILIHAN[(idx + t) % HARGA_PILIHAN.length];
      const metode: 'cash' | 'qris' = (idx + t) % 2 === 0 ? 'qris' : 'cash';
      const poin = Math.floor(harga / 1000);
      const sisa = t === 0 && txCount > 2 ? Math.max(0, poin - 10) : poin;

      txs.push({
        tanggalIso: txDate.toISOString(),
        hargaJasa: harga,
        metode,
        poinDidapat: poin,
        sisaPoin: sisa,
      });
    }

    return {
      kode,
      nama,
      status: isNonaktif ? 'nonaktif' : 'aktif',
      txs,
    };
  });

  return [...base8, ...extra50];
}

function loadLocalEnv(): void {
  for (const filename of ['.env.local', '.env']) {
    const filePath = path.resolve(process.cwd(), filename);
    if (!fs.existsSync(filePath)) continue;

    const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIndex = line.indexOf('=');
      if (eqIndex <= 0) continue;
      const key = line.slice(0, eqIndex).trim();
      const val = line.slice(eqIndex + 1).trim().replace(/^["']|["']$/g, '');
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
  }
}

async function seedOwner(): Promise<void> {
  const pinInitial = requireEnv('OWNER_PIN_INITIAL');
  if (!/^\d{6}$/.test(pinInitial)) {
    throw new Error('OWNER_PIN_INITIAL harus berupa 6 digit angka.');
  }

  const supabase = getSupabaseAdmin();
  const pinHash = await bcrypt.hash(pinInitial, 10);

  const { error } = await supabase.from('owner_auth').upsert(
    {
      id: 1,
      pin_hash: pinHash,
      pin_gagal: 0,
      pin_terkunci_sampai: null,
    },
    { onConflict: 'id' }
  );

  if (error) {
    throw new Error(`Gagal seed owner_auth: ${error.message}`);
  }
  console.log('✓ owner_auth berhasil di-seed.');
}

async function seedDummyMembers(): Promise<void> {
  const supabase = getSupabaseAdmin();
  const list = buildDummyMembers(new Date());
  let added = 0;

  const { count: currentTotal } = await supabase
    .from('members')
    .select('id', { count: 'exact', head: true });

  for (const item of list) {
    if (item.kode.startsWith('ZC-') && (currentTotal ?? 0) >= 58) {
      continue;
    }
    const { data: existing, error: findError } = await supabase
      .from('members')
      .select('id')
      .eq('kode', item.kode)
      .maybeSingle();

    if (findError) {
      throw new Error(`Gagal cek member ${item.kode}: ${findError.message}`);
    }
    if (existing) {
      continue;
    }

    const { data: inserted, error: insertError } = await supabase
      .from('members')
      .insert({
        kode: item.kode,
        nama: item.nama,
        status: item.status,
      })
      .select('id')
      .single();

    if (insertError || !inserted) {
      throw new Error(`Gagal insert member ${item.kode}: ${insertError?.message}`);
    }

    const txRows = item.txs.map((tx) => {
      const txDate = new Date(tx.tanggalIso);
      const expireDate = addDays(txDate, tx.masaBerlakuHari ?? 365);
      return {
        member_id: inserted.id,
        tanggal: txDate.toISOString(),
        harga_jasa: tx.hargaJasa,
        potongan_rupiah: tx.potonganRupiah ?? 0,
        nominal: tx.hargaJasa - (tx.potonganRupiah ?? 0),
        metode: tx.metode,
        poin_didapat: tx.poinDidapat,
        sisa_poin: tx.sisaPoin,
        tanggal_hangus: toJakartaDateString(expireDate),
      };
    });

    const { error: txError } = await supabase.from('transactions').insert(txRows);
    if (txError) {
      throw new Error(`Gagal insert transaksi dummy ${item.kode}: ${txError.message}`);
    }
    added += 1;
  }

  const { count: totalMembers } = await supabase
    .from('members')
    .select('id', { count: 'exact', head: true });
  const { count: totalTx } = await supabase
    .from('transactions')
    .select('id', { count: 'exact', head: true });

  console.log(`✓ Seed dummy selesai: +${added} member baru (Total di DB: ${totalMembers} member, ${totalTx} transaksi).`);
}

async function main(): Promise<void> {
  loadLocalEnv();
  await seedOwner();

  if (process.argv.includes('--with-dummy')) {
    await seedDummyMembers();
  } else {
    console.log('Info: jalankan dengan --with-dummy untuk ikut mengisi 58 member uji.');
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
