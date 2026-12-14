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
  syncSegmentedThumb,
  wirePinBoxes,
} from '../components/ui.js';
import { renderFlippableMemberCard, wireFlippableMemberCard } from '../components/flip-card.js';

interface KartuResponse {
  kode: string;
  nama: string;
  status: 'aktif' | 'nonaktif';
  dibuat_pada?: string;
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
  grafik_poin?: Array<{
    tanggal: string;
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

function openDraggableBottomSheet(
  app: HTMLElement,
  renderContent: (body: HTMLElement, close: () => void) => void
): { close: () => void } {
  const backdrop = document.createElement('div');
  backdrop.className =
    'fixed inset-0 z-50 bg-black/45 backdrop-blur-xs opacity-0 transition-opacity duration-300 flex items-end justify-center';
  backdrop.innerHTML = `
    <div data-bs-panel class="w-full max-w-[430px] bg-white rounded-t-[28px] shadow-2xl px-6 pt-2 pb-7 translate-y-full transition-transform duration-300 ease-out max-h-[90vh] overflow-y-auto">
      <div data-bs-handle class="w-full py-2.5 flex justify-center cursor-grab active:cursor-grabbing touch-none select-none">
        <span class="w-10 h-1 rounded-full bg-[var(--color-neutral-200)]"></span>
      </div>
      <div data-bs-body></div>
    </div>
  `;
  app.appendChild(backdrop);

  const panel = backdrop.querySelector<HTMLElement>('[data-bs-panel]')!;
  const handle = backdrop.querySelector<HTMLElement>('[data-bs-handle]')!;
  const body = backdrop.querySelector<HTMLElement>('[data-bs-body]')!;

  requestAnimationFrame(() => {
    backdrop.classList.remove('opacity-0');
    panel.classList.remove('translate-y-full');
  });

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    backdrop.classList.add('opacity-0');
    panel.style.transform = '';
    panel.classList.add('translate-y-full');
    setTimeout(() => backdrop.remove(), 300);
  };

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });

  let startY = 0;
  let currentDelta = 0;
  let dragging = false;

  handle.addEventListener('pointerdown', (e) => {
    dragging = true;
    startY = e.clientY;
    currentDelta = 0;
    panel.style.transition = 'none';
    handle.setPointerCapture(e.pointerId);
  });

  handle.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    currentDelta = Math.max(0, e.clientY - startY);
    panel.style.transform = `translateY(${currentDelta}px)`;
  });

  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    panel.style.transition = '';
    if (currentDelta > 90) {
      close();
    } else {
      panel.style.transform = '';
    }
  };
  handle.addEventListener('pointerup', endDrag);
  handle.addEventListener('pointercancel', endDrag);

  renderContent(body, close);
  return { close };
}

/**
 * C1 Masuk Pelanggan & C2 Buat PIN
 */
const LAST_KODE_KEY = 'zapatocare_last_kode';

