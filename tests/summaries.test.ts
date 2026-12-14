import assert from 'node:assert/strict';
import {
  CUSTOMER_COOKIE_NAME,
  OWNER_COOKIE_NAME,
  signCustomerToken,
} from '../api/_lib/auth.js';
import { requireEnv } from '../api/_lib/env.js';
import { decryptQrPayload } from '../api/_lib/qr.js';
import { getSupabaseAdmin } from '../api/_lib/supabase.js';
import berandaHandler from '../api/_handlers/owner/beranda.js';
import dashboardHandler from '../api/_handlers/owner/dashboard.js';
import ownerMasukHandler from '../api/_handlers/owner/masuk.js';
import kartuHandler from '../api/_handlers/pelanggan/kartu.js';
import riwayatHandler from '../api/_handlers/pelanggan/riwayat.js';
import pengingatHandler from '../api/_handlers/pengingat/index.js';
import settingsHandler from '../api/_handlers/settings/index.js';
import type { SettingsData } from '../src/shared/types.js';
import { extractCookiePair, invokeHandler, loadLocalEnvForTests } from './helpers/mock-http.js';

loadLocalEnvForTests();

async function runTests(): Promise<void> {
  const initialPin = requireEnv('OWNER_PIN_INITIAL');
  const loginRes = await invokeHandler<{ ok: boolean }>(ownerMasukHandler, {
    method: 'POST',
    body: { pin: initialPin },
  });
  assert.equal(loginRes.status, 200);
  const ownerCookie = extractCookiePair(loginRes.setCookies, OWNER_COOKIE_NAME);

  const supabase = getSupabaseAdmin();
  const { data: rani } = await supabase
    .from('members')
    .select('id, kode')
    .eq('kode', 'ZC-8F3K2Q')
    .single();
  assert.ok(rani);

  const custToken = await signCustomerToken({ memberId: rani.id, kode: rani.kode });
  const custCookie = `${CUSTOMER_COOKIE_NAME}=${custToken}`;

  const { data: origSettings } = await supabase
    .from('settings')
    .select(
      'rupiah_per_poin, nilai_tukar_poin, batas_potongan_persen, masa_berlaku_hari, batas_pengingat_hari, harga_emoney_poin, harga_tag_poin, harga_paket_poin'
    )
    .eq('id', 1)
    .single();
  assert.ok(origSettings);

  let passed = 0;
  try {
    // 1. A-05: GET /api/pelanggan/kartu
    const kartuRes = await invokeHandler<{
      kode: string;
      poin_aktif: number;
      setara_potongan: number;
      qr: string;
      riwayat_terbaru: unknown[];
    }>(kartuHandler, {
      method: 'GET',
      cookie: custCookie,
    });
    assert.equal(kartuRes.status, 200);
    assert.equal(kartuRes.body.kode, 'ZC-8F3K2Q');
    assert.equal(kartuRes.body.poin_aktif, 133);
    assert.equal(kartuRes.body.setara_potongan, 6650);
    assert.equal(kartuRes.body.riwayat_terbaru.length, 3);
    assert.deepEqual(decryptQrPayload(kartuRes.body.qr), { kode: 'ZC-8F3K2Q', qrVersi: 1 });
    passed += 1;
    console.log('✓ A-05: GET /api/pelanggan/kartu mengembalikan saldo, 3 riwayat, dan QR terenkripsi');

    // 2. A-06: GET /api/pelanggan/riwayat?jenis=semua|pakai
    const riwAll = await invokeHandler<{ groups: Array<{ bulan: string; items: unknown[] }> }>(
      riwayatHandler,
      { method: 'GET', url: '/api/pelanggan/riwayat?jenis=semua', cookie: custCookie }
    );
    assert.equal(riwAll.status, 200);
    assert.ok(riwAll.body.groups.length >= 1);

    const riwPakai = await invokeHandler<{ groups: unknown[] }>(riwayatHandler, {
      method: 'GET',
      url: '/api/pelanggan/riwayat?jenis=pakai',
      cookie: custCookie,
    });
    assert.equal(riwPakai.status, 200);
    passed += 1;
    console.log('✓ A-06: GET /api/pelanggan/riwayat (semua & pakai) dikelompokkan per bulan');

    // 3. A-09: GET /api/owner/beranda
    const berandaRes = await invokeHandler<{
      tanggal_hari_ini: string;
      pengingat_teratas: unknown[];
      aktivitas_terbaru: unknown[];
    }>(berandaHandler, {
      method: 'GET',
      cookie: ownerCookie,
    });
    assert.equal(berandaRes.status, 200);
    assert.ok(berandaRes.body.pengingat_teratas.length <= 3);
    assert.ok(berandaRes.body.aktivitas_terbaru.length <= 3);
    passed += 1;
    console.log('✓ A-09: GET /api/owner/beranda mengembalikan ringkasan hari ini');

    // 4. A-10 & T-19: GET /api/owner/dashboard konsisten dengan query DB langsung
    const dashRes = await invokeHandler<{
      kpi: { member_aktif: number; poin_beredar: number; perlu_diingatkan: number };
      grafik_mingguan: Array<{ label: string; transaksi: number; omzet: number }>;
    }>(dashboardHandler, {
      method: 'GET',
      cookie: ownerCookie,
    });
    assert.equal(dashRes.status, 200);
    assert.equal(dashRes.body.grafik_mingguan.length, 4);

    const { count: activeCount } = await supabase
      .from('members')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'aktif');
    assert.equal(dashRes.body.kpi.member_aktif, activeCount);
    passed += 1;
    console.log('✓ T-19 (A-10): GET /api/owner/dashboard KPI konsisten dengan query DB');

    // 5. A-18: GET /api/pengingat
    const remRes = await invokeHandler<{
      items: Array<{ kode: string; pesan: string }>;
    }>(pengingatHandler, {
      method: 'GET',
      cookie: ownerCookie,
    });
    assert.equal(remRes.status, 200);
    const remCodes = remRes.body.items.map((i) => i.kode);
    assert.ok(remCodes.includes('ZC-2X6P8D')); // Salsa 64 hari
    assert.ok(remCodes.includes('ZC-7R2W4F')); // Nabila 61 hari
    assert.ok(remCodes.includes('ZC-3L8V6J')); // Bagas 76 hari
    assert.ok(remRes.body.items[0].pesan.includes('Halo kak '));
    passed += 1;
    console.log('✓ A-18: GET /api/pengingat memuat member >60 hari beserta pesan siap salin');

    // 6. A-19 & T-17: GET & PUT /api/settings
    const putRes = await invokeHandler<SettingsData>(settingsHandler, {
      method: 'PUT',
      cookie: ownerCookie,
      body: { nilai_tukar_poin: 75 },
    });
    assert.equal(putRes.status, 200);
    assert.equal(putRes.body.nilai_tukar_poin, 75);

    const getRes = await invokeHandler<SettingsData>(settingsHandler, {
      method: 'GET',
      cookie: ownerCookie,
    });
    assert.equal(getRes.status, 200);
    assert.equal(getRes.body.nilai_tukar_poin, 75);
    passed += 1;
    console.log('✓ T-17 (A-19): GET & PUT /api/settings berhasil menyimpan & membaca pengaturan');

    console.log(`\nSemua uji API Ringkasan & Pengaturan lulus: ${passed}/6 PASS`);
  } finally {
    await supabase.from('settings').update(origSettings).eq('id', 1);
  }
}

runTests().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
