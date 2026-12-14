import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { getSupabaseAdmin } from '../api/_lib/supabase.js';
import { requireEnv } from '../api/_lib/env.js';

interface DummyMemberSeed {
  kode: string;
  nama: string;
  status: 'aktif' | 'nonaktif';
  poinBuckets: Array<{
    poin: number;
    hariLalu: number;
    masaBerlakuHari?: number;
  }>;
}

const DUMMY_MEMBERS: DummyMemberSeed[] = [
  {
    kode: 'ZC-8F3K2Q',
    nama: 'Rani',
    status: 'aktif',
    // Total 133 poin dalam 3 bucket FIFO (8, 70, 55) sesuai T-07
    poinBuckets: [
      { poin: 8, hariLalu: 40 },
      { poin: 70, hariLalu: 25 },
      { poin: 55, hariLalu: 10 },
    ],
  },
  {
    kode: 'ZC-4M9T7B',
    nama: 'Dimas',
    status: 'aktif',
    poinBuckets: [{ poin: 46, hariLalu: 14 }],
  },
  {
    kode: 'ZC-2X6P8D',
    nama: 'Salsa',
    status: 'aktif',
    poinBuckets: [{ poin: 310, hariLalu: 64 }],
  },
  {
    kode: 'ZC-9H5N3C',
    nama: 'Kevin',
    status: 'aktif',
    poinBuckets: [{ poin: 205, hariLalu: 18 }],
  },
  {
    kode: 'ZC-7R2W4F',
    nama: 'Nabila',
    status: 'aktif',
    poinBuckets: [{ poin: 64, hariLalu: 61 }],
  },
  {
    kode: 'ZC-3L8V6J',
    nama: 'Bagas',
    status: 'aktif',
    poinBuckets: [{ poin: 12, hariLalu: 76 }],
  },
  {
    kode: 'ZC-5D1Q9K',
    nama: 'Tiara',
    status: 'aktif',
    poinBuckets: [{ poin: 88, hariLalu: 7 }],
  },
  {
    kode: 'ZC-6B4Z2M',
    nama: 'Fikri',
    status: 'nonaktif',
    poinBuckets: [{ poin: 33, hariLalu: 30 }],
  },
];

/**
 * Memuat variabel dari .env.local atau .env bila belum tersedia di process.env.
 */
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
  const now = new Date();

  for (const item of DUMMY_MEMBERS) {
    const { data: existing, error: findError } = await supabase
      .from('members')
      .select('id')
      .eq('kode', item.kode)
      .maybeSingle();

    if (findError) {
      throw new Error(`Gagal cek member ${item.kode}: ${findError.message}`);
    }

    if (existing) {
      console.log(`• Member ${item.kode} (${item.nama}) sudah ada, dilewati.`);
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

    const txRows = item.poinBuckets.map((bucket) => {
      const txDate = addDays(now, -bucket.hariLalu);
      const expireDate = addDays(txDate, bucket.masaBerlakuHari ?? 365);
      const nominal = bucket.poin * 1000;
      return {
        member_id: inserted.id,
        tanggal: txDate.toISOString(),
        harga_jasa: nominal,
        potongan_rupiah: 0,
        nominal,
        metode: 'qris',
        poin_didapat: bucket.poin,
        sisa_poin: bucket.poin,
        tanggal_hangus: toJakartaDateString(expireDate),
      };
    });

    const { error: txError } = await supabase.from('transactions').insert(txRows);
    if (txError) {
      throw new Error(`Gagal insert transaksi dummy ${item.kode}: ${txError.message}`);
    }
    console.log(`✓ Dummy member ${item.kode} (${item.nama}) ditambahkan.`);
  }
}

async function main(): Promise<void> {
  loadLocalEnv();
  await seedOwner();

  if (process.argv.includes('--with-dummy')) {
    await seedDummyMembers();
  } else {
    console.log('Info: jalankan dengan --with-dummy untuk ikut mengisi 8 member uji.');
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
