import assert from 'node:assert/strict';
import {
  CUSTOMER_COOKIE_NAME,
  CUSTOMER_TTL_SECONDS,
  OWNER_COOKIE_NAME,
  OWNER_TTL_SECONDS,
  buildClearCookie,
  buildSessionCookie,
  hashPin,
  isLockedOut,
  isValidPin,
  nextLockoutState,
  parseCookies,
  signCustomerToken,
  signOwnerToken,
  verifyCustomerToken,
  verifyOwnerToken,
  verifyPin,
} from '../api/_lib/auth.js';
import { decryptQrPayload, encryptQrPayload } from '../api/_lib/qr.js';

// Set dummy test secrets hanya di memori proses uji (bukan secret produksi)
process.env.JWT_SECRET_CUSTOMER = 'test_customer_secret_key_for_unit_tests_only_12345';
process.env.JWT_SECRET_OWNER = 'test_owner_secret_key_for_unit_tests_only_67890';
process.env.QR_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

async function runTests(): Promise<void> {
  let passed = 0;

  // 1. Validasi & hash PIN bcrypt
  assert.equal(isValidPin('123456'), true);
  assert.equal(isValidPin('12345'), false);
  assert.equal(isValidPin('12345a'), false);
  const hash = await hashPin('654321');
  assert.ok(hash.startsWith('$2'));
  assert.equal(await verifyPin('654321', hash), true);
  assert.equal(await verifyPin('111111', hash), false);
  passed += 1;
  console.log('✓ SEC-01: Validasi format PIN & bcrypt hash/verify');

  // 2. Lockout 5x gagal → terkunci 5 menit
  const baseNow = new Date('2026-12-14T10:00:00.000Z');
  for (let i = 0; i < 4; i += 1) {
    const state = nextLockoutState(i, baseNow);
    assert.equal(state.locked, false);
    assert.equal(state.pin_gagal, i + 1);
    assert.equal(state.pin_terkunci_sampai, null);
  }
  const lockedState = nextLockoutState(4, baseNow);
  assert.equal(lockedState.locked, true);
  assert.equal(lockedState.pin_gagal, 0);
  assert.ok(lockedState.pin_terkunci_sampai);
  assert.equal(isLockedOut(lockedState.pin_terkunci_sampai, new Date('2026-12-14T10:04:59.000Z')), true);
  assert.equal(isLockedOut(lockedState.pin_terkunci_sampai, new Date('2026-12-14T10:05:01.000Z')), false);
  passed += 1;
  console.log('✓ SEC-02: Brute-force lockout 5 menit setelah 5x PIN salah');

  // 3. Isolasi JWT sesi Pelanggan vs Owner
  const custToken = await signCustomerToken({ memberId: 'uuid-1', kode: 'ZC-8F3K2Q' });
  const ownerToken = await signOwnerToken();

  const verifiedCust = await verifyCustomerToken(custToken);
  assert.deepEqual(verifiedCust, { memberId: 'uuid-1', kode: 'ZC-8F3K2Q' });
  assert.equal(await verifyOwnerToken(ownerToken), true);

  // Token pelanggan tidak boleh lolos verifikasi owner dan sebaliknya
  assert.equal(await verifyOwnerToken(custToken), false);
  assert.equal(await verifyCustomerToken(ownerToken), null);
  passed += 1;
  console.log('✓ SEC-03: Isolasi token JWT pelanggan (24j) vs owner (8j)');

  // 4. Cookie HttpOnly; SameSite=Strict & parseCookies
  const custCookie = buildSessionCookie(CUSTOMER_COOKIE_NAME, custToken, CUSTOMER_TTL_SECONDS);
  const ownerCookie = buildSessionCookie(OWNER_COOKIE_NAME, ownerToken, OWNER_TTL_SECONDS);
  assert.ok(custCookie.includes('HttpOnly'));
  assert.ok(custCookie.includes('SameSite=Strict'));
  assert.ok(custCookie.includes('Max-Age=86400'));
  assert.ok(ownerCookie.includes('Max-Age=28800'));

  const cleared = buildClearCookie(CUSTOMER_COOKIE_NAME);
  assert.ok(cleared.includes('Max-Age=0'));

  const parsed = parseCookies(`${CUSTOMER_COOKIE_NAME}=${custToken}; ${OWNER_COOKIE_NAME}=${ownerToken}`);
  assert.equal(parsed[CUSTOMER_COOKIE_NAME], custToken);
  assert.equal(parsed[OWNER_COOKIE_NAME], ownerToken);
  passed += 1;
  console.log('✓ SEC-04: Format cookie HttpOnly/SameSite=Strict & parseCookies');

  // 5. Enkripsi & Dekripsi QR AES-256-GCM
  const qr1 = encryptQrPayload('ZC-8F3K2Q', 1);
  const qr2 = encryptQrPayload('ZC-8F3K2Q', 1);
  assert.notEqual(qr1, qr2, 'IV acak harus menghasilkan ciphertext berbeda');
  assert.equal(qr1.includes('ZC-8F3K2Q'), false, 'Plaintext kode tidak boleh terlihat di QR');

  const decoded = decryptQrPayload(qr1);
  assert.deepEqual(decoded, { kode: 'ZC-8F3K2Q', qrVersi: 1 });

  // Payload rusak / dimodifikasi / kunci salah harus return null
  assert.equal(decryptQrPayload(`${qr1}tamper`), null);
  assert.equal(decryptQrPayload('ZC-8F3K2Q'), null);
  assert.equal(
    decryptQrPayload(qr1, 'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff'),
    null
  );
  passed += 1;
  console.log('✓ SEC-05: Enkripsi/dekripsi QR AES-256-GCM & penolakan payload rusak');

  console.log(`\nSemua uji keamanan lulus: ${passed}/5 PASS`);
}

runTests().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
