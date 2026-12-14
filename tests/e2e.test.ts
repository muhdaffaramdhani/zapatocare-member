import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { requireEnv } from '../api/_lib/env.js';
import { getSupabaseAdmin } from '../api/_lib/supabase.js';
import { loadLocalEnvForTests } from './helpers/mock-http.js';

loadLocalEnvForTests();

const SCREENSHOT_DIR = path.resolve(process.cwd(), 'tests/screenshots');

function readPngDimensions(filePath: string): { width: number; height: number } {
  const buf = fs.readFileSync(filePath);
  const pngSig = '89504e470d0a1a0a';
  assert.equal(buf.subarray(0, 8).toString('hex'), pngSig, 'File harus berformat PNG valid');
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  return { width, height };
}

async function resetRaniPin(): Promise<void> {
  const supabase = getSupabaseAdmin();
  await supabase
    .from('members')
    .update({ pin_hash: null, pin_gagal: 0, pin_terkunci_sampai: null })
    .eq('kode', 'ZC-8F3K2Q');
}

async function runE2E(): Promise<void> {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  await resetRaniPin();

  const server = await createServer({
    server: { host: '127.0.0.1', port: 4173, strictPort: true },
  });
  await server.listen();

  const baseUrl = 'http://127.0.0.1:4173';
  const browser = await chromium.launch({ headless: true });
  const ownerPin = requireEnv('OWNER_PIN_INITIAL');
  let passed = 0;

  try {
    // =========================================================
    // 1. MOBILE VIEWPORT (390x844) — Pelanggan C1-C5 & Owner O1-O11
    // =========================================================
    const mobileCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      acceptDownloads: true,
    });
    const page = await mobileCtx.newPage();

    // C1 Masuk Pelanggan
    await page.goto(`${baseUrl}/masuk`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#c1-kode');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '01-c1-masuk-pelanggan.png') });

    // Masuk 8F3K2Q -> C2 Buat PIN
    await page.fill('#c1-kode', '8F3K2Q');
    await page.click('#c1-submit');
    await page.waitForSelector('#c2-pin');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '02-c2-buat-pin.png') });

    await page.fill('#c2-pin', '123456');
    await page.fill('#c2-pin-ulang', '123456');
    await page.click('#c2-submit');

    // C3 Kartu Member
    await page.waitForURL('**/kartu');
    await page.waitForSelector('text=133 poin');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '03-c3-kartu-member.png') });
    passed += 1;
    console.log('✓ E2E-01: Alur Pelanggan C1 → C2 → C3 Kartu Member (133 poin & QR)');

    // C4 Riwayat & C5 Akun
    await page.goto(`${baseUrl}/riwayat`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=Riwayat');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '04-c4-riwayat.png') });

    await page.goto(`${baseUrl}/akun`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=Pasang di Layar Utama');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '05-c5-akun.png') });
    passed += 1;
    console.log('✓ E2E-02: Layar C4 Riwayat & C5 Akun tampil rapi');

    // O1 Masuk Owner (Mobile)
    await page.goto(`${baseUrl}/owner/masuk`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#o1-pin');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '06-o1-masuk-owner.png') });

    await page.fill('#o1-pin', ownerPin);
    await page.click('#o1-submit');
    await page.waitForURL('**/owner');
    await page.waitForSelector('text=Catat Transaksi Cepat');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '07-o2-beranda.png') });
    passed += 1;
    console.log('✓ E2E-03: Owner Mobile O1 → O2 Beranda');

    // O7 Daftar Member & O4 Detail Member
    await page.goto(`${baseUrl}/owner/member`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=ZC-8F3K2Q');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '08-o7-daftar-member.png') });

    await page.goto(`${baseUrl}/owner/member/ZC-8F3K2Q`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#o4-dl-horiz');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '09-o4-detail-member.png') });

    // T-25: Verifikasi ukuran PNG cetak 1082x708 & 708x1082
    const [dlHoriz] = await Promise.all([
      page.waitForEvent('download'),
      page.click('#o4-dl-horiz'),
    ]);
    const horizPath = path.join(SCREENSHOT_DIR, '_tmp_horiz.png');
    await dlHoriz.saveAs(horizPath);
    assert.deepEqual(readPngDimensions(horizPath), { width: 1082, height: 708 });
    fs.unlinkSync(horizPath);

    const [dlVert] = await Promise.all([
      page.waitForEvent('download'),
      page.click('#o4-dl-vert'),
    ]);
    const vertPath = path.join(SCREENSHOT_DIR, '_tmp_vert.png');
    await dlVert.saveAs(vertPath);
    assert.deepEqual(readPngDimensions(vertPath), { width: 708, height: 1082 });
    fs.unlinkSync(vertPath);
    passed += 1;
    console.log('✓ T-25 (E2E-04): Ekspor PNG cetak 300 dpi (1082x708 & 708x1082) terverifikasi');

    // O5 Catat Transaksi (pratinjau T-01: 35000, Cash, 75 -> 60 poin, Rp32.000)
    await page.goto(`${baseUrl}/owner/transaksi/ZC-8F3K2Q`, { waitUntil: 'networkidle' });
    await page.fill('#o5-harga', '35000');
    await page.check('#o5-use-point');
    await page.fill('#o5-poin', '75');
    await page.waitForFunction(
      () => document.querySelector('#prev-total')?.textContent === 'Rp32.000'
    );
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '10-o5-catat-transaksi.png') });
    passed += 1;
    console.log('✓ E2E-05: Pratinjau transaksi O5 menampilkan pembulatan Cash Rp32.000');

    // O10 Pengingat & O11 Pengaturan
    await page.goto(`${baseUrl}/owner/pengingat`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=Salsa');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '11-o10-pengingat.png') });

    await page.goto(`${baseUrl}/owner/pengaturan`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#o11-settings-form');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '12-o11-pengaturan.png') });
    await mobileCtx.close();

    // =========================================================
    // 2. DESKTOP VIEWPORT (1440x900) — Admin Desktop D0-D6
    // =========================================================
    const desktopCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const dPage = await desktopCtx.newPage();

    await dPage.goto(`${baseUrl}/owner/masuk`, { waitUntil: 'networkidle' });
    await dPage.waitForSelector('#d0-pin');
    await dPage.screenshot({ path: path.join(SCREENSHOT_DIR, '13-d0-masuk-admin.png') });

    await dPage.fill('#d0-pin', ownerPin);
    await dPage.click('#d0-submit');
    await dPage.waitForURL('**/owner');
    await dPage.waitForSelector('text=Transaksi per Minggu');
    await dPage.screenshot({ path: path.join(SCREENSHOT_DIR, '14-d1-dashboard.png') });

    await dPage.goto(`${baseUrl}/owner/member`, { waitUntil: 'networkidle' });
    await dPage.waitForSelector('#d2-tbody');
    await dPage.screenshot({ path: path.join(SCREENSHOT_DIR, '15-d2-daftar-member.png') });

    await dPage.goto(`${baseUrl}/owner/member/ZC-8F3K2Q`, { waitUntil: 'networkidle' });
    await dPage.waitForSelector('#d3-open-tx');
    await dPage.screenshot({ path: path.join(SCREENSHOT_DIR, '16-d3-detail-member.png') });

    // D4 Side Sheet
    await dPage.click('#d3-open-tx');
    await dPage.waitForSelector('#d4-harga');
    await dPage.fill('#d4-harga', '35000');
    await dPage.waitForFunction(
      () => document.querySelector('#d4-tot')?.textContent === 'Rp35.000'
    );
    await dPage.screenshot({ path: path.join(SCREENSHOT_DIR, '17-d4-sidesheet-transaksi.png') });

    await dPage.goto(`${baseUrl}/owner/pengingat`, { waitUntil: 'networkidle' });
    await dPage.waitForSelector('text=Salsa');
    await dPage.screenshot({ path: path.join(SCREENSHOT_DIR, '18-d5-pengingat.png') });

    await dPage.goto(`${baseUrl}/owner/pengaturan`, { waitUntil: 'networkidle' });
    await dPage.waitForSelector('#d6-settings-form');
    await dPage.screenshot({ path: path.join(SCREENSHOT_DIR, '19-d6-pengaturan.png') });
    await desktopCtx.close();

    passed += 1;
    console.log('✓ E2E-06: Admin Desktop D0–D6 terverifikasi + 19 screenshot bukti tersimpan');
    console.log(`\nSemua uji E2E UI lulus: ${passed}/6 PASS`);
  } finally {
    await resetRaniPin();
    await browser.close();
    await server.close();
  }
}

runE2E().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
