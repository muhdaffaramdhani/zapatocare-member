import QRCode from 'qrcode';
import { ApiClientError, apiRequest } from '../lib/api.js';
import { type RouteMatch, navigate } from '../lib/router.js';
import { formatBulanTahun, formatPoin, formatRupiah, formatTanggal } from '../shared/format.js';
import {
  bindNavButtons,
  escapeHtml,
  getTimeGreeting,
  renderCustomerTabBar,
  renderPinBoxesHtml,
  wirePinBoxes,
} from '../components/ui.js';

interface KartuResponse {
  kode: string;
  nama: string;
  status: 'aktif' | 'nonaktif';
  poin_aktif: number;
  setara_potongan: number;
  poin_segera_hangus: number;
  order_terakhir: string | null;
  hari_sejak_order: number | null;
  perlu_diingatkan: boolean;
  batas_pengingat_hari: number;
  qr: string;
  riwayat_terbaru: Array<{
    id: string;
    tanggal: string;
    harga_jasa: number;
    potongan_rupiah: number;
    nominal: number;
    metode: 'cash' | 'qris';
    poin_didapat: number;
  }>;
}

interface RiwayatResponse {
  jenis: 'semua' | 'pakai';
  groups: Array<{
    bulan: string;
    items: Array<{
      id: string;
      jenis: 'transaksi' | 'pakai_poin';
      tanggal: string;
      harga_jasa?: number;
      potongan_rupiah: number;
      nominal?: number;
      metode?: 'cash' | 'qris';
      poin_didapat?: number;
      poin_dipakai: number;
      sumber?: 'transaksi' | 'kartu_fisik';
    }>;
  }>;
}

function pageBgStyle(): string {
  return 'background: radial-gradient(circle at 18% 0%, rgba(229, 238, 249, 0.75) 0%, rgba(250, 251, 252, 0) 48%), var(--color-neutral-25);';
}

function extractSixCharCode(raw: string | null): string {
  if (!raw) return '';
  const cleaned = raw.trim().toUpperCase();
  return cleaned.startsWith('ZC-') ? cleaned.slice(3, 9) : cleaned.slice(0, 6);
}

/**
 * C1 Masuk Pelanggan & C2 Buat PIN
 */
