import assert from 'node:assert/strict';
import { OWNER_COOKIE_NAME } from '../api/_lib/auth.js';
import { requireEnv } from '../api/_lib/env.js';
import masukHandler from '../api/_handlers/owner/masuk.js';
import keluarHandler from '../api/_handlers/owner/keluar.js';
import ubahPinHandler from '../api/_handlers/owner/ubah-pin.js';
import { extractCookiePair, invokeHandler, loadLocalEnvForTests } from './helpers/mock-http.js';

loadLocalEnvForTests();

async function runTests(): Promise<void> {
  const initialPin = requireEnv('OWNER_PIN_INITIAL');
  const tempPin = initialPin === '999999' ? '888888' : '999999';
  let passed = 0;

  // 1. PIN salah -> 401
  const wrongRes = await invokeHandler<{ kode: string }>(masukHandler, {
    method: 'POST',
    body: { pin: '000000' },
  });
  assert.equal(wrongRes.status, 401);
  assert.equal(wrongRes.body.kode, 'PIN_SALAH');
  passed += 1;
  console.log('✓ A-07 (negatif): POST /api/owner/masuk PIN salah → 401 PIN_SALAH');

  // 2. PIN benar -> 200 + Set-Cookie zc_owner_session
  const okRes = await invokeHandler<{ ok: boolean }>(masukHandler, {
    method: 'POST',
    body: { pin: initialPin },
  });
  assert.equal(okRes.status, 200);
  assert.equal(okRes.body.ok, true);
  const ownerCookie = extractCookiePair(okRes.setCookies, OWNER_COOKIE_NAME);
  passed += 1;
  console.log('✓ A-07 (positif): POST /api/owner/masuk PIN benar → 200 + cookie sesi owner');

  // 3. Ubah PIN tanpa sesi -> 401
  const unauthRes = await invokeHandler<{ kode: string }>(ubahPinHandler, {
    method: 'POST',
    body: { pin_lama: initialPin, pin_baru: tempPin },
  });
  assert.equal(unauthRes.status, 401);
  assert.equal(unauthRes.body.kode, 'TIDAK_TEROTORISASI');
  passed += 1;
  console.log('✓ A-08 (auth): POST /api/owner/ubah-pin tanpa cookie → 401');

  // 4. Ubah PIN dengan pin_lama salah -> 401
  const badOldRes = await invokeHandler<{ kode: string }>(ubahPinHandler, {
    method: 'POST',
    cookie: ownerCookie,
    body: { pin_lama: '000000', pin_baru: tempPin },
  });
  assert.equal(badOldRes.status, 401);
  assert.equal(badOldRes.body.kode, 'PIN_SALAH');
  passed += 1;
  console.log('✓ A-08 (negatif): POST /api/owner/ubah-pin PIN lama salah → 401');

  // 5. Ubah PIN ke tempPin, verifikasi login tempPin, lalu kembalikan ke initialPin
  const changeRes = await invokeHandler<{ ok: boolean }>(ubahPinHandler, {
    method: 'POST',
    cookie: ownerCookie,
    body: { pin_lama: initialPin, pin_baru: tempPin },
  });
  assert.equal(changeRes.status, 200);
  assert.equal(changeRes.body.ok, true);

  const loginNewRes = await invokeHandler<{ ok: boolean }>(masukHandler, {
    method: 'POST',
    body: { pin: tempPin },
  });
  assert.equal(loginNewRes.status, 200);

  const revertRes = await invokeHandler<{ ok: boolean }>(ubahPinHandler, {
    method: 'POST',
    cookie: ownerCookie,
    body: { pin_lama: tempPin, pin_baru: initialPin },
  });
  assert.equal(revertRes.status, 200);
  passed += 1;
  console.log('✓ A-08 (positif): POST /api/owner/ubah-pin berhasil ubah & kembalikan PIN awal');

  // 6. Keluar -> 200 + Max-Age=0
  const logoutRes = await invokeHandler<{ ok: boolean }>(keluarHandler, {
    method: 'POST',
    cookie: ownerCookie,
  });
  assert.equal(logoutRes.status, 200);
  assert.equal(logoutRes.body.ok, true);
  assert.ok(logoutRes.setCookies.some((c) => c.startsWith(`${OWNER_COOKIE_NAME}=`) && c.includes('Max-Age=0')));
  passed += 1;
  console.log('✓ A-08 (keluar): POST /api/owner/keluar hapus cookie sesi owner');

  console.log(`\nSemua uji API Owner Auth lulus: ${passed}/6 PASS`);
}

runTests().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
