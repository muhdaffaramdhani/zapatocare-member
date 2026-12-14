import assert from 'node:assert/strict';
import { OWNER_COOKIE_NAME } from '../api/_lib/auth.js';
import { requireEnv } from '../api/_lib/env.js';
import { addDaysYmd, getJakartaToday } from '../api/_lib/member-helpers.js';
import { getSupabaseAdmin } from '../api/_lib/supabase.js';
import ownerMasukHandler from '../api/_handlers/owner/masuk.js';
import hitungHandler from '../api/_handlers/transaksi/hitung.js';
import transaksiHandler from '../api/_handlers/transaksi/index.js';
import { extractCookiePair, invokeHandler, loadLocalEnvForTests } from './helpers/mock-http.js';

loadLocalEnvForTests();

async function cleanupTestMember(memberId: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { data: reds } = await supabase
    .from('redemptions')
    .select('id')
    .eq('member_id', memberId);

  const redIds = (reds ?? []).map((r) => r.id);
  if (redIds.length > 0) {
    await supabase.from('redemption_items').delete().in('redemption_id', redIds);
    await supabase.from('redemptions').delete().in('id', redIds);
  }
  await supabase.from('transactions').delete().eq('member_id', memberId);
  await supabase.from('members').delete().eq('id', memberId);
}