export function renderCustomerLogin(app: HTMLElement, route: RouteMatch): void {
  const initialKode = extractSixCharCode(route.query.get('kode'));
  let mode: 'login' | 'create-pin' = 'login';
  let pendingKode = initialKode ? `ZC-${initialKode}` : '';
  let pendingNama = '';

  const render = () => {
    if (mode === 'create-pin') {
      app.innerHTML = `
        <main class="min-h-screen flex flex-col items-center px-5 pt-12 pb-10" style="${pageBgStyle()}">
          <div class="w-full max-w-[390px] space-y-6">
            <div class="text-center space-y-3 pt-4">
              <img src="/assets/logo.png" alt="Zapatocare" class="w-16 h-16 mx-auto rounded-full shadow-sm" />
              <div class="space-y-1">
                <h1 class="text-2xl font-bold tracking-tight">Buat PIN Member</h1>
                <p class="text-sm text-[var(--color-neutral-600)]">
                  Halo <span class="font-semibold text-[var(--color-neutral-900)]">${escapeHtml(pendingNama || pendingKode)}</span>, buat PIN 6 digit untuk mengakses kartumu.
                </p>
              </div>
            </div>

            <form id="c2-form" class="card-surface p-6 space-y-4">
              <div class="flex items-center justify-between px-3 py-2 rounded-[var(--radius-md)] bg-[var(--color-primary-50)] text-xs">
                <span class="text-[var(--color-neutral-600)]">Kode Member</span>
                <span class="font-mono-tabular font-bold text-[var(--color-primary-700)]">${escapeHtml(pendingKode)}</span>
              </div>

              ${renderPinBoxesHtml('c2-pin', 'PIN Baru (6 digit)')}
              ${renderPinBoxesHtml('c2-pin-ulang', 'Ulangi PIN Baru')}

              <p id="c2-error" class="hidden text-xs font-medium text-[var(--color-danger-600)]"></p>

              <button id="c2-submit" type="submit" class="btn-pill btn-primary w-full">
                Simpan PIN & Masuk
              </button>
              <button id="c2-back" type="button" class="btn-pill btn-ghost w-full">
                Ganti Kode Member
              </button>
            </form>
          </div>
        </main>
      `;

      const pinInput = wirePinBoxes(app, 'c2-pin');
      const repeatInput = wirePinBoxes(app, 'c2-pin-ulang');
      const errEl = app.querySelector<HTMLElement>('#c2-error');
      const btn = app.querySelector<HTMLButtonElement>('#c2-submit');

      app.querySelector('#c2-back')?.addEventListener('click', () => {
        mode = 'login';
        render();
      });

      app.querySelector('#c2-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!pinInput || !repeatInput || !errEl || !btn) return;
        const pin = pinInput.value;
        const pinUlang = repeatInput.value;

        if (!/^\d{6}$/.test(pin)) {
          errEl.textContent = 'PIN harus berupa 6 digit angka.';
          errEl.classList.remove('hidden');
          return;
        }
        if (pin !== pinUlang) {
          errEl.textContent = 'Konfirmasi PIN tidak cocok.';
          errEl.classList.remove('hidden');
          return;
        }

        errEl.classList.add('hidden');
        btn.disabled = true;
        btn.textContent = 'Menyimpan...';

        try {
          await apiRequest('/api/pelanggan/buat-pin', {
            method: 'POST',
            body: { kode: pendingKode, pin, pin_ulang: pinUlang },
          });
          navigate('/kartu', true);
        } catch (err) {
          errEl.textContent = err instanceof Error ? err.message : 'Gagal membuat PIN.';
          errEl.classList.remove('hidden');
          btn.disabled = false;
          btn.textContent = 'Simpan PIN & Masuk';
        }
      });
      return;
    }

    app.innerHTML = `
      <main class="min-h-screen flex flex-col items-center px-5 pt-12 pb-10" style="${pageBgStyle()}">
        <div class="w-full max-w-[390px] space-y-6">
          <div class="text-center space-y-4 pt-6">
            <img src="/assets/logo.png" alt="Zapatocare" class="w-[72px] h-[72px] mx-auto rounded-full shadow-sm" />
            <div class="space-y-1.5">
              <h1 class="text-2xl font-bold tracking-tight">Zapatocare Member</h1>
              <p class="text-sm text-[var(--color-neutral-600)]">Lihat poin dan riwayat kartu member kamu.</p>
            </div>
          </div>

          <form id="c1-form" class="card-surface p-6 space-y-4">
            <h2 class="text-base font-semibold">Masuk ke akun member</h2>

            <div class="space-y-1.5">
              <label for="c1-kode" class="block text-xs font-semibold">Kode member</label>
              <div class="flex items-center h-[52px] rounded-[var(--radius-lg)] border border-[var(--color-neutral-200)] bg-[var(--color-neutral-0)] px-4 gap-3 focus-within:border-[var(--color-primary-500)] focus-within:ring-2 focus-within:ring-[var(--color-primary-100)]">
                <span class="text-sm font-semibold text-[var(--color-neutral-600)]">ZC-</span>
                <span class="w-px h-6 bg-[var(--color-neutral-200)]"></span>
                <input
                  id="c1-kode"
                  type="text"
                  maxlength="6"
                  value="${escapeHtml(initialKode)}"
                  placeholder="8F3K2Q"
                  autocomplete="off"
                  class="w-full bg-transparent font-mono-tabular font-bold text-base uppercase tracking-wider outline-none"
                />
              </div>
              <p class="text-xs text-[var(--color-neutral-500)]">Kode ada di link dan kartu dari Zapatocare</p>
            </div>

            ${renderPinBoxesHtml('c1-pin', 'PIN (6 digit)')}

            <p id="c1-error" class="hidden text-xs font-medium text-[var(--color-danger-600)]"></p>

            <button id="c1-submit" type="submit" class="btn-pill btn-primary w-full">
              Masuk
            </button>

            <p class="text-center text-xs text-[var(--color-neutral-500)]">
              Belum punya PIN atau lupa PIN? Hubungi kasir Zapatocare.
            </p>
          </form>

          <p class="text-center text-xs text-[var(--color-neutral-500)]">
            Kumpulkan poin setiap cuci sepatu &amp; tukar potongan harga langsung.
          </p>
        </div>
      </main>
    `;

    const kodeInput = app.querySelector<HTMLInputElement>('#c1-kode');
    const pinInput = wirePinBoxes(app, 'c1-pin');
    const errEl = app.querySelector<HTMLElement>('#c1-error');
    const btn = app.querySelector<HTMLButtonElement>('#c1-submit');

    kodeInput?.addEventListener('input', () => {
      kodeInput.value = kodeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    });

    app.querySelector('#c1-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!kodeInput || !pinInput || !errEl || !btn) return;
      const code6 = kodeInput.value.trim().toUpperCase();
      const pin = pinInput.value;

      if (!/^[A-Z0-9]{6}$/.test(code6)) {
        errEl.textContent = 'Masukkan 6 karakter kode member setelah ZC-.';
        errEl.classList.remove('hidden');
        return;
      }

      errEl.classList.add('hidden');
      btn.disabled = true;
      btn.textContent = 'Memproses...';

      try {
        const res = await apiRequest<{
          perlu_buat_pin: boolean;
          kode: string;
          nama: string;
        }>('/api/pelanggan/masuk', {
          method: 'POST',
          body: { kode: `ZC-${code6}`, pin },
        });

        if (res.perlu_buat_pin) {
          pendingKode = res.kode;
          pendingNama = res.nama;
          mode = 'create-pin';
          render();
          return;
        }
        navigate('/kartu', true);
      } catch (err) {
        errEl.textContent =
          err instanceof ApiClientError ? err.message : 'Kode member atau PIN salah.';
        errEl.classList.remove('hidden');
        btn.disabled = false;
        btn.textContent = 'Masuk';
      }
    });
  };

  render();
}

