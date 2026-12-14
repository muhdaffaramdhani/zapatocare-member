import assert from 'node:assert/strict';
import { CUSTOMER_COOKIE_NAME } from '../api/_lib/auth.js';
import { getSupabaseAdmin } from '../api/_lib/supabase.js';
import buatPinHandler from '../api/_handlers/pelanggan/buat-pin.js';
import keluarHandler from '../api/_handlers/pelanggan/keluar.js';
import masukHandler from '../api/_handlers/pelanggan/masuk.js';
import ubahPinHandler from '../api/_handlers/pelanggan/ubah-pin.js';
import { extractCookiePair, invokeHandler, loadLocalEnvForTests } from './helpers/mock-http.js';

loadLocalEnvForTests();

const TEST_KODE_RAW = '8F3K2Q'; // 6 karakter tanpa prefix ZC- (menguji normalisasi T-31)
const TEST_KODE = 'ZC-8F3K2Q';

async function resetTestMemberPin(): Promise<void> {
  const supabase = getSupabaseAdmin();
  await supabase
    .from('members')
    .update({ pin_hash: null, pin_gagal: 0, pin_terkunci_sampai: null })
    .eq('kode', TEST_KODE);
}

async function runTests(): Promise<void> {
  await resetTestMemberPin();
  let passed = 0;

  try {
    // 1. T-14: Login pertama kali (pin_hash null) -> { perlu_buat_pin: true }
    const firstRes = await invokeHandler<{ perlu_buat_pin: boolean; kode: string }>(masukHandler, {
      method: 'POST',
      body: { kode: TEST_KODE_RAW },
    });
    assert.equal(firstRes.status, 200);
    assert.equal(firstRes.body.perlu_buat_pin, true);
    assert.equal(firstRes.body.kode, TEST_KODE);
    passed += 1;
    console.log('✓ T-14 (A-01): Login pertama kali mengembalikan perlu_buat_pin: true');

    // 2. T-14: Buat PIN pertama kali (A-02) -> 200 + langsung set cookie
    const createRes = await invokeHandler<{ ok: boolean; kode: string }>(buatPinHandler, {
      method: 'POST',
      body: { kode: TEST_KODE_RAW, pin: '123456', pin_ulang: '123456' },
    });
    assert.equal(createRes.status, 200);
    assert.equal(createRes.body.ok, true);
    const custCookie = extractCookiePair(createRes.setCookies, CUSTOMER_COOKIE_NAME);
    passed += 1;
    console.log('✓ T-14 (A-02): POST /api/pelanggan/buat-pin berhasil & membuka sesi');

    // 3. Buat PIN kedua kalinya harus ditolak 409 PIN_SUDAH_ADA
    const dupPinRes = await invokeHandler<{ kode: string }>(buatPinHandler, {
      method: 'POST',
      body: { kode: TEST_KODE, pin: '123456', pin_ulang: '123456' },
    });
    assert.equal(dupPinRes.status, 409);
    assert.equal(dupPinRes.body.kode, 'PIN_SUDAH_ADA');
    passed += 1;
    console.log('✓ A-02 (negatif): Buat PIN ulang saat pin_hash sudah ada ditolak 409');

    // 4. T-31: Login 6 karakter + PIN berhasil
    const loginRes = await invokeHandler<{ ok: boolean; perlu_buat_pin: boolean }>(masukHandler, {
      method: 'POST',
      body: { kode: TEST_KODE_RAW, pin: '123456' },
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.body.ok, true);
    assert.equal(loginRes.body.perlu_buat_pin, false);
    passed += 1;
    console.log('✓ T-31 (A-01): Login pelanggan dengan 6 karakter kode + PIN berhasil');

    // 5. Pesan error kode salah dan PIN salah seragam
    const badCodeRes = await invokeHandler<{ kode: string; pesan: string }>(masukHandler, {
      method: 'POST',
      body: { kode: 'ZC-000000', pin: '123456' },
    });
    const badPinRes = await invokeHandler<{ kode: string; pesan: string }>(masukHandler, {
      method: 'POST',
      body: { kode: TEST_KODE, pin: '999999' },
    });
    assert.equal(badCodeRes.status, 401);
    assert.equal(badPinRes.status, 401);
    assert.equal(badCodeRes.body.pesan, badPinRes.body.pesan);
    passed += 1;
    console.log('✓ SEC (A-01): Pesan error kode salah dan PIN salah seragam');

    // 6. T-13: 4x salah lagi (total 5x) -> lockout 5 menit (429 AKUN_TERKUNCI)
    for (let i = 0; i < 3; i += 1) {
      const r = await invokeHandler<{ kode: string }>(masukHandler, {
        method: 'POST',
        body: { kode: TEST_KODE, pin: '999999' },
      });
      assert.equal(r.status, 401);
    }
    const lockRes = await invokeHandler<{ kode: string }>(masukHandler, {
      method: 'POST',
      body: { kode: TEST_KODE, pin: '999999' },
    });
    assert.equal(lockRes.status, 429);
    assert.equal(lockRes.body.kode, 'AKUN_TERKUNCI');

    // Meski PIN benar saat terkunci, tetap ditolak 429
    const lockedCorrectRes = await invokeHandler<{ kode: string }>(masukHandler, {
      method: 'POST',
      body: { kode: TEST_KODE, pin: '123456' },
    });
    assert.equal(lockedCorrectRes.status, 429);
    passed += 1;
    console.log('✓ T-13 (A-01): Lockout 5 menit setelah 5x PIN salah');

    // 7. A-03: Ubah PIN (memakai sesi pelanggan yang valid)
    const changeRes = await invokeHandler<{ ok: boolean }>(ubahPinHandler, {
      method: 'POST',
      cookie: custCookie,
      body: { pin_lama: '123456', pin_baru: '654321' },
    });
    assert.equal(changeRes.status, 200);
    assert.equal(changeRes.body.ok, true);
    passed += 1;
    console.log('✓ A-03: POST /api/pelanggan/ubah-pin berhasil');

    // 8. A-04: Keluar
    const logoutRes = await invokeHandler<{ ok: boolean }>(keluarHandler, {
      method: 'POST',
      cookie: custCookie,
    });
    assert.equal(logoutRes.status, 200);
    assert.ok(
      logoutRes.setCookies.some(
        (c) => c.startsWith(`${CUSTOMER_COOKIE_NAME}=`) && c.includes('Max-Age=0')
      )
    );
    passed += 1;
    console.log('✓ A-04: POST /api/pelanggan/keluar hapus cookie sesi pelanggan');

    console.log(`\nSemua uji API Customer Auth lulus: ${passed}/8 PASS`);
  } finally {
    await resetTestMemberPin();
  }
}

runTests().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