export function renderCustomerLogin(app: HTMLElement, route: RouteMatch): void {
  let linkToken = route.query.get('t')?.trim() ?? '';
  const queryKode = extractSixCharCode(route.query.get('kode'));
  const savedKode = extractSixCharCode(localStorage.getItem(LAST_KODE_KEY));
  const initialKode = queryKode || savedKode;
  if (queryKode) {
    localStorage.setItem(LAST_KODE_KEY, queryKode);
  }
  let mode: 'login' | 'create-pin' = 'login';
  let pendingKode = initialKode ? `ZC-${initialKode}` : '';
  let pendingNama = '';
  let loginNotice = '';

  const render = () => {
    if (mode === 'create-pin') {
      app.innerHTML = `
        <main class="min-h-screen flex flex-col items-center px-5 pt-12 pb-10" style="${pageBgStyle()}">
          <div class="w-full max-w-[390px] space-y-6">
            <div class="text-center space-y-3 pt-4">
              <img src="/assets/logo.png" alt="ZapatoCare" class="w-16 h-16 mx-auto rounded-full shadow-sm" />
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
                Simpan PIN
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
          await apiRequest('/api/pelanggan/keluar', { method: 'POST' }).catch(() => undefined);
          linkToken = '';
          const created6 = extractSixCharCode(pendingKode);
          if (created6) localStorage.setItem(LAST_KODE_KEY, created6);
          mode = 'login';
          loginNotice = 'PIN berhasil dibuat. Silakan masuk dengan PIN baru kamu.';
          render();
        } catch (err) {
          errEl.textContent = err instanceof Error ? err.message : 'Gagal membuat PIN.';
          errEl.classList.remove('hidden');
          btn.disabled = false;
          btn.textContent = 'Simpan PIN';
        }
      });
      return;
    }

    app.innerHTML = `
      <main class="min-h-screen flex flex-col items-center justify-center px-5 py-8" style="${pageBgStyle()}">
        <div class="w-full max-w-[390px] space-y-5">
          <section
            class="rounded-[28px] p-6 text-white relative overflow-hidden shadow-[0_18px_40px_-10px_rgba(0,56,111,0.35)]"
            style="background: linear-gradient(145deg, var(--color-primary-800) 0%, var(--color-primary-500) 100%);"
          >
            <div class="absolute inset-0 opacity-20 bg-cover bg-center pointer-events-none" style="background-image: url('/assets/card-bg.png');"></div>
            <div class="relative z-10 flex items-center gap-3.5">
              <img src="/assets/logo.png" alt="ZapatoCare" class="w-14 h-14 rounded-full bg-white p-1 shadow-md shrink-0" />
              <div>
                <span class="inline-block px-2 py-0.5 rounded-full bg-white/15 text-[10px] font-semibold tracking-wider uppercase mb-1">Member Digital</span>
                <h1 class="text-xl font-bold tracking-tight">ZapatoCare Member</h1>
                <p class="text-xs text-white/80">Lihat poin, QR kartu, &amp; riwayat perawatan sepatumu.</p>
              </div>
            </div>
          </section>

          <form id="c1-form" class="card-surface p-6 space-y-4 shadow-[0_14px_32px_-8px_rgba(24,24,27,0.08)]">
            <div class="space-y-0.5">
              <h2 class="text-base font-bold">Selamat Datang</h2>
              <p class="text-xs text-[var(--color-neutral-500)]">Masukkan kode member dan PIN 6 digit kamu.</p>
            </div>

            ${
              loginNotice
                ? `<div class="rounded-[var(--radius-md)] bg-[var(--color-success-50)] border border-[var(--color-success-200)] text-[var(--color-success-700)] px-3.5 py-2.5 text-xs font-medium">${escapeHtml(loginNotice)}</div>`
                : ''
            }

            ${
              linkToken
                ? `<div class="rounded-[var(--radius-lg)] border border-[var(--color-primary-200)] bg-[var(--color-primary-50)] px-4 py-3 flex items-center justify-between gap-3">
                    <div class="flex items-center gap-2.5 text-xs font-semibold text-[var(--color-primary-800)]">
                      <svg viewBox="0 0 24 24" class="w-4 h-4 text-[var(--color-primary-600)] shrink-0" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                      <span>Link member terverifikasi</span>
                    </div>
                    <button id="c1-clear-token" type="button" class="text-[11px] font-semibold text-[var(--color-primary-600)] hover:underline cursor-pointer">Ganti kode</button>
                  </div>`
                : `<div class="space-y-1.5">
                    <label for="c1-kode" class="block text-xs font-semibold">Kode member</label>
                    <div class="flex items-center h-[52px] rounded-[var(--radius-lg)] border border-[var(--color-neutral-200)] bg-[var(--color-neutral-25)] px-4 gap-3 focus-within:bg-white focus-within:border-[var(--color-primary-500)] focus-within:ring-2 focus-within:ring-[var(--color-primary-100)] transition-all">
                      <span class="text-sm font-semibold text-[var(--color-neutral-600)]">ZC-</span>
                      <span class="w-px h-6 bg-[var(--color-neutral-200)]"></span>
                      <input
                        id="c1-kode"
                        type="text"
                        maxlength="6"
                        value="${escapeHtml(extractSixCharCode(pendingKode) || initialKode)}"
                        placeholder="8F3K2Q"
                        autocomplete="off"
                        class="w-full bg-transparent font-mono-tabular font-bold text-base uppercase tracking-wider outline-none"
                      />
                    </div>
                    <p class="text-xs text-[var(--color-neutral-500)]">Kode ada di link dan kartu dari ZapatoCare</p>
                  </div>`
            }

            ${renderPinBoxesHtml('c1-pin', 'PIN (6 digit)')}

            <p id="c1-error" class="hidden text-xs font-medium text-[var(--color-danger-600)]"></p>

            <button
              id="c1-submit"
              type="submit"
              class="btn-pill w-full text-white bg-gradient-to-b from-[var(--color-primary-500)] to-[var(--color-primary-600)] shadow-[0_8px_20px_-4px_rgba(0,102,204,0.45)]"
            >
              Masuk
            </button>

            <div class="text-center">
              <button id="c1-forgot-pin" type="button" class="text-xs font-semibold text-[var(--color-primary-600)] hover:underline cursor-pointer">
                Lupa PIN?
              </button>
            </div>
          </form>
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

    app.querySelector('#c1-forgot-pin')?.addEventListener('click', () => {
      openDraggableBottomSheet(app, (body, close) => {
        body.className = 'space-y-4 pt-1';
        body.innerHTML = `
          <div>
            <h3 class="text-base font-bold text-[var(--color-neutral-900)]">Lupa PIN?</h3>
            <p class="text-xs text-[var(--color-neutral-600)] mt-1 leading-relaxed">
              Hubungi admin ZapatoCare untuk mereset PIN kamu. Setelah direset, kamu dapat membuat PIN baru saat masuk kembali.
            </p>
          </div>
          <button id="c1-fp-ok" type="button" class="btn-pill btn-primary w-full font-semibold">Mengerti</button>
        `;
        body.querySelector('#c1-fp-ok')?.addEventListener('click', close);
      });
    });

    app.querySelector('#c1-clear-token')?.addEventListener('click', () => {
      linkToken = '';
      render();
    });

    app.querySelector('#c1-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!pinInput || !errEl || !btn) return;
      const code6 = kodeInput ? kodeInput.value.trim().toUpperCase() : '';
      const pin = pinInput.value;

      if (!linkToken && !/^[A-Z0-9]{6}$/.test(code6)) {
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
          body: linkToken ? { token: linkToken, pin } : { kode: `ZC-${code6}`, pin },
        });

        const resolved6 = extractSixCharCode(res.kode) || code6;
        if (resolved6) localStorage.setItem(LAST_KODE_KEY, resolved6);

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

  if (linkToken || initialKode.length === 6) {
    void apiRequest<{ perlu_buat_pin?: boolean; kode?: string; nama?: string }>(
      '/api/pelanggan/masuk',
      {
        method: 'POST',
        body: linkToken ? { token: linkToken } : { kode: `ZC-${initialKode}` },
      }
    )
      .then((res) => {
        if (res.kode) {
          const code6 = extractSixCharCode(res.kode);
          if (code6) localStorage.setItem(LAST_KODE_KEY, code6);
        }
        if (res.perlu_buat_pin) {
          pendingKode = res.kode ?? `ZC-${initialKode}`;
          pendingNama = res.nama ?? '';
          mode = 'create-pin';
          render();
        }
      })
      .catch(() => {
        // Member already has a PIN or invalid code: stay on login screen
      });
  }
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

  const KARTU_CACHE_KEY = 'zapatocare_kartu_cache';

  const renderCardView = async (data: KartuResponse) => {
    sessionStorage.setItem(
      'zapatocare_profile_cache',
      JSON.stringify({ nama: data.nama, kode: data.kode, status: data.status })
    );
    const qrDataUrl = await QRCode.toDataURL(data.qr, {
      width: 240,
      margin: 1,
      color: { dark: '#18181B', light: '#FFFFFF' },
    });

    const banners: string[] = [];
    if (data.perlu_diingatkan && data.hari_sejak_order !== null) {
      banners.push(`
        <div class="rounded-[var(--radius-lg)] bg-amber-50/90 border border-amber-200 p-3.5 flex items-center gap-3">
          <div class="w-9 h-9 rounded-full bg-amber-400/90 text-white flex items-center justify-center shrink-0">
            <svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>
          </div>
          <div class="min-w-0 flex-1 text-xs">
            <div class="font-bold text-[var(--color-neutral-900)]">Sepatumu sudah ${data.hari_sejak_order} hari belum dirawat</div>
            <div class="text-[var(--color-neutral-600)] mt-0.5">Yuk kembali ke ZapatoCare, poin kamu masih aktif.</div>
          </div>
          <svg viewBox="0 0 24 24" class="w-4 h-4 text-[var(--color-neutral-400)] shrink-0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m9 18 6-6-6-6"/></svg>
        </div>
      `);
    }
    if (data.poin_segera_hangus > 0) {
      banners.push(`
        <button type="button" data-nav="/riwayat" class="w-full text-left rounded-[var(--radius-lg)] bg-orange-50/70 border border-orange-300 p-3.5 flex items-center gap-3 cursor-pointer">
          <div class="w-9 h-9 rounded-full bg-orange-500 text-white flex items-center justify-center shrink-0">
            <svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>
          </div>
          <div class="min-w-0 flex-1 text-xs">
            <div class="font-bold text-[var(--color-neutral-900)]">${formatPoin(data.poin_segera_hangus)} akan hangus</div>
            <div class="text-[var(--color-neutral-600)] mt-0.5">Pakai dalam 30 hari ke depan sebelum hangus.</div>
          </div>
          <svg viewBox="0 0 24 24" class="w-4 h-4 text-[var(--color-neutral-400)] shrink-0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m9 18 6-6-6-6"/></svg>
        </button>
      `);
    }

    const isAktif = data.status === 'aktif';
    const chartPoints = data.grafik_poin ?? data.riwayat_terbaru.map((t) => ({ tanggal: t.tanggal, poin_didapat: t.poin_didapat }));

    app.innerHTML = `
      <main class="min-h-screen px-5 pt-10 pb-28 flex justify-center" style="${pageBgStyle()}">
        <div class="w-full max-w-[390px] space-y-5">
          <header class="flex items-center justify-between pt-2">
            <div>
              <p class="text-xs font-medium text-[var(--color-neutral-600)]">${getTimeGreeting()}</p>
              <h1 class="text-2xl font-bold tracking-tight">${escapeHtml(data.nama)}</h1>
            </div>
            <button type="button" data-nav="/akun" aria-label="Buka akun" class="w-11 h-11 rounded-full border border-[var(--color-neutral-200)] bg-[var(--color-neutral-0)] flex items-center justify-center shadow-xs cursor-pointer text-[var(--color-neutral-700)]">
              <svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M20 21a8 8 0 0 0-16 0"/></svg>
            </button>
          </header>

          ${banners.join('')}

          <section class="space-y-2.5">
            ${renderFlippableMemberCard({
              idPrefix: 'c3',
              nama: data.nama,
              kode: data.kode,
              poinAktif: data.poin_aktif,
              qrDataUrl,
              dibuatPada: data.dibuat_pada ?? new Date().toISOString(),
              transactions: chartPoints,
            })}
            <div class="flex items-center justify-between gap-2 px-1">
              <span id="c3-flip-hint" class="text-[11px] text-[var(--color-neutral-500)]">Ketuk kartu untuk grafik poin</span>
              <button id="c3-qr-zoom" type="button" class="btn-pill btn-ghost !min-h-[34px] !px-3 text-xs font-semibold inline-flex items-center gap-1.5">
                <svg viewBox="0 0 24 24" class="w-3.5 h-3.5 text-[var(--color-neutral-600)]" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM17 17h4v4h-4zM14 21h2"/></svg>
                Perbesar QR
              </button>
            </div>
          </section>

          <section class="card-surface p-5 space-y-3">
            <div class="flex items-center justify-between">
              <h2 class="text-sm font-bold text-[var(--color-neutral-900)]">Ringkasan poin</h2>
              ${
                isAktif
                  ? `<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--color-success-50)] text-[var(--color-success-700)]"><span class="w-1.5 h-1.5 rounded-full bg-[var(--color-success-600)]"></span>Aktif</span>`
                  : `<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--color-neutral-100)] text-[var(--color-neutral-600)]"><span class="w-1.5 h-1.5 rounded-full bg-[var(--color-neutral-400)]"></span>Nonaktif</span>`
              }
            </div>
            <dl class="space-y-2.5 text-xs">
              <div class="flex items-center justify-between gap-3">
                <dt class="text-[var(--color-neutral-500)]">Poin aktif</dt>
                <dd class="font-mono-tabular font-semibold text-[var(--color-neutral-900)]">${formatPoin(data.poin_aktif)}</dd>
              </div>
              <div class="flex items-center justify-between gap-3">
                <dt class="text-[var(--color-neutral-500)]">Setara potongan</dt>
                <dd class="font-mono-tabular font-semibold text-[var(--color-neutral-900)]">${formatRupiah(data.setara_potongan)}</dd>
              </div>
              <div class="flex items-center justify-between gap-3">
                <dt class="text-[var(--color-neutral-500)]">Order terakhir</dt>
                <dd class="font-semibold text-[var(--color-neutral-900)]">${data.order_terakhir ? formatTanggal(data.order_terakhir) : '—'}</dd>
              </div>
              ${
                data.dibuat_pada
                  ? `<div class="flex items-center justify-between gap-3">
                      <dt class="text-[var(--color-neutral-500)]">Member sejak</dt>
                      <dd class="font-semibold text-[var(--color-neutral-900)]">${formatTanggal(data.dibuat_pada)}</dd>
                    </div>`
                  : ''
              }
            </dl>
          </section>

          <section class="card-surface p-5 space-y-3">
            <div class="flex items-center justify-between">
              <h2 class="text-sm font-bold text-[var(--color-neutral-900)]">Riwayat terbaru</h2>
              <button type="button" data-nav="/riwayat" class="text-xs font-semibold text-[var(--color-primary-600)] min-h-[36px] px-2 cursor-pointer">
                Lihat semua
              </button>
            </div>

            ${
              data.riwayat_terbaru.length === 0
                ? `<p class="text-sm text-[var(--color-neutral-500)] py-2">Belum ada transaksi tercatat.</p>`
                : `<ul class="divide-y divide-[var(--color-neutral-100)]">
                    ${data.riwayat_terbaru
                      .map((tx) => {
                        const pakaiPoinItem =
                          tx.potongan_rupiah > 0
                            ? `<li class="py-3 flex items-center justify-between gap-3">
                                <div class="flex items-center gap-3">
                                  <span class="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                                    <svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"/></svg>
                                  </span>
                                  <div>
                                    <div class="text-xs font-semibold text-[var(--color-neutral-900)]">Pakai poin</div>
                                    <div class="text-[11px] text-[var(--color-neutral-500)]">${formatTanggal(tx.tanggal)}</div>
                                  </div>
                                </div>
                                <div class="text-right">
                                  <div class="text-xs font-semibold font-mono-tabular text-[var(--color-neutral-900)]">−${formatRupiah(tx.potongan_rupiah)}</div>
                                  <div class="text-[11px] font-semibold text-[var(--color-danger-600)]">−${Math.round(tx.potongan_rupiah / 50)} poin</div>
                                </div>
                              </li>`
                            : '';
                        return `
                          <li class="py-3 flex items-center justify-between gap-3">
                            <div class="flex items-center gap-3">
                              <span class="w-8 h-8 rounded-lg bg-[var(--color-primary-50)] text-[var(--color-primary-600)] flex items-center justify-center shrink-0">
                                <svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/></svg>
                              </span>
                              <div>
                                <div class="text-xs font-semibold text-[var(--color-neutral-900)]">Transaksi</div>
                                <div class="text-[11px] text-[var(--color-neutral-500)]">${formatTanggal(tx.tanggal)}</div>
                              </div>
                            </div>
                            <div class="text-right">
                              <div class="text-xs font-semibold font-mono-tabular text-[var(--color-neutral-900)]">${formatRupiah(tx.nominal)}</div>
                              <div class="text-[11px] font-semibold text-[var(--color-success-700)]">+${tx.poin_didapat} poin</div>
                            </div>
                          </li>
                          ${pakaiPoinItem}
                        `;
                      })
                      .join('')}
                  </ul>`
            }
          </section>
        </div>

        ${renderCustomerTabBar('kartu')}
      </main>
    `;

    bindNavButtons(app);
    wireFlippableMemberCard(app, 'c3');

    const flipCardEl = app.querySelector('#c3-flip-card');
    const flipHint = app.querySelector('#c3-flip-hint');
    flipCardEl?.addEventListener('click', () => {
      const inner = app.querySelector('#c3-flip-inner');
      if (flipHint && inner) {
        flipHint.textContent = inner.classList.contains('is-flipped')
          ? 'Ketuk kartu untuk kembali ke depan'
          : 'Ketuk kartu untuk grafik poin';
      }
    });

    app.querySelector('#c3-qr-zoom')?.addEventListener('click', () => {
      openDraggableBottomSheet(app, (body, close) => {
        body.className = 'space-y-4 pt-1';
        body.innerHTML = `
          <div class="flex items-center justify-between">
            <h3 class="text-base font-bold text-[var(--color-neutral-900)]">Kode QR Member</h3>
            <button id="c3-qr-x" type="button" aria-label="Tutup" class="w-8 h-8 rounded-full hover:bg-[var(--color-neutral-100)] text-[var(--color-neutral-500)] flex items-center justify-center cursor-pointer">
              <svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
            </button>
          </div>
          <div class="rounded-[var(--radius-lg)] bg-[var(--color-neutral-50)] px-3.5 py-3 flex items-center justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
              <div class="w-9 h-9 rounded-full bg-[var(--color-primary-600)] text-white text-sm font-bold flex items-center justify-center shrink-0">
                ${escapeHtml(data.nama.charAt(0).toUpperCase())}
              </div>
              <div class="min-w-0">
                <div class="text-sm font-bold text-[var(--color-neutral-900)] truncate">${escapeHtml(data.nama)}</div>
                <div class="text-xs font-mono-tabular text-[var(--color-neutral-500)]">${escapeHtml(data.kode)}</div>
              </div>
            </div>
            <span class="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 whitespace-nowrap">${formatPoin(data.poin_aktif)}</span>
          </div>
          <div class="p-3 bg-white rounded-[var(--radius-lg)] border border-[var(--color-neutral-100)] flex justify-center">
            <img src="${qrDataUrl}" alt="QR Member Besar" class="w-52 h-52 block" />
          </div>
          <div class="rounded-[var(--radius-md)] bg-[var(--color-primary-50)] text-[var(--color-primary-800)] px-3.5 py-2.5 text-xs flex items-center gap-2.5">
            <svg viewBox="0 0 24 24" class="w-4 h-4 shrink-0 text-[var(--color-primary-600)]" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>
            <span>Tunjukkan QR ini saat bertransaksi di ZapatoCare.</span>
          </div>
          <button id="c3-qr-close" type="button" class="btn-pill btn-primary w-full font-semibold">Selesai</button>
        `;
        body.querySelector('#c3-qr-x')?.addEventListener('click', close);
        body.querySelector('#c3-qr-close')?.addEventListener('click', close);
      });
    });
  };

  let cachedRaw = '';
  try {
    cachedRaw = sessionStorage.getItem(KARTU_CACHE_KEY) ?? '';
    if (cachedRaw) {
      await renderCardView(JSON.parse(cachedRaw) as KartuResponse);
    }
  } catch {
    cachedRaw = '';
  }

  if (!cachedRaw) {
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
  }

  try {
    const fresh = await apiRequest<KartuResponse>('/api/pelanggan/kartu');
    const freshRaw = JSON.stringify(fresh);
    sessionStorage.setItem(KARTU_CACHE_KEY, freshRaw);
    if (freshRaw !== cachedRaw && window.location.pathname === '/kartu') {
      await renderCardView(fresh);
    }
  } catch (err) {
    if (err instanceof ApiClientError && err.status === 401) {
      navigate('/masuk', true);
      return;
    }
    if (!cachedRaw) {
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
}

/**
 * C4 Riwayat
 */
export async function renderCustomerHistory(app: HTMLElement): Promise<void> {
  let activeTab: 'semua' | 'transaksi' | 'pakai' = 'semua';

  app.innerHTML = `
    <main class="min-h-screen px-5 pt-10 pb-28 flex justify-center" style="${pageBgStyle()}">
      <div class="w-full max-w-[390px] space-y-5">
        <header class="pt-2 space-y-3">
          <div class="flex items-center justify-between">
            <h1 class="text-2xl font-bold tracking-tight">Riwayat</h1>
            <button type="button" data-nav="/akun" aria-label="Buka akun" class="w-10 h-10 rounded-full border border-[var(--color-neutral-200)] bg-[var(--color-neutral-0)] flex items-center justify-center shadow-xs cursor-pointer text-[var(--color-neutral-700)]">
              <svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M20 21a8 8 0 0 0-16 0"/></svg>
            </button>
          </div>
          <div class="segmented-control w-full" id="c4-seg">
            <div class="segmented-thumb"></div>
            <button type="button" data-filter="semua" class="segmented-item flex-1 text-center is-active">Semua</button>
            <button type="button" data-filter="transaksi" class="segmented-item flex-1 text-center">Transaksi</button>
            <button type="button" data-filter="pakai" class="segmented-item flex-1 text-center">Pakai poin</button>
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

  const segWrap = app.querySelector<HTMLElement>('#c4-seg');
  if (segWrap) {
    requestAnimationFrame(() => syncSegmentedThumb(segWrap, '.segmented-thumb'));
  }

  const RIWAYAT_CACHE_KEY = 'zapatocare_riwayat_cache';
  let currentRes: RiwayatResponse | null = null;
  let cachedRaw = '';
  try {
    cachedRaw = sessionStorage.getItem(RIWAYAT_CACHE_KEY) ?? '';
    if (cachedRaw) {
      currentRes = JSON.parse(cachedRaw) as RiwayatResponse;
    }
  } catch {
    cachedRaw = '';
  }

  const renderGroups = () => {
    const container = app.querySelector('#c4-content');
    if (!container || !currentRes) return;

    const filteredGroups = currentRes.groups
        .map((g) => ({
          bulan: g.bulan,
          items: g.items.filter((item) => {
            if (activeTab === 'semua') return true;
            if (activeTab === 'transaksi') return item.jenis === 'transaksi';
            return item.jenis === 'pakai_poin' || item.potongan_rupiah > 0;
          }),
        }))
        .filter((g) => g.items.length > 0);

      if (filteredGroups.length === 0) {
        container.innerHTML = `
          <div class="py-14 text-center space-y-2.5">
            <div class="w-11 h-11 rounded-full bg-[var(--color-primary-50)] text-[var(--color-primary-600)] mx-auto flex items-center justify-center">
              <svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/></svg>
            </div>
            <p class="text-sm font-bold text-[var(--color-neutral-900)]">Belum ada riwayat</p>
            <p class="text-xs text-[var(--color-neutral-500)]">Riwayat poin akan muncul setelah transaksi pertama.</p>
          </div>
        `;
        return;
      }

      container.innerHTML =
        filteredGroups
          .map(
            (group) => `
              <section class="space-y-2">
                <h2 class="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-neutral-500)] px-1">${escapeHtml(group.bulan || formatBulanTahun(group.items[0]?.tanggal ?? new Date()))}</h2>
                <div class="card-surface divide-y divide-[var(--color-neutral-100)]">
                  ${group.items
                    .map((item) => {
                      const isPakai = item.jenis === 'pakai_poin' || activeTab === 'pakai';
                      const isCardRedeem = item.sumber === 'kartu_fisik';
                      if (isPakai) {
                        return `
                          <div class="p-4 flex items-center justify-between gap-3">
                            <div class="flex items-center gap-3 min-w-0">
                              <span class="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                                <svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"/></svg>
                              </span>
                              <div class="min-w-0">
                                <div class="text-xs font-semibold text-[var(--color-neutral-900)]">${isCardRedeem ? 'Tukar Kartu Fisik' : 'Pakai poin'}</div>
                                <div class="text-[11px] text-[var(--color-neutral-500)]">${formatTanggal(item.tanggal)}</div>
                              </div>
                            </div>
                            <div class="text-right shrink-0">
                              <div class="text-xs font-semibold font-mono-tabular text-[var(--color-neutral-900)]">${item.potongan_rupiah > 0 ? `−${formatRupiah(item.potongan_rupiah)}` : 'Kartu Fisik'}</div>
                              <div class="text-[11px] font-semibold text-[var(--color-danger-600)]">−${item.poin_dipakai} poin</div>
                            </div>
                          </div>
                        `;
                      }
                      return `
                        <div class="p-4 flex items-center justify-between gap-3">
                          <div class="flex items-center gap-3 min-w-0">
                            <span class="w-8 h-8 rounded-lg bg-[var(--color-primary-50)] text-[var(--color-primary-600)] flex items-center justify-center shrink-0">
                              <svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/></svg>
                            </span>
                            <div class="min-w-0">
                              <div class="text-xs font-semibold text-[var(--color-neutral-900)]">Transaksi</div>
                              <div class="text-[11px] text-[var(--color-neutral-500)]">${formatTanggal(item.tanggal)}${item.metode ? ` · ${item.metode.toUpperCase()}` : ''}</div>
                            </div>
                          </div>
                          <div class="text-right shrink-0">
                            <div class="text-xs font-semibold font-mono-tabular text-[var(--color-neutral-900)]">${formatRupiah(item.nominal ?? 0)}</div>
                            <div class="text-[11px] font-semibold text-[var(--color-success-700)]">+${item.poin_didapat ?? 0} poin</div>
                          </div>
                        </div>
                      `;
                    })
                    .join('')}
                </div>
              </section>
            `
          )
          .join('') +
        `<p class="text-center text-[11px] text-[var(--color-neutral-500)] pt-1">Poin hangus 365 hari setelah transaksi.</p>`;
    };

    app.querySelectorAll<HTMLElement>('[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.getAttribute('data-filter');
        if (next === 'semua' || next === 'transaksi' || next === 'pakai') {
          activeTab = next;
          app.querySelectorAll('[data-filter]').forEach((b) => b.classList.toggle('is-active', b === btn));
          if (segWrap) syncSegmentedThumb(segWrap, '.segmented-thumb');
          renderGroups();
        }
      });
    });

    if (currentRes) {
      renderGroups();
    }

    try {
      const fresh = await apiRequest<RiwayatResponse>('/api/pelanggan/riwayat?jenis=semua');
      const freshRaw = JSON.stringify(fresh);
      sessionStorage.setItem(RIWAYAT_CACHE_KEY, freshRaw);
      if (freshRaw !== cachedRaw && window.location.pathname === '/riwayat') {
        currentRes = fresh;
        renderGroups();
      }
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        navigate('/masuk', true);
      }
    }
  }