async function runTests(): Promise<void> {
  const initialPin = requireEnv('OWNER_PIN_INITIAL');
  const loginRes = await invokeHandler<{ ok: boolean }>(ownerMasukHandler, {
    method: 'POST',
    body: { pin: initialPin },
  });
  assert.equal(loginRes.status, 200);
  const ownerCookie = extractCookiePair(loginRes.setCookies, OWNER_COOKIE_NAME);

  const supabase = getSupabaseAdmin();
  const createdIds: string[] = [];
  let passed = 0;

  try {
    // 1. A-16: Pratinjau tanpa menulis ke DB (Rani ZC-8F3K2Q, 133 poin)
    const prevCash = await invokeHandler<{
      poin_dipakai: number;
      potongan: number;
      total_bayar: number;
      poin_baru: number;
      poin_setelah: number;
    }>(hitungHandler, {
      method: 'POST',
      cookie: ownerCookie,
      body: { kode: 'ZC-8F3K2Q', harga: 35000, metode: 'cash', poin_diminta: 75 },
    });
    assert.equal(prevCash.status, 200);
    assert.equal(prevCash.body.poin_dipakai, 60);
    assert.equal(prevCash.body.total_bayar, 32000);
    assert.equal(prevCash.body.poin_setelah, 105);
    passed += 1;
    console.log('✓ A-16: POST /api/transaksi/hitung pratinjau Cash sesuai T-01');

    // 2. T-08: Member nonaktif (Fikri ZC-6B4Z2M) ditolak 403 MEMBER_NONAKTIF
    const nonaktifRes = await invokeHandler<{ kode: string }>(transaksiHandler, {
      method: 'POST',
      cookie: ownerCookie,
      body: { kode: 'ZC-6B4Z2M', harga: 35000, metode: 'cash', poin_diminta: 0 },
    });
    assert.equal(nonaktifRes.status, 403);
    assert.equal(nonaktifRes.body.kode, 'MEMBER_NONAKTIF');
    passed += 1;
    console.log('✓ T-08 (A-17): Member nonaktif ditolak 403 MEMBER_NONAKTIF');

    // 3. T-09 & T-10: Poin melebihi batas (422) & Harga tidak kelipatan 500 (400)
    const overRes = await invokeHandler<{ kode: string; maks: number }>(transaksiHandler, {
      method: 'POST',
      cookie: ownerCookie,
      body: { kode: 'ZC-8F3K2Q', harga: 35000, metode: 'qris', poin_diminta: 200 },
    });
    assert.equal(overRes.status, 422);
    assert.equal(overRes.body.kode, 'POIN_MELEBIHI_BATAS');
    assert.equal(overRes.body.maks, 133);

    const badHargaRes = await invokeHandler<{ kode: string }>(transaksiHandler, {
      method: 'POST',
      cookie: ownerCookie,
      body: { kode: 'ZC-8F3K2Q', harga: 35200, metode: 'cash', poin_diminta: 0 },
    });
    assert.equal(badHargaRes.status, 400);
    assert.equal(badHargaRes.body.kode, 'HARGA_TIDAK_VALID');
    passed += 1;
    console.log('✓ T-09 & T-10 (A-17): POIN_MELEBIHI_BATAS (422) & HARGA_TIDAK_VALID (400)');

    // 4. T-07 & T-12: FIFO (8, 70, 55) + 50 poin kedaluwarsa diabaikan
    const todayYmd = getJakartaToday();
    const { data: fifoMember, error: mErr } = await supabase
      .from('members')
      .insert({ kode: 'ZC-TST001', nama: 'Uji FIFO', status: 'aktif' })
      .select('id, kode')
      .single();
    assert.ok(!mErr && fifoMember);
    createdIds.push(fifoMember.id);

    const { data: seededTxs, error: txErr } = await supabase
      .from('transactions')
      .insert([
        {
          member_id: fifoMember.id,
          tanggal: '2025-10-01T10:00:00Z',
          harga_jasa: 50000,
          potongan_rupiah: 0,
          nominal: 50000,
          metode: 'qris',
          poin_didapat: 50,
          sisa_poin: 50,
          tanggal_hangus: addDaysYmd(todayYmd, -1), // T-12: kedaluwarsa kemarin
        },
        {
          member_id: fifoMember.id,
          tanggal: '2026-10-01T10:00:00Z',
          harga_jasa: 8000,
          potongan_rupiah: 0,
          nominal: 8000,
          metode: 'qris',
          poin_didapat: 8,
          sisa_poin: 8,
          tanggal_hangus: addDaysYmd(todayYmd, 300),
        },
        {
          member_id: fifoMember.id,
          tanggal: '2026-10-15T10:00:00Z',
          harga_jasa: 70000,
          potongan_rupiah: 0,
          nominal: 70000,
          metode: 'qris',
          poin_didapat: 70,
          sisa_poin: 70,
          tanggal_hangus: addDaysYmd(todayYmd, 315),
        },
        {
          member_id: fifoMember.id,
          tanggal: '2026-11-01T10:00:00Z',
          harga_jasa: 55000,
          potongan_rupiah: 0,
          nominal: 55000,
          metode: 'qris',
          poin_didapat: 55,
          sisa_poin: 55,
          tanggal_hangus: addDaysYmd(todayYmd, 330),
        },
      ])
      .select('id, tanggal')
      .order('tanggal', { ascending: true });
    assert.ok(!txErr && seededTxs);

    const fifoRes = await invokeHandler<{
      poin_dipakai: number;
      total_bayar: number;
      poin_didapat: number;
      poin_setelah: number;
    }>(transaksiHandler, {
      method: 'POST',
      cookie: ownerCookie,
      body: { kode: 'ZC-TST001', harga: 35000, metode: 'cash', poin_diminta: 75 },
    });
    assert.equal(fifoRes.status, 201);
    assert.equal(fifoRes.body.poin_dipakai, 60);
    assert.equal(fifoRes.body.total_bayar, 32000);
    assert.equal(fifoRes.body.poin_didapat, 32);
    assert.equal(fifoRes.body.poin_setelah, 105);

    const { data: afterTxs } = await supabase
      .from('transactions')
      .select('tanggal, sisa_poin')
      .eq('member_id', fifoMember.id)
      .order('tanggal', { ascending: true });

    assert.deepEqual(
      (afterTxs ?? []).map((t) => t.sisa_poin),
      [50, 0, 18, 55, 32] // expired tetap 50 (diabaikan), aktif: 0, 18, 55 + baru 32 = 105
    );
    passed += 1;
    console.log('✓ T-07 & T-12 (A-17): Pengurangan FIFO (8,70,55→0,18,55) & poin kedaluwarsa diabaikan');

    // 5. T-11: Konkurensi 2 transaksi bersamaan (FOR UPDATE mencegah poin ganda/negatif)
    const { data: concMember, error: cErr } = await supabase
      .from('members')
      .insert({ kode: 'ZC-TST002', nama: 'Uji Konkurensi', status: 'aktif' })
      .select('id, kode')
      .single();
    assert.ok(!cErr && concMember);
    createdIds.push(concMember.id);

    await supabase.from('transactions').insert({
      member_id: concMember.id,
      tanggal: '2026-11-01T10:00:00Z',
      harga_jasa: 100000,
      potongan_rupiah: 0,
      nominal: 100000,
      metode: 'qris',
      poin_didapat: 100,
      sisa_poin: 100,
      tanggal_hangus: addDaysYmd(todayYmd, 300),
    });

    const [r1, r2] = await Promise.all([
      invokeHandler<{ kode?: string; poin_dipakai?: number }>(transaksiHandler, {
        method: 'POST',
        cookie: ownerCookie,
        body: { kode: 'ZC-TST002', harga: 20000, metode: 'qris', poin_diminta: 80 },
      }),
      invokeHandler<{ kode?: string; poin_dipakai?: number }>(transaksiHandler, {
        method: 'POST',
        cookie: ownerCookie,
        body: { kode: 'ZC-TST002', harga: 20000, metode: 'qris', poin_diminta: 80 },
      }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    assert.deepEqual(statuses, [201, 422]);
    const { data: concTxs } = await supabase
      .from('transactions')
      .select('sisa_poin')
      .eq('member_id', concMember.id);
    assert.ok((concTxs ?? []).every((t) => t.sisa_poin >= 0));
    const totalSisa = (concTxs ?? []).reduce((s, t) => s + t.sisa_poin, 0);
    assert.equal(totalSisa, 36); // 100 - 80 + 16 = 36
    passed += 1;
    console.log('✓ T-11 (A-17): Konkurensi 2 transaksi bersamaan diproses berurutan tanpa saldo negatif');

    console.log(`\nSemua uji API Transaksi lulus: ${passed}/5 PASS`);
  } finally {
    for (const id of createdIds) {
      await cleanupTestMember(id);
    }
  }
}

runTests().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
