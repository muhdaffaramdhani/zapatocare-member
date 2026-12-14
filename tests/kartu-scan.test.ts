import assert from 'node:assert/strict';
import { OWNER_COOKIE_NAME } from '../api/_lib/auth.js';
import { requireEnv } from '../api/_lib/env.js';
import { addDaysYmd, getJakartaToday } from '../api/_lib/member-helpers.js';
import { encryptQrPayload } from '../api/_lib/qr.js';
import { getSupabaseAdmin } from '../api/_lib/supabase.js';
import updateKartuHandler from '../api/_handlers/kartu/[id].js';
import terbitkanKartuHandler from '../api/_handlers/members/[kode]/kartu.js';
import ownerMasukHandler from '../api/_handlers/owner/masuk.js';
import scanHandler from '../api/_handlers/owner/scan.js';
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
  await supabase.from('kartu_fisik').delete().eq('member_id', memberId);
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
    const todayYmd = getJakartaToday();
    const { data: testMember, error: mErr } = await supabase
      .from('members')
      .insert({ kode: 'ZC-KRT001', nama: 'Uji Kartu', status: 'aktif' })
      .select('id, kode')
      .single();
    assert.ok(!mErr && testMember);
    createdIds.push(testMember.id);

    await supabase.from('transactions').insert({
      member_id: testMember.id,
      tanggal: '2026-11-01T10:00:00Z',
      harga_jasa: 150000,
      potongan_rupiah: 0,
      nominal: 150000,
      metode: 'qris',
      poin_didapat: 150,
      sisa_poin: 150,
      tanggal_hangus: addDaysYmd(todayYmd, 300),
    });

    // 1. T-20: Terbitkan Tag Lanyard via poin (100 poin) -> sisa 50
    const tagRes = await invokeHandler<{
      kartu_id: string;
      poin_dipakai: number;
      poin_setelah: number;
      qr: string;
    }>(terbitkanKartuHandler, {
      method: 'POST',
      url: '/api/members/ZC-KRT001/kartu',
      cookie: ownerCookie,
      body: { jenis: 'tag_lanyard', cara: 'poin' },
    });
    assert.equal(tagRes.status, 201);
    assert.equal(tagRes.body.poin_dipakai, 100);
    assert.equal(tagRes.body.poin_setelah, 50);
    const qrV1 = tagRes.body.qr;
    passed += 1;
    console.log('✓ T-20 (A-20): Penerbitan kartu fisik via poin (100 poin FIFO) berhasil');

    // 2. T-21: Poin kurang (sisa 50, minta tag_lanyard 100 poin) -> 422 POIN_TIDAK_CUKUP
    const kurangRes = await invokeHandler<{ kode: string }>(terbitkanKartuHandler, {
      method: 'POST',
      url: '/api/members/ZC-KRT001/kartu',
      cookie: ownerCookie,
      body: { jenis: 'tag_lanyard', cara: 'poin' },
    });
    assert.equal(kurangRes.status, 422);
    assert.equal(kurangRes.body.kode, 'POIN_TIDAK_CUKUP');
    passed += 1;
    console.log('✓ T-21 (A-20): Penerbitan kartu ditolak 422 jika poin kurang');

    // 3. T-22: Terbitkan via tunai (0 poin terpakai)
    const tunaiRes = await invokeHandler<{ kartu_id: string; poin_dipakai: number; poin_setelah: number }>(
      terbitkanKartuHandler,
      {
        method: 'POST',
        url: '/api/members/ZC-KRT001/kartu',
        cookie: ownerCookie,
        body: { jenis: 'emoney_custom', cara: 'tunai' },
      }
    );
    assert.equal(tunaiRes.status, 201);
    assert.equal(tunaiRes.body.poin_dipakai, 0);
    assert.equal(tunaiRes.body.poin_setelah, 50);
    passed += 1;
    console.log('✓ T-22 (A-20): Penerbitan kartu fisik via tunai tidak memotong poin');

    // 4. T-23: Member nonaktif ditolak 403
    const nonaktifRes = await invokeHandler<{ kode: string }>(terbitkanKartuHandler, {
      method: 'POST',
      url: '/api/members/ZC-6B4Z2M/kartu',
      cookie: ownerCookie,
      body: { jenis: 'tag_lanyard', cara: 'tunai' },
    });
    assert.equal(nonaktifRes.status, 403);
    assert.equal(nonaktifRes.body.kode, 'MEMBER_NONAKTIF');
    passed += 1;
    console.log('✓ T-23 (A-20): Member nonaktif ditolak 403 MEMBER_NONAKTIF');

    // 5. T-24: Konkurensi 2 penerbitan kartu via poin bersamaan (sisa 50 vs paket/tag)
    const { data: concM } = await supabase
      .from('members')
      .insert({ kode: 'ZC-KRT002', nama: 'Uji Konk Kartu', status: 'aktif' })
      .select('id, kode')
      .single();
    assert.ok(concM);
    createdIds.push(concM.id);
    await supabase.from('transactions').insert({
      member_id: concM.id,
      tanggal: '2026-11-01T10:00:00Z',
      harga_jasa: 120000,
      potongan_rupiah: 0,
      nominal: 120000,
      metode: 'qris',
      poin_didapat: 120,
      sisa_poin: 120,
      tanggal_hangus: addDaysYmd(todayYmd, 300),
    });

    const [c1, c2] = await Promise.all([
      invokeHandler(terbitkanKartuHandler, {
        method: 'POST',
        url: '/api/members/ZC-KRT002/kartu',
        cookie: ownerCookie,
        body: { jenis: 'tag_lanyard', cara: 'poin' },
      }),
      invokeHandler(terbitkanKartuHandler, {
        method: 'POST',
        url: '/api/members/ZC-KRT002/kartu',
        cookie: ownerCookie,
        body: { jenis: 'tag_lanyard', cara: 'poin' },
      }),
    ]);
    assert.deepEqual([c1.status, c2.status].sort(), [201, 422]);
    passed += 1;
    console.log('✓ T-24 (A-20): Konkurensi penerbitan kartu via poin aman (201 & 422)');

    // 6. T-26, T-27, T-28: Scan QR oleh Owner berhasil; tanpa sesi ditolak 401; payload rusak 404
    const scanOk = await invokeHandler<{ kode: string; poin_aktif: number }>(scanHandler, {
      method: 'POST',
      cookie: ownerCookie,
      body: { payload: qrV1 },
    });
    assert.equal(scanOk.status, 200);
    assert.equal(scanOk.body.kode, 'ZC-KRT001');
    assert.equal(scanOk.body.poin_aktif, 50);

    const scanNoAuth = await invokeHandler(scanHandler, {
      method: 'POST',
      body: { payload: qrV1 },
    });
    assert.equal(scanNoAuth.status, 401);

    const scanBad = await invokeHandler<{ kode: string }>(scanHandler, {
      method: 'POST',
      cookie: ownerCookie,
      body: { payload: 'bukan-qr-valid' },
    });
    assert.equal(scanBad.status, 404);
    assert.equal(scanBad.body.kode, 'QR_TIDAK_VALID');
    passed += 1;
    console.log('✓ T-26, T-27, T-28 (A-22): Scan QR owner berhasil, non-owner 401, rusak 404');

    // 7. T-29 & T-30: Tandai kartu hilang menaikkan qr_versi -> QR v1 ditolak, QR v2 diterima
    const lostRes = await invokeHandler<{ status: string; qr_versi: number }>(updateKartuHandler, {
      method: 'PATCH',
      url: `/api/kartu/${tagRes.body.kartu_id}`,
      cookie: ownerCookie,
      body: { status: 'hilang' },
    });
    assert.equal(lostRes.status, 200);
    assert.equal(lostRes.body.status, 'hilang');
    assert.equal(lostRes.body.qr_versi, 2);

    const scanOldRes = await invokeHandler<{ kode: string }>(scanHandler, {
      method: 'POST',
      cookie: ownerCookie,
      body: { payload: qrV1 },
    });
    assert.equal(scanOldRes.status, 404);
    assert.equal(scanOldRes.body.kode, 'QR_TIDAK_VALID');

    const qrV2 = encryptQrPayload('ZC-KRT001', 2);
    const scanNewRes = await invokeHandler<{ kode: string }>(scanHandler, {
      method: 'POST',
      cookie: ownerCookie,
      body: { payload: qrV2 },
    });
    assert.equal(scanNewRes.status, 200);
    assert.equal(scanNewRes.body.kode, 'ZC-KRT001');
    passed += 1;
    console.log('✓ T-29 & T-30 (A-21 & A-22): Kartu hilang menaikkan qr_versi & menolak QR lama');

    console.log(`\nSemua uji API Kartu Fisik & Scan QR lulus: ${passed}/7 PASS`);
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