/**
 * C5 Akun
 */
export async function renderCustomerAccount(app: HTMLElement): Promise<void> {
  const showToast = (text: string) => {
    app.querySelector('#c5-toast')?.remove();
    const toast = document.createElement('div');
    toast.id = 'c5-toast';
    toast.className =
      'fixed top-5 left-1/2 -translate-x-1/2 z-50 bg-[var(--color-neutral-900)] text-white px-4 py-2 rounded-full text-xs font-semibold shadow-xl flex items-center gap-2 transition-opacity duration-200';
    toast.innerHTML = `<svg viewBox="0 0 24 24" class="w-3.5 h-3.5 text-emerald-400" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg><span>${escapeHtml(text)}</span>`;
    app.appendChild(toast);
    setTimeout(() => {
      toast.classList.add('opacity-0');
      setTimeout(() => toast.remove(), 200);
    }, 2000);
  };

  let memberData: { nama: string; kode: string; status?: string } = {
    nama: 'Member ZapatoCare',
    kode: '',
    status: 'aktif',
  };
  try {
    const cached = sessionStorage.getItem('zapatocare_profile_cache');
    if (cached) {
      const parsed = JSON.parse(cached) as { nama?: string; kode?: string; status?: string };
      if (parsed.nama && parsed.kode) {
        memberData = { nama: parsed.nama, kode: parsed.kode, status: parsed.status ?? 'aktif' };
      }
    }
  } catch {
    // ignore storage errors
  }

  // Refresh in background so tapping profile icon opens instantly with zero delay
  void apiRequest<KartuResponse>('/api/pelanggan/kartu')
    .then((kartu) => {
      sessionStorage.setItem(
        'zapatocare_profile_cache',
        JSON.stringify({ nama: kartu.nama, kode: kartu.kode, status: kartu.status })
      );
      memberData = { nama: kartu.nama, kode: kartu.kode, status: kartu.status };
      const nameEl = app.querySelector('#c5-profile-name');
      const codeEl = app.querySelector('#c5-profile-kode');
      const avatarEl = app.querySelector('#c5-profile-avatar');
      if (nameEl) nameEl.textContent = kartu.nama;
      if (codeEl) codeEl.textContent = kartu.kode;
      if (avatarEl) avatarEl.textContent = kartu.nama.charAt(0).toUpperCase();
    })
    .catch((err) => {
      if (err instanceof ApiClientError && err.status === 401) {
        navigate('/masuk', true);
      }
    });

  app.innerHTML = `
    <main class="min-h-screen px-5 pt-8 pb-28 flex justify-center" style="${pageBgStyle()}">
      <div class="w-full max-w-[390px] space-y-6">
        <header class="flex items-center justify-between">
          <button type="button" data-nav="/kartu" aria-label="Kembali" class="w-9 h-9 rounded-full hover:bg-[var(--color-neutral-100)] flex items-center justify-center text-[var(--color-neutral-700)] cursor-pointer">
            <svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>
          </button>
          <h1 class="text-sm font-bold text-[var(--color-neutral-900)]">Akun</h1>
          <span class="w-9"></span>
        </header>

        <section class="text-center space-y-2 pt-2">
          <div id="c5-profile-avatar" class="w-16 h-16 mx-auto rounded-full bg-[var(--color-primary-600)] text-white text-2xl font-bold flex items-center justify-center shadow-md">
            ${escapeHtml(memberData.nama.charAt(0).toUpperCase())}
          </div>
          <div>
            <div id="c5-profile-name" class="text-lg font-bold text-[var(--color-neutral-900)]">${escapeHtml(memberData.nama)}</div>
            <div id="c5-profile-kode" class="text-xs font-mono-tabular text-[var(--color-neutral-500)]">${escapeHtml(memberData.kode)}</div>
          </div>
          <div>
            <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--color-success-50)] text-[var(--color-success-700)]">
              <span class="w-1.5 h-1.5 rounded-full bg-[var(--color-success-600)]"></span>
              ${memberData.status === 'nonaktif' ? 'Nonaktif' : 'Aktif'}
            </span>
          </div>
        </section>

        <section class="card-surface divide-y divide-[var(--color-neutral-100)] overflow-hidden">
          <button id="c5-open-pin" type="button" class="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--color-neutral-50)] transition-colors cursor-pointer">
            <span class="flex items-center gap-3">
              <span class="w-9 h-9 rounded-full bg-[var(--color-primary-50)] text-[var(--color-primary-600)] flex items-center justify-center shrink-0">
                <svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.5" cy="15.5" r="4.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/></svg>
              </span>
              <span class="text-sm font-semibold text-[var(--color-neutral-900)]">Ubah PIN</span>
            </span>
            <svg viewBox="0 0 24 24" class="w-4 h-4 text-[var(--color-neutral-400)]" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m9 18 6-6-6-6"/></svg>
          </button>

          <button id="c5-open-pwa" type="button" class="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--color-neutral-50)] transition-colors cursor-pointer">
            <span class="flex items-center gap-3">
              <span class="w-9 h-9 rounded-full bg-[var(--color-primary-50)] text-[var(--color-primary-600)] flex items-center justify-center shrink-0">
                <svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="2"/><path d="M12 18h.01"/></svg>
              </span>
              <span>
                <span class="block text-sm font-semibold text-[var(--color-neutral-900)]">Pasang di Layar Utama</span>
                <span class="block text-[11px] text-[var(--color-neutral-500)]">Buka seperti aplikasi</span>
              </span>
            </span>
            <svg viewBox="0 0 24 24" class="w-4 h-4 text-[var(--color-neutral-400)]" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m9 18 6-6-6-6"/></svg>
          </button>

          <button id="c5-logout-open" type="button" class="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-red-50/70 transition-colors cursor-pointer">
            <span class="flex items-center gap-3">
              <span class="w-9 h-9 rounded-full bg-red-50 text-[var(--color-danger-600)] flex items-center justify-center shrink-0">
                <svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
              </span>
              <span class="text-sm font-semibold text-[var(--color-danger-600)]">Keluar</span>
            </span>
            <svg viewBox="0 0 24 24" class="w-4 h-4 text-[var(--color-neutral-400)]" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m9 18 6-6-6-6"/></svg>
          </button>
        </section>

        <p class="text-center text-[11px] text-[var(--color-neutral-400)]">ZapatoCare Member - Versi 1.0</p>
      </div>
    </main>
  `;

  bindNavButtons(app);

  app.querySelector('#c5-open-pwa')?.addEventListener('click', () => {
    openDraggableBottomSheet(app, (body, close) => {
      let platform: 'ios' | 'android' = 'ios';
      body.className = 'space-y-4 pt-1';
      body.innerHTML = `
        <h3 class="text-base font-bold text-[var(--color-neutral-900)]">Pasang di layar utama</h3>
        <div class="segmented-control w-full" id="c5-pwa-seg">
          <div class="segmented-thumb"></div>
          <button type="button" data-pwa="ios" class="segmented-item flex-1 text-center is-active">iPhone</button>
          <button type="button" data-pwa="android" class="segmented-item flex-1 text-center">Android</button>
        </div>
        <ol id="c5-pwa-steps" class="space-y-2.5 text-xs text-[var(--color-neutral-700)]"></ol>
        <button id="c5-pwa-ok" type="button" class="btn-pill btn-primary w-full font-semibold">Mengerti</button>
      `;
      const stepsEl = body.querySelector('#c5-pwa-steps')!;
      const seg = body.querySelector<HTMLElement>('#c5-pwa-seg')!;
      const renderSteps = () => {
        const items =
          platform === 'ios'
            ? [
                'Buka halaman ini <strong>di Safari</strong>',
                'Ketuk ikon <strong>Bagikan</strong>',
                'Pilih <strong>Tambahkan ke Layar Utama</strong>',
              ]
            : [
                'Buka halaman ini <strong>di Chrome</strong>',
                'Ketuk ikon <strong>menu (tiga titik)</strong>',
                'Pilih <strong>Tambahkan ke Layar Utama</strong>',
              ];
        stepsEl.innerHTML = items
          .map(
            (text, idx) => `
              <li class="flex items-center gap-3">
                <span class="w-6 h-6 rounded-full bg-[var(--color-primary-50)] text-[var(--color-primary-700)] text-[11px] font-bold flex items-center justify-center shrink-0">${idx + 1}</span>
                <span>${text}</span>
              </li>
            `
          )
          .join('');
      };
      renderSteps();
      requestAnimationFrame(() => syncSegmentedThumb(seg, '.segmented-thumb'));
      body.querySelectorAll<HTMLElement>('[data-pwa]').forEach((btn) => {
        btn.addEventListener('click', () => {
          platform = btn.dataset.pwa as 'ios' | 'android';
          body.querySelectorAll('[data-pwa]').forEach((b) => b.classList.toggle('is-active', b === btn));
          syncSegmentedThumb(seg, '.segmented-thumb');
          renderSteps();
        });
      });
      body.querySelector('#c5-pwa-ok')?.addEventListener('click', close);
    });
  });

  app.querySelector('#c5-open-pin')?.addEventListener('click', () => {
    openDraggableBottomSheet(app, (body, close) => {
      let pinLama = '';
      const isWeakPin = (p: string) =>
        p === pinLama ||
        '0123456789'.includes(p) ||
        '9876543210'.includes(p) ||
        new Set(p.split('')).size === 1;

      const renderStep1 = (errorMsg?: string) => {
        body.className = 'space-y-4 pt-1';
        body.innerHTML = `
          <div>
            <h3 class="text-base font-bold text-[var(--color-neutral-900)]">Masukkan PIN lama</h3>
            <p class="text-xs text-[var(--color-neutral-500)] mt-1">Verifikasi PIN saat ini sebelum membuat PIN baru.</p>
          </div>
          ${renderPinBoxesHtml('c5-pm-lama', 'PIN lama')}
          <p id="c5-pm1-err" class="${errorMsg ? '' : 'hidden'} text-xs font-medium text-[var(--color-danger-600)]">${escapeHtml(errorMsg ?? '')}</p>
          <div class="space-y-2 pt-1">
            <button id="c5-pm-next" type="button" class="btn-pill btn-primary w-full font-semibold" disabled>Lanjut</button>
            <button id="c5-pm-cancel" type="button" class="btn-pill btn-ghost w-full">Batal</button>
          </div>
        `;
        body.querySelector('#c5-pm-cancel')?.addEventListener('click', close);
        const nextBtn = body.querySelector<HTMLButtonElement>('#c5-pm-next')!;
        const err1El = body.querySelector<HTMLElement>('#c5-pm1-err')!;
        const oldInput = wirePinBoxes(body, 'c5-pm-lama', (val) => {
          nextBtn.disabled = val.length !== 6;
        });
        if (errorMsg) {
          body.querySelectorAll('[data-pin-box]').forEach((b) => b.classList.add('border-[var(--color-danger-500)]'));
        }
        nextBtn.addEventListener('click', async () => {
          const val = oldInput?.value ?? '';
          if (val.length !== 6) return;
          nextBtn.disabled = true;
          nextBtn.textContent = 'Memverifikasi...';
          try {
            await apiRequest('/api/pelanggan/masuk', {
              method: 'POST',
              body: { kode: memberData.kode, pin: val },
            });
            pinLama = val;
            renderStep2();
          } catch (err) {
            const msg = err instanceof ApiClientError && err.status === 401
              ? 'PIN lama salah. Coba lagi.'
              : err instanceof Error
                ? err.message
                : 'PIN lama salah.';
            err1El.textContent = msg;
            err1El.classList.remove('hidden');
            body.querySelectorAll('[data-pin-box]').forEach((b) => b.classList.add('border-[var(--color-danger-500)]'));
            nextBtn.disabled = false;
            nextBtn.textContent = 'Lanjut';
          }
        });
      };

      const renderStep2 = () => {
        body.className = 'space-y-4 pt-1';
        body.innerHTML = `
          <div>
            <h3 class="text-base font-bold text-[var(--color-neutral-900)]">Buat PIN baru</h3>
            <p class="text-xs text-[var(--color-neutral-500)] mt-1">PIN lama terverifikasi. Masukkan PIN 6 digit yang baru.</p>
          </div>
          <div class="space-y-3">
            <div>
              ${renderPinBoxesHtml('c5-pm-baru', 'PIN baru')}
              <p id="c5-pm2-err1" class="hidden text-[11px] font-medium text-[var(--color-danger-600)] mt-1"></p>
            </div>
            <div>
              ${renderPinBoxesHtml('c5-pm-ulang', 'Ulangi PIN baru')}
              <p id="c5-pm2-err2" class="hidden text-[11px] font-medium text-[var(--color-danger-600)] mt-1">PIN tidak sama.</p>
            </div>
          </div>
          <div class="rounded-[var(--radius-md)] bg-[var(--color-primary-50)] text-[var(--color-primary-800)] px-3.5 py-2.5 text-[11px] flex items-center gap-2">
            <svg viewBox="0 0 24 24" class="w-4 h-4 shrink-0 text-[var(--color-primary-600)]" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>
            <span>Hindari tanggal lahir atau angka berurutan.</span>
          </div>
          <button id="c5-pm-save" type="button" class="btn-pill btn-primary w-full font-semibold" disabled>Simpan PIN</button>
        `;
        const saveBtn = body.querySelector<HTMLButtonElement>('#c5-pm-save')!;
        const err1 = body.querySelector<HTMLElement>('#c5-pm2-err1')!;
        const err2 = body.querySelector<HTMLElement>('#c5-pm2-err2')!;
        let v1 = '';
        let v2 = '';

        const validate = () => {
          const weak = v1.length === 6 && isWeakPin(v1);
          const mismatch = v2.length === 6 && v1.length === 6 && v1 !== v2;
          err1.textContent = 'PIN baru tidak boleh sama dengan PIN lama atau angka berurutan.';
          err1.classList.toggle('hidden', !weak);
          err2.classList.toggle('hidden', !mismatch);
          saveBtn.disabled = !(v1.length === 6 && v2.length === 6 && !weak && !mismatch);
        };

        wirePinBoxes(body, 'c5-pm-baru', (val) => {
          v1 = val;
          validate();
        });
        wirePinBoxes(body, 'c5-pm-ulang', (val) => {
          v2 = val;
          validate();
        });

        saveBtn.addEventListener('click', async () => {
          saveBtn.disabled = true;
          try {
            await apiRequest('/api/pelanggan/ubah-pin', {
              method: 'POST',
              body: { pin_lama: pinLama, pin_baru: v1 },
            });
            close();
            showToast('PIN diperbarui');
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Gagal mengubah PIN.';
            if (err instanceof ApiClientError && err.status === 401) {
              renderStep1(msg);
            } else {
              err1.textContent = msg;
              err1.classList.remove('hidden');
              saveBtn.disabled = false;
            }
          }
        });
      };

      renderStep1();
    });
  });

  app.querySelector('#c5-logout-open')?.addEventListener('click', () => {
    openDraggableBottomSheet(app, (body, close) => {
      body.className = 'space-y-4 pt-1';
      body.innerHTML = `
        <div>
          <h3 class="text-base font-bold text-[var(--color-neutral-900)]">Keluar dari akun?</h3>
          <p class="text-xs text-[var(--color-neutral-600)] mt-1">Kamu perlu memasukkan PIN lagi untuk masuk.</p>
        </div>
        <div class="space-y-2 pt-1">
          <button id="c5-logout-confirm" type="button" class="btn-pill bg-[var(--color-danger-600)] hover:bg-[var(--color-danger-700)] text-white w-full font-semibold">Keluar</button>
          <button id="c5-logout-cancel" type="button" class="btn-pill btn-ghost w-full">Batal</button>
        </div>
      `;
      body.querySelector('#c5-logout-cancel')?.addEventListener('click', close);
      body.querySelector('#c5-logout-confirm')?.addEventListener('click', async () => {
        await apiRequest('/api/pelanggan/keluar', { method: 'POST' });
        sessionStorage.removeItem('zapatocare_profile_cache');
        sessionStorage.removeItem('zapatocare_kartu_cache');
        sessionStorage.removeItem('zapatocare_riwayat_cache');
        close();
        navigate('/masuk', true);
      });
    });
  });
}