/**
 * C3 Kartu Member
 */
export async function renderCustomerCard(app: HTMLElement): Promise<void> {
  app.innerHTML = `
    <main class="min-h-screen px-5 pt-10 pb-28 flex justify-center" style="${pageBgStyle()}">
      <div class="w-full max-w-[390px] space-y-5">
        <div class="animate-pulse space-y-4">
          <div class="h-12 bg-[var(--color-neutral-100)] rounded-[var(--radius-lg)] w-1/2"></div>
          <div class="h-56 bg-[var(--color-neutral-100)] rounded-[var(--radius-xl)]"></div>
          <div class="h-32 bg-[var(--color-neutral-100)] rounded-[var(--radius-xl)]"></div>
        </div>
      </div>
      ${renderCustomerTabBar('kartu')}
    </main>
  `;
  bindNavButtons(app);

  try {
    const data = await apiRequest<KartuResponse>('/api/pelanggan/kartu');
    const qrDataUrl = await QRCode.toDataURL(data.qr, {
      width: 240,
      margin: 1,
      color: { dark: '#18181B', light: '#FFFFFF' },
    });

    const banners: string[] = [];
    if (data.perlu_diingatkan && data.hari_sejak_order !== null) {
      banners.push(`
        <div class="rounded-[var(--radius-lg)] bg-[var(--color-primary-50)] border border-[var(--color-primary-200)] p-3.5 text-xs text-[var(--color-primary-800)]">
          <span class="font-semibold">Yuk rawat sepatumu lagi!</span> Sudah ${data.hari_sejak_order} hari sejak order terakhirmu.
        </div>
      `);
    }
    if (data.poin_segera_hangus > 0) {
      banners.push(`
        <div class="rounded-[var(--radius-lg)] bg-[var(--color-amber-100)] border border-[var(--color-amber-500)]/30 p-3.5 text-xs text-[var(--color-amber-700)]">
          <span class="font-semibold">${formatPoin(data.poin_segera_hangus)}</span> akan segera hangus dalam 30 hari ke depan.
        </div>
      `);
    }

    app.innerHTML = `
      <main class="min-h-screen px-5 pt-10 pb-28 flex justify-center" style="${pageBgStyle()}">
        <div class="w-full max-w-[390px] space-y-5">
          <header class="flex items-center justify-between pt-2">
            <div>
              <p class="text-xs font-medium text-[var(--color-neutral-600)]">${getTimeGreeting()}</p>
              <h1 class="text-2xl font-bold tracking-tight">${escapeHtml(data.nama)}</h1>
            </div>
            <button type="button" data-nav="/akun" aria-label="Buka akun" class="w-11 h-11 rounded-full border border-[var(--color-neutral-200)] bg-[var(--color-neutral-0)] flex items-center justify-center shadow-xs cursor-pointer">
              <span class="font-semibold text-sm text-[var(--color-primary-600)]">${escapeHtml(data.nama.charAt(0).toUpperCase())}</span>
            </button>
          </header>

          ${banners.join('')}

          <section class="member-card-hero p-5 space-y-4">
            <div class="relative z-10 flex items-center justify-between">
              <div class="flex items-center gap-2.5">
                <img src="/assets/logo.png" alt="Zapatocare" class="w-8 h-8 rounded-full bg-white p-0.5" />
                <div>
                  <div class="text-xs font-semibold text-white/80">ZAPATOCARE MEMBER</div>
                  <div class="font-mono-tabular text-sm font-bold tracking-wider">${escapeHtml(data.kode)}</div>
                </div>
              </div>
              <span class="badge-pill bg-white/20 text-white backdrop-blur-xs">
                ${data.status === 'aktif' ? 'Aktif' : 'Nonaktif'}
              </span>
            </div>

            <div class="relative z-10 flex items-end justify-between gap-3 pt-1">
              <div>
                <div class="text-xs text-white/80">Poin aktif</div>
                <div class="text-3xl font-bold font-mono-tabular tracking-tight">${formatPoin(data.poin_aktif)}</div>
                <div class="text-xs text-white/90 mt-1">Setara potongan ${formatRupiah(data.setara_potongan)}</div>
              </div>
              <button id="c3-qr-zoom" type="button" class="bg-white p-1.5 rounded-[var(--radius-md)] shadow-sm shrink-0 cursor-pointer" title="Perbesar QR">
                <img src="${qrDataUrl}" alt="QR Member" class="w-20 h-20 block" />
              </button>
            </div>
          </section>

          <section class="card-surface p-5 space-y-3">
            <div class="flex items-center justify-between">
              <h2 class="text-sm font-semibold">Aktivitas Terbaru</h2>
              <button type="button" data-nav="/riwayat" class="text-xs font-semibold text-[var(--color-primary-600)] min-h-[36px] px-2 cursor-pointer">
                Lihat semua
              </button>
            </div>

            ${
              data.riwayat_terbaru.length === 0
                ? `<p class="text-sm text-[var(--color-neutral-500)] py-2">Belum ada transaksi tercatat.</p>`
                : `<ul class="divide-y divide-[var(--color-neutral-100)]">
                    ${data.riwayat_terbaru
                      .map(
                        (tx) => `
                          <li class="py-3 flex items-center justify-between gap-3">
                            <div>
                              <div class="text-sm font-semibold">${formatRupiah(tx.nominal)}</div>
                              <div class="text-xs text-[var(--color-neutral-500)]">${formatTanggal(tx.tanggal)} · ${tx.metode.toUpperCase()}</div>
                            </div>
                            <div class="text-right">
                              <span class="badge-pill bg-[var(--color-success-100)] text-[var(--color-success-700)]">+${tx.poin_didapat} poin</span>
                            </div>
                          </li>
                        `
                      )
                      .join('')}
                  </ul>`
            }
          </section>
        </div>

        <div id="c3-qr-modal" class="hidden fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-5">
          <div class="card-surface p-6 max-w-xs w-full text-center space-y-4">
            <h3 class="text-base font-semibold">Tunjukkan ke Kasir</h3>
            <img src="${qrDataUrl}" alt="QR Member Besar" class="w-52 h-52 mx-auto rounded-[var(--radius-md)] border border-[var(--color-neutral-100)]" />
            <p class="font-mono-tabular font-bold text-sm">${escapeHtml(data.kode)}</p>
            <button id="c3-qr-close" type="button" class="btn-pill btn-primary w-full">Tutup</button>
          </div>
        </div>

        ${renderCustomerTabBar('kartu')}
      </main>
    `;

    bindNavButtons(app);
    const modal = app.querySelector('#c3-qr-modal');
    app.querySelector('#c3-qr-zoom')?.addEventListener('click', () => modal?.classList.remove('hidden'));
    app.querySelector('#c3-qr-close')?.addEventListener('click', () => modal?.classList.add('hidden'));
    modal?.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.add('hidden');
    });
  } catch (err) {
    if (err instanceof ApiClientError && err.status === 401) {
      navigate('/masuk', true);
      return;
    }
    app.innerHTML = `
      <main class="min-h-screen px-5 pt-12 pb-28 flex justify-center">
        <div class="card-surface p-6 max-w-[390px] w-full text-center space-y-3 self-start">
          <p class="text-sm text-[var(--color-danger-600)]">${escapeHtml(err instanceof Error ? err.message : 'Gagal memuat kartu.')}</p>
          <button id="c3-retry" type="button" class="btn-pill btn-primary">Coba Lagi</button>
        </div>
        ${renderCustomerTabBar('kartu')}
      </main>
    `;
    bindNavButtons(app);
    app.querySelector('#c3-retry')?.addEventListener('click', () => void renderCustomerCard(app));
  }
}

