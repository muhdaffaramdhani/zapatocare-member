import assert from 'node:assert/strict';
import { OWNER_COOKIE_NAME, signCustomerToken, CUSTOMER_COOKIE_NAME } from '../api/_lib/auth.js';
import { requireEnv } from '../api/_lib/env.js';
import { decryptQrPayload } from '../api/_lib/qr.js';
import { getSupabaseAdmin } from '../api/_lib/supabase.js';
import membersIndexHandler from '../api/_handlers/members/index.js';
import memberDetailHandler from '../api/_handlers/members/[kode].js';
import resetPinHandler from '../api/_handlers/members/[kode]/reset-pin.js';
import ownerMasukHandler from '../api/_handlers/owner/masuk.js';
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

  let createdKode: string | null = null;
  let passed = 0;

  try {
    // 1. T-16: Tanpa sesi atau dengan sesi pelanggan harus ditolak 401
    const noAuthRes = await invokeHandler<{ kode: string }>(membersIndexHandler, {
      method: 'GET',
      url: '/api/members',
    });
    assert.equal(noAuthRes.status, 401);

    const custToken = await signCustomerToken({ memberId: 'fake', kode: 'ZC-8F3K2Q' });
    const custAuthRes = await invokeHandler<{ kode: string }>(membersIndexHandler, {
      method: 'GET',
      url: '/api/members',
      cookie: `${CUSTOMER_COOKIE_NAME}=${custToken}`,
    });
    assert.equal(custAuthRes.status, 401);
    passed += 1;
    console.log('✓ T-16 (A-11): Akses /api/members tanpa sesi owner ditolak 401');

    // 2. A-11: Daftar member, pencarian q, dan filter=perlu
    const listRes = await invokeHandler<{ items: Array<{ kode: string; nama: string }>; total: number }>(
      membersIndexHandler,
      {
        method: 'GET',
        url: '/api/members?q=rani',
        cookie: ownerCookie,
      }
    );
    assert.equal(listRes.status, 200);
    assert.ok(listRes.body.items.some((m) => m.kode === 'ZC-8F3K2Q'));

    const reminderRes = await invokeHandler<{ items: Array<{ kode: string; perlu_diingatkan: boolean }> }>(
      membersIndexHandler,
      {
        method: 'GET',
        url: '/api/members?filter=perlu',
        cookie: ownerCookie,
      }
    );
    assert.equal(reminderRes.status, 200);
    assert.ok(reminderRes.body.items.length >= 3);
    assert.ok(reminderRes.body.items.every((m) => m.perlu_diingatkan));
    passed += 1;
    console.log('✓ A-11: GET /api/members (cari & filter=perlu) mengembalikan data akurat');

    // 3. A-12: Buat member baru -> 201 + QR terenkripsi
    const createRes = await invokeHandler<{
      kode: string;
      nama: string;
      link_kartu: string;
      qr: string;
    }>(membersIndexHandler, {
      method: 'POST',
      url: '/api/members',
      cookie: ownerCookie,
      body: { nama: 'Uji Member Sementara' },
    });
    assert.equal(createRes.status, 201);
    assert.match(createRes.body.kode, /^ZC-[A-Z0-9]{6}$/);
    createdKode = createRes.body.kode;
    assert.ok(createRes.body.link_kartu.startsWith('/masuk?t=v1.'));
    const linkToken = decodeURIComponent(createRes.body.link_kartu.split('?t=')[1] ?? '');
    assert.deepEqual(decryptQrPayload(linkToken), { kode: createdKode, qrVersi: 1 });
    assert.deepEqual(decryptQrPayload(createRes.body.qr), { kode: createdKode, qrVersi: 1 });
    passed += 1;
    console.log('✓ A-12: POST /api/members menghasilkan kode acak, link, dan QR terenkripsi');

    // 4. A-13 & A-14: Detail & Ubah member
    const patchRes = await invokeHandler<{ nama: string; status: string }>(memberDetailHandler, {
      method: 'PATCH',
      url: `/api/members/${createdKode}`,
      cookie: ownerCookie,
      body: { nama: 'Uji Member Diedit', status: 'nonaktif' },
    });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.body.nama, 'Uji Member Diedit');
    assert.equal(patchRes.body.status, 'nonaktif');

    const detailRes = await invokeHandler<{ nama: string; status: string; punya_pin: boolean }>(
      memberDetailHandler,
      {
        method: 'GET',
        url: `/api/members/${createdKode}`,
        cookie: ownerCookie,
      }
    );
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.body.nama, 'Uji Member Diedit');
    assert.equal(detailRes.body.status, 'nonaktif');
    passed += 1;
    console.log('✓ A-13 & A-14: GET dan PATCH /api/members/:kode berhasil');

    // 5. T-15 (A-15): Reset PIN member
    const supabase = getSupabaseAdmin();
    await supabase.from('members').update({ pin_hash: 'dummy_hash', pin_gagal: 3 }).eq('kode', createdKode);

    const resetRes = await invokeHandler<{ ok: boolean; kode: string }>(resetPinHandler, {
      method: 'POST',
      url: `/api/members/${createdKode}/reset-pin`,
      cookie: ownerCookie,
    });
    assert.equal(resetRes.status, 200);
    assert.equal(resetRes.body.ok, true);

    const afterReset = await invokeHandler<{ punya_pin: boolean }>(memberDetailHandler, {
      method: 'GET',
      url: `/api/members/${createdKode}`,
      cookie: ownerCookie,
    });
    assert.equal(afterReset.body.punya_pin, false);
    passed += 1;
    console.log('✓ T-15 (A-15): POST /api/members/:kode/reset-pin mengosongkan PIN member');

    console.log(`\nSemua uji API Members lulus: ${passed}/5 PASS`);
  } finally {
    if (createdKode) {
      const supabase = getSupabaseAdmin();
      await supabase.from('members').delete().eq('kode', createdKode);
    }
  }
}

runTests().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