/**
 * C4 Riwayat
 */
export async function renderCustomerHistory(app: HTMLElement): Promise<void> {
  let activeFilter: 'semua' | 'pakai' = 'semua';

  const loadAndRender = async () => {
    app.innerHTML = `
      <main class="min-h-screen px-5 pt-10 pb-28 flex justify-center" style="${pageBgStyle()}">
        <div class="w-full max-w-[390px] space-y-5">
          <header class="pt-2 space-y-3">
            <h1 class="text-2xl font-bold tracking-tight">Riwayat</h1>
            <div class="segmented-control w-full">
              <button type="button" data-filter="semua" class="segmented-item flex-1 ${activeFilter === 'semua' ? 'is-active' : ''}">Semua</button>
              <button type="button" data-filter="pakai" class="segmented-item flex-1 ${activeFilter === 'pakai' ? 'is-active' : ''}">Pakai poin</button>
            </div>
          </header>
          <div id="c4-content" class="space-y-4">
            <div class="card-surface p-5 text-sm text-[var(--color-neutral-500)]">Memuat riwayat...</div>
          </div>
        </div>
        ${renderCustomerTabBar('riwayat')}
      </main>
    `;
    bindNavButtons(app);

    app.querySelectorAll<HTMLElement>('[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.getAttribute('data-filter');
        if (next === 'semua' || next === 'pakai') {
          activeFilter = next;
          void loadAndRender();
        }
      });
    });

    try {
      const res = await apiRequest<RiwayatResponse>(`/api/pelanggan/riwayat?jenis=${activeFilter}`);
      const container = app.querySelector('#c4-content');
      if (!container) return;

      if (res.groups.length === 0) {
        container.innerHTML = `
          <div class="card-surface p-6 text-center space-y-2">
            <p class="text-sm font-semibold">Belum ada riwayat</p>
            <p class="text-xs text-[var(--color-neutral-500)]">
              ${activeFilter === 'pakai' ? 'Kamu belum pernah menukar poin.' : 'Transaksi cuci sepatumu akan muncul di sini.'}
            </p>
          </div>
        `;
        return;
      }

      container.innerHTML = res.groups
        .map(
          (group) => `
            <section class="space-y-2">
              <h2 class="text-xs font-semibold uppercase tracking-wider text-[var(--color-neutral-500)] px-1">${escapeHtml(group.bulan || formatBulanTahun(group.items[0]?.tanggal ?? new Date()))}</h2>
              <div class="card-surface divide-y divide-[var(--color-neutral-100)]">
                ${group.items
                  .map((item) => {
                    const isCardRedeem = item.sumber === 'kartu_fisik';
                    return `
                      <div class="p-4 flex items-center justify-between gap-3">
                        <div class="space-y-0.5">
                          <div class="text-sm font-semibold">
                            ${isCardRedeem ? 'Tukar Kartu Fisik' : formatRupiah(item.nominal ?? 0)}
                          </div>
                          <div class="text-xs text-[var(--color-neutral-500)]">
                            ${formatTanggal(item.tanggal)}${item.metode ? ` · ${item.metode.toUpperCase()}` : ''}
                            ${item.potongan_rupiah > 0 ? ` · Potongan ${formatRupiah(item.potongan_rupiah)}` : ''}
                          </div>
                        </div>
                        <div class="text-right space-y-1 shrink-0">
                          ${
                            item.poin_didapat
                              ? `<div class="badge-pill bg-[var(--color-success-100)] text-[var(--color-success-700)]">+${item.poin_didapat} poin</div>`
                              : ''
                          }
                          ${
                            item.poin_dipakai > 0
                              ? `<div class="badge-pill bg-[var(--color-amber-100)] text-[var(--color-amber-700)]">${formatPoin(-item.poin_dipakai)}</div>`
                              : ''
                          }
                        </div>
                      </div>
                    `;
                  })
                  .join('')}
              </div>
            </section>
          `
        )
        .join('');
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        navigate('/masuk', true);
      }
    }
  };

  await loadAndRender();
}

/**
 * C5 Akun
 */
export async function renderCustomerAccount(app: HTMLElement): Promise<void> {
  let pwaPlatform: 'ios' | 'android' = 'android';

  const render = (member?: { nama: string; kode: string }) => {
    app.innerHTML = `
      <main class="min-h-screen px-5 pt-10 pb-28 flex justify-center" style="${pageBgStyle()}">
        <div class="w-full max-w-[390px] space-y-5">
          <header class="pt-2">
            <h1 class="text-2xl font-bold tracking-tight">Akun</h1>
          </header>

          <section class="card-surface p-5 flex items-center justify-between">
            <div>
              <div class="text-base font-semibold">${escapeHtml(member?.nama ?? 'Member Zapatocare')}</div>
              <div class="text-xs font-mono-tabular text-[var(--color-neutral-500)]">${escapeHtml(member?.kode ?? '')}</div>
            </div>
            <span class="badge-pill bg-[var(--color-success-100)] text-[var(--color-success-700)]">Aktif</span>
          </section>

          <form id="c5-pin-form" class="card-surface p-5 space-y-4">
            <h2 class="text-sm font-semibold">Ubah PIN</h2>
            ${renderPinBoxesHtml('c5-pin-lama', 'PIN Lama (6 digit)')}
            ${renderPinBoxesHtml('c5-pin-baru', 'PIN Baru (6 digit)')}
            <p id="c5-pin-msg" class="hidden text-xs font-medium"></p>
            <button id="c5-pin-submit" type="submit" class="btn-pill btn-secondary w-full">Simpan PIN Baru</button>
          </form>

          <section class="card-surface p-5 space-y-3">
            <h2 class="text-sm font-semibold">Pasang di Layar Utama</h2>
            <div class="segmented-control w-full">
              <button type="button" data-pwa="android" class="segmented-item flex-1 ${pwaPlatform === 'android' ? 'is-active' : ''}">Android</button>
              <button type="button" data-pwa="ios" class="segmented-item flex-1 ${pwaPlatform === 'ios' ? 'is-active' : ''}">iPhone (Safari)</button>
            </div>
            <p class="text-xs text-[var(--color-neutral-600)] leading-relaxed">
              ${
                pwaPlatform === 'android'
                  ? 'Buka menu titik tiga di Chrome, lalu pilih <strong>Tambahkan ke layar utama</strong> (Add to Home screen).'
                  : 'Tekan tombol <strong>Bagikan (Share)</strong> di Safari, lalu gulir dan pilih <strong>Tambahkan ke Layar Utama</strong>.'
              }
            </p>
          </section>

          <button id="c5-logout-open" type="button" class="btn-pill btn-danger w-full">Keluar dari Akun</button>
        </div>

        <div id="c5-logout-modal" class="hidden fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-5">
          <div class="card-surface p-6 max-w-xs w-full space-y-4">
            <h3 class="text-base font-semibold">Keluar dari akun?</h3>
            <p class="text-xs text-[var(--color-neutral-600)]">Kamu perlu memasukkan kode member dan PIN lagi untuk membuka kartu.</p>
            <div class="flex gap-2">
              <button id="c5-logout-cancel" type="button" class="btn-pill btn-ghost flex-1">Batal</button>
              <button id="c5-logout-confirm" type="button" class="btn-pill btn-danger flex-1">Keluar</button>
            </div>
          </div>
        </div>

        ${renderCustomerTabBar('akun')}
      </main>
    `;

    bindNavButtons(app);
    const oldInput = wirePinBoxes(app, 'c5-pin-lama');
    const newInput = wirePinBoxes(app, 'c5-pin-baru');
    const msgEl = app.querySelector<HTMLElement>('#c5-pin-msg');
    const pinBtn = app.querySelector<HTMLButtonElement>('#c5-pin-submit');

    app.querySelectorAll<HTMLElement>('[data-pwa]').forEach((el) => {
      el.addEventListener('click', () => {
        const next = el.getAttribute('data-pwa');
        if (next === 'ios' || next === 'android') {
          pwaPlatform = next;
          render(member);
        }
      });
    });

    app.querySelector('#c5-pin-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!oldInput || !newInput || !msgEl || !pinBtn) return;

      if (!/^\d{6}$/.test(oldInput.value) || !/^\d{6}$/.test(newInput.value)) {
        msgEl.textContent = 'PIN lama dan PIN baru harus 6 digit angka.';
        msgEl.className = 'text-xs font-medium text-[var(--color-danger-600)]';
        return;
      }

      pinBtn.disabled = true;
      pinBtn.textContent = 'Menyimpan...';
      try {
        await apiRequest('/api/pelanggan/ubah-pin', {
          method: 'POST',
          body: { pin_lama: oldInput.value, pin_baru: newInput.value },
        });
        oldInput.value = '';
        newInput.value = '';
        wirePinBoxes(app, 'c5-pin-lama');
        wirePinBoxes(app, 'c5-pin-baru');
        msgEl.textContent = 'PIN berhasil diperbarui.';
        msgEl.className = 'text-xs font-medium text-[var(--color-success-700)]';
      } catch (err) {
        msgEl.textContent = err instanceof Error ? err.message : 'Gagal memperbarui PIN.';
        msgEl.className = 'text-xs font-medium text-[var(--color-danger-600)]';
      } finally {
        pinBtn.disabled = false;
        pinBtn.textContent = 'Simpan PIN Baru';
      }
    });

    const modal = app.querySelector('#c5-logout-modal');
    app.querySelector('#c5-logout-open')?.addEventListener('click', () => modal?.classList.remove('hidden'));
    app.querySelector('#c5-logout-cancel')?.addEventListener('click', () => modal?.classList.add('hidden'));
    app.querySelector('#c5-logout-confirm')?.addEventListener('click', async () => {
      await apiRequest('/api/pelanggan/keluar', { method: 'POST' });
      navigate('/masuk', true);
    });
  };

  try {
    const kartu = await apiRequest<KartuResponse>('/api/pelanggan/kartu');
    render({ nama: kartu.nama, kode: kartu.kode });
  } catch (err) {
    if (err instanceof ApiClientError && err.status === 401) {
      navigate('/masuk', true);
      return;
    }
    render();
  }
}
