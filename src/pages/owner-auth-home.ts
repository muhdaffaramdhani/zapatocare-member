import { Html5Qrcode } from 'html5-qrcode';
import { ApiClientError, apiRequest, getCached, prefetchApi } from '../lib/api.js';
import { navigate } from '../lib/router.js';
import { formatPoin, formatRupiah, formatTanggal } from '../shared/format.js';
import {
  type MemberSummaryItem,
  type OwnerBerandaResponse,
  ownerPageBgStyle,
  renderOwnerTabBar,
} from '../components/owner-ui.js';
import { bindNavButtons, escapeHtml, renderPinBoxesHtml, wirePinBoxes } from '../components/ui.js';

/**
 * O1 Masuk Owner (Mobile Berlapis)
 */
export function renderOwnerLogin(app: HTMLElement): void {
  app.innerHTML = `
    <main class="min-h-screen flex flex-col items-center justify-center px-5 py-8" style="${ownerPageBgStyle()}">
      <div class="w-full max-w-[390px] space-y-5">
        <section
          class="rounded-[28px] p-6 text-white relative overflow-hidden shadow-[0_18px_40px_-10px_rgba(0,56,111,0.35)]"
          style="background: linear-gradient(145deg, var(--color-primary-800) 0%, var(--color-primary-500) 100%);"
        >
          <div class="absolute inset-0 opacity-20 bg-cover bg-center pointer-events-none" style="background-image: url('/assets/card-bg.png');"></div>
          <div class="relative z-10 flex items-center gap-3.5">
            <img src="/assets/logo.png" alt="ZapatoCare" class="w-14 h-14 rounded-full bg-white p-1 shadow-md shrink-0" />
            <div>
              <span class="inline-block px-2 py-0.5 rounded-full bg-white/15 text-[10px] font-semibold tracking-wider uppercase mb-1">Mode Kasir</span>
              <h1 class="text-xl font-bold tracking-tight">ZapatoCare Kasir</h1>
              <p class="text-xs text-white/80">Pindai QR &amp; catat transaksi member.</p>
            </div>
          </div>
        </section>

        <form id="o1-form" class="card-surface p-6 space-y-5 shadow-[0_14px_32px_-8px_rgba(24,24,27,0.08)]">
          <div class="space-y-1">
            <h2 class="text-base font-bold">Masuk ke Akun Kasir</h2>
            <p class="text-xs text-[var(--color-neutral-500)]">Masukkan PIN kasir 6 digit untuk melanjutkan.</p>
          </div>
          ${renderPinBoxesHtml('o1-pin', 'PIN Kasir (6 digit)')}
          <p id="o1-error" class="hidden text-xs font-medium text-[var(--color-danger-600)]"></p>
          <button
            id="o1-submit"
            type="submit"
            class="btn-pill w-full text-white bg-gradient-to-b from-[var(--color-primary-500)] to-[var(--color-primary-600)] shadow-[0_8px_20px_-4px_rgba(0,102,204,0.45)]"
          >
            Masuk
          </button>
        </form>
      </div>
    </main>
  `;

  const pinInput = wirePinBoxes(app, 'o1-pin');
  const errEl = app.querySelector<HTMLElement>('#o1-error');
  const btn = app.querySelector<HTMLButtonElement>('#o1-submit');

  app.querySelector('#o1-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!pinInput || !errEl || !btn) return;

    if (!/^\d{6}$/.test(pinInput.value)) {
      errEl.textContent = 'PIN harus berupa 6 digit angka.';
      errEl.classList.remove('hidden');
      return;
    }

    errEl.classList.add('hidden');
    btn.disabled = true;
    btn.textContent = 'Memeriksa...';

    try {
      await apiRequest('/api/owner/masuk', {
        method: 'POST',
        body: { pin: pinInput.value },
      });
      navigate('/admin', true);
    } catch (err) {
      errEl.textContent = err instanceof Error ? err.message : 'PIN kasir salah.';
      errEl.classList.remove('hidden');
      btn.disabled = false;
      btn.textContent = 'Masuk';
    }
  });
}

/**
 * O2 Beranda Owner (Mobile)
 */
export async function renderOwnerHome(app: HTMLElement): Promise<void> {
  const renderBody = (data: OwnerBerandaResponse) => `
    <header class="flex items-center justify-between">
      <div>
        <p class="text-xs font-medium text-[var(--color-neutral-600)]">${escapeHtml(data.tanggal_label)}</p>
        <h1 class="text-2xl font-bold tracking-tight">Beranda</h1>
      </div>
      <button type="button" data-nav="/admin/pengaturan" aria-label="Pengaturan" class="w-10 h-10 rounded-full bg-[var(--color-primary-50)] border border-[var(--color-primary-200)] text-[var(--color-primary-600)] flex items-center justify-center cursor-pointer transition-transform active:scale-95">
        <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 20c1.6-4 14.4-4 16 0"/></svg>
      </button>
    </header>

    <section
      class="rounded-[var(--radius-xl)] p-5 text-white shadow-lg space-y-3"
      style="background: linear-gradient(156deg, var(--color-primary-800) 0%, var(--color-primary-600) 55%, var(--color-primary-500) 100%);"
    >
      <div class="space-y-1">
        <h2 class="text-base font-semibold">Catat Transaksi Cepat</h2>
        <p class="text-xs text-white/80">Pindai QR di kartu member atau masukkan kode member.</p>
      </div>
      <div class="flex gap-2">
        <button type="button" data-nav="/admin/scan" class="btn-pill bg-white text-[var(--color-primary-700)] flex-1">
          Pindai QR
        </button>
        <button type="button" data-nav="/admin/member/baru" class="btn-pill bg-white/15 text-white border border-white/25 px-4">
          + Member
        </button>
      </div>
    </section>

    <section class="grid grid-cols-2 gap-3">
      <div class="card-surface p-4 space-y-1">
        <p class="text-xs text-[var(--color-neutral-500)]">Transaksi hari ini</p>
        <p class="text-2xl font-bold font-mono-tabular">${data.transaksi_hari_ini}</p>
      </div>
      <div class="card-surface p-4 space-y-1">
        <p class="text-xs text-[var(--color-neutral-500)]">Omzet hari ini</p>
        <p class="text-xl font-bold font-mono-tabular">${formatRupiah(data.omzet_hari_ini)}</p>
      </div>
    </section>

    <section class="card-surface p-5 space-y-3">
      <div class="flex items-center justify-between">
        <h2 class="text-sm font-semibold">Perlu Diingatkan</h2>
        <button type="button" data-nav="/admin/pengingat" class="text-xs font-semibold text-[var(--color-primary-600)] cursor-pointer">
          Semua
        </button>
      </div>
      ${
        data.pengingat_teratas.length === 0
          ? `<p class="text-xs text-[var(--color-neutral-500)]">Semua member masih aktif berkunjung.</p>`
          : `<ul class="divide-y divide-[var(--color-neutral-100)]">
              ${data.pengingat_teratas
                .map(
                  (item) => `
                    <li class="py-2.5 flex items-center justify-between gap-2">
                      <button type="button" data-nav="/admin/member/${escapeHtml(item.kode)}" class="text-left cursor-pointer">
                        <div class="text-sm font-semibold">${escapeHtml(item.nama)}</div>
                        <div class="text-xs text-[var(--color-neutral-500)]">${item.hari_sejak_order ?? 0} hari · ${formatPoin(item.poin_aktif)}</div>
                      </button>
                      <button type="button" data-copy="${escapeHtml(item.pesan)}" class="btn-pill btn-secondary !min-h-[36px] !px-3 text-xs">
                        Salin
                      </button>
                    </li>
                  `
                )
                .join('')}
            </ul>`
      }
    </section>

    <section class="card-surface p-5 space-y-3">
      <h2 class="text-sm font-semibold">Aktivitas Terbaru</h2>
      ${
        data.aktivitas_terbaru.length === 0
          ? `<p class="text-xs text-[var(--color-neutral-500)]">Belum ada transaksi.</p>`
          : `<ul class="divide-y divide-[var(--color-neutral-100)]">
              ${data.aktivitas_terbaru
                .map(
                  (tx) => `
                    <li class="py-2.5 flex items-center justify-between gap-2">
                      <div>
                        <div class="text-sm font-semibold">${escapeHtml(tx.nama)}</div>
                        <div class="text-xs text-[var(--color-neutral-500)]">${formatTanggal(tx.tanggal)} · ${tx.metode.toUpperCase()}</div>
                      </div>
                      <div class="text-right">
                        <div class="text-sm font-semibold font-mono-tabular">${formatRupiah(tx.nominal)}</div>
                        <div class="text-xs text-[var(--color-success-700)]">+${tx.poin_didapat} poin</div>
                      </div>
                    </li>
                  `
                )
                .join('')}
            </ul>`
      }
    </section>
  `;

  const wireCopy = (container: Element) => {
    container.querySelectorAll<HTMLButtonElement>('[data-copy]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const text = btn.getAttribute('data-copy');
        if (!text) return;
        await navigator.clipboard.writeText(text);
        btn.textContent = 'Tersalin!';
        setTimeout(() => {
          btn.textContent = 'Salin';
        }, 1500);
      });
    });
  };

  const cached = getCached<OwnerBerandaResponse>('/api/owner/beranda');
  app.innerHTML = `
    <main class="min-h-screen px-5 pt-10 pb-28 flex justify-center" style="${ownerPageBgStyle()}">
      <div id="o2-content" class="w-full max-w-[390px] space-y-5 page-enter">
        ${
          cached
            ? renderBody(cached)
            : `
              <header class="flex items-center justify-between">
                <div>
                  <div class="h-3 w-24 rounded bg-[var(--color-neutral-200)]/70 animate-pulse mb-2"></div>
                  <h1 class="text-2xl font-bold tracking-tight">Beranda</h1>
                </div>
                <button type="button" data-nav="/admin/pengaturan" aria-label="Pengaturan" class="w-10 h-10 rounded-full bg-[var(--color-primary-50)] border border-[var(--color-primary-200)] text-[var(--color-primary-600)] flex items-center justify-center cursor-pointer">
                  <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 20c1.6-4 14.4-4 16 0"/></svg>
                </button>
              </header>
              <div class="h-32 rounded-[var(--radius-xl)] bg-[var(--color-primary-100)]/60 animate-pulse"></div>
              <div class="grid grid-cols-2 gap-3">
                <div class="h-20 card-surface animate-pulse"></div>
                <div class="h-20 card-surface animate-pulse"></div>
              </div>
              <div class="h-44 card-surface animate-pulse"></div>
            `
        }
      </div>
      ${renderOwnerTabBar('beranda')}
    </main>
  `;
  bindNavButtons(app);
  if (cached) {
    wireCopy(app);
  }

  try {
    const data = await apiRequest<OwnerBerandaResponse>('/api/owner/beranda');
    const contentEl = app.querySelector('#o2-content');
    if (contentEl && (!cached || JSON.stringify(cached) !== JSON.stringify(data))) {
      contentEl.innerHTML = renderBody(data);
      contentEl.querySelectorAll<HTMLElement>('[data-nav]').forEach((el) => {
        el.addEventListener('click', () => {
          const target = el.getAttribute('data-nav');
          if (target) navigate(target);
        });
      });
      wireCopy(contentEl);
    }
    prefetchApi(['/api/members?q=&filter=semua', '/api/pengingat', '/api/settings']);
  } catch (err) {
    if (err instanceof ApiClientError && err.status === 401) {
      navigate('/admin/masuk', true);
      return;
    }
    if (!cached) {
      app.innerHTML = `<main class="p-6 text-center text-sm text-[var(--color-danger-600)]">Gagal memuat beranda.</main>`;
    }
  }
}

/**
 * O3 Pemindai QR (Html5Qrcode + Input Manual ZC-)
 */
export function renderOwnerScan(app: HTMLElement): () => void {
  let scanner: Html5Qrcode | null = null;
  let stopped = false;
  let busy = false;
  let torchOn = false;

  const stopCamera = async () => {
    if (scanner && scanner.isScanning) {
      try {
        await scanner.stop();
        scanner.clear();
      } catch {
        // Abaikan galat stop kamera saat pindah halaman
      }
    }
  };

  app.innerHTML = `
    <main class="min-h-screen bg-[#0B121E] text-white px-5 pt-10 pb-8 flex flex-col justify-between items-center relative overflow-hidden">
      <div class="w-full max-w-[390px] flex items-center justify-between relative z-10">
        <button id="o3-back" type="button" class="w-10 h-10 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 flex items-center justify-center cursor-pointer transition-colors" aria-label="Kembali">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg>
        </button>
        <h1 class="text-sm font-bold tracking-tight">Pindai QR</h1>
        <button id="o3-torch" type="button" class="w-10 h-10 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 flex items-center justify-center cursor-pointer transition-colors" aria-label="Lampu kilat">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="M18 6c0 2-2 2-2 4v10a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V10c0-2-2-2-2-4V2h12z"/><line x1="6" y1="6" x2="18" y2="6"/><line x1="12" y1="12" x2="12" y2="12"/></svg>
        </button>
      </div>

      <div class="w-full max-w-[390px] flex flex-col items-center justify-center my-4 relative z-10">
        <div id="o3-viewfinder" class="relative w-[250px] h-[250px] flex items-center justify-center">
          <div id="o3-reader" class="w-full h-full rounded-[24px] overflow-hidden opacity-90"></div>
          <!-- 4 corner brackets -->
          <span class="pointer-events-none absolute top-0 left-0 w-9 h-9 border-t-[3px] border-l-[3px] border-white rounded-tl-2xl"></span>
          <span class="pointer-events-none absolute top-0 right-0 w-9 h-9 border-t-[3px] border-r-[3px] border-white rounded-tr-2xl"></span>
          <span class="pointer-events-none absolute bottom-0 left-0 w-9 h-9 border-b-[3px] border-l-[3px] border-white rounded-bl-2xl"></span>
          <span class="pointer-events-none absolute bottom-0 right-0 w-9 h-9 border-b-[3px] border-r-[3px] border-white rounded-br-2xl"></span>
          <!-- Amber scan line -->
          <span class="pointer-events-none absolute left-4 right-4 top-1/2 -translate-y-1/2 h-[2px] bg-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.9)] rounded-full"></span>
        </div>

        <div id="o3-perm-card" class="hidden w-full max-w-[320px] rounded-[22px] bg-white/95 text-[var(--color-neutral-900)] p-6 text-center space-y-3 shadow-2xl">
          <div class="w-11 h-11 mx-auto rounded-full bg-[var(--color-primary-50)] text-[var(--color-primary-600)] flex items-center justify-center">
            <svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m2 2 20 20"/><path d="M7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16"/><path d="M9.5 4h5L17 7h3a2 2 0 0 1 2 2v7.5"/></svg>
          </div>
          <div class="space-y-1">
            <h2 class="text-sm font-bold">Izinkan akses kamera</h2>
            <p class="text-xs text-[var(--color-neutral-600)]">Kamera dipakai hanya untuk membaca QR member.</p>
          </div>
          <button id="o3-perm-retry" type="button" class="btn-pill btn-primary !min-h-[38px] px-5 text-xs font-semibold">Izinkan</button>
        </div>

        <p id="o3-cam-status" class="text-center text-xs text-white/70 mt-4">
          Arahkan kamera ke QR di kartu member
        </p>
      </div>

      <form id="o3-manual-form" class="w-full max-w-[390px] bg-white/10 backdrop-blur-md border border-white/15 rounded-[20px] p-4 space-y-2.5 relative z-10">
        <label for="o3-manual-kode" class="block text-[11px] font-medium text-white/80">Atau ketik kode member</label>
        <div class="flex gap-2">
          <div class="flex-1 flex items-center h-11 rounded-[var(--radius-full)] bg-white text-[var(--color-neutral-900)] px-4 gap-2">
            <span class="text-xs font-semibold text-[var(--color-neutral-500)]">ZC-</span>
            <input id="o3-manual-kode" type="text" maxlength="6" placeholder="XXXXXX" class="w-full bg-transparent font-mono-tabular font-bold text-sm uppercase outline-none" />
          </div>
          <button type="submit" class="btn-pill btn-primary !min-h-[44px] px-5 text-xs font-semibold">Cari</button>
        </div>
      </form>

      <div id="o3-sheet" class="hidden fixed inset-x-0 bottom-0 z-30 flex justify-center">
        <div id="o3-sheet-panel" class="w-full max-w-[430px] bg-white text-[var(--color-neutral-900)] rounded-t-[28px] shadow-2xl px-6 pt-2.5 pb-7 translate-y-full transition-transform duration-300 ease-out">
          <div class="w-full py-1.5 flex justify-center">
            <span class="w-10 h-1 rounded-full bg-[var(--color-neutral-200)]"></span>
          </div>
          <div id="o3-sheet-body" class="pt-2"></div>
        </div>
      </div>
    </main>
  `;

  const viewfinderEl = app.querySelector<HTMLElement>('#o3-viewfinder');
  const permCardEl = app.querySelector<HTMLElement>('#o3-perm-card');
  const statusEl = app.querySelector<HTMLElement>('#o3-cam-status');
  const sheetEl = app.querySelector<HTMLElement>('#o3-sheet');
  const sheetPanel = app.querySelector<HTMLElement>('#o3-sheet-panel');
  const sheetBody = app.querySelector<HTMLElement>('#o3-sheet-body');
  const kodeInput = app.querySelector<HTMLInputElement>('#o3-manual-kode');

  const openSheet = (html: string) => {
    if (!sheetEl || !sheetPanel || !sheetBody) return;
    sheetBody.innerHTML = html;
    sheetEl.classList.remove('hidden');
    requestAnimationFrame(() => sheetPanel.classList.remove('translate-y-full'));
  };

  const closeSheet = () => {
    if (!sheetEl || !sheetPanel) return;
    sheetPanel.classList.add('translate-y-full');
    setTimeout(() => sheetEl.classList.add('hidden'), 280);
    busy = false;
  };

  const showMemberFound = (m: MemberSummaryItem) => {
    const isAktif = m.status === 'aktif';
    openSheet(`
      <div class="space-y-4">
        <div class="flex items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <div class="w-10 h-10 rounded-full bg-[var(--color-primary-600)] text-white text-sm font-bold flex items-center justify-center shrink-0">
              ${escapeHtml(m.nama.charAt(0).toUpperCase())}
            </div>
            <div class="min-w-0">
              <div class="text-sm font-bold text-[var(--color-neutral-900)] truncate">${escapeHtml(m.nama)}</div>
              <div class="text-xs font-mono-tabular text-[var(--color-neutral-500)]">${escapeHtml(m.kode)}</div>
            </div>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${isAktif ? 'bg-[var(--color-success-50)] text-[var(--color-success-700)]' : 'bg-[var(--color-neutral-100)] text-[var(--color-neutral-600)]'}">
              <span class="w-1.5 h-1.5 rounded-full ${isAktif ? 'bg-[var(--color-success-600)]' : 'bg-[var(--color-neutral-400)]'}"></span>
              ${isAktif ? 'Aktif' : 'Nonaktif'}
            </span>
            <span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 whitespace-nowrap">${formatPoin(m.poin_aktif)}</span>
          </div>
        </div>
        <button id="o3-go-tx" type="button" class="btn-pill btn-primary w-full font-semibold" ${!isAktif ? 'disabled' : ''}>Lanjut ke transaksi</button>
        <button id="o3-go-detail" type="button" class="w-full py-1.5 text-xs font-semibold text-[var(--color-primary-600)] hover:underline cursor-pointer">Lihat detail</button>
      </div>
    `);
    sheetBody?.querySelector('#o3-go-tx')?.addEventListener('click', async () => {
      await stopCamera();
      navigate(`/admin/transaksi/${encodeURIComponent(m.kode)}`);
    });
    sheetBody?.querySelector('#o3-go-detail')?.addEventListener('click', async () => {
      await stopCamera();
      navigate(`/admin/member/${encodeURIComponent(m.kode)}`);
    });
  };

  const showScanError = (kind: 'not_found' | 'invalid_qr', title: string, desc: string) => {
    const icon =
      kind === 'not_found'
        ? `<svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/><path d="m13.5 8.5-5 5M8.5 8.5l5 5"/></svg>`
        : `<svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h7v7h-7z"/></svg>`;
    openSheet(`
      <div class="text-center space-y-3 py-1">
        <div class="w-11 h-11 mx-auto rounded-full bg-[var(--color-primary-50)] text-[var(--color-primary-600)] flex items-center justify-center">
          ${icon}
        </div>
        <div class="space-y-1">
          <div class="text-sm font-bold text-[var(--color-neutral-900)]">${escapeHtml(title)}</div>
          <p class="text-xs text-[var(--color-neutral-500)] leading-relaxed">${escapeHtml(desc)}</p>
        </div>
        <button id="o3-retry" type="button" class="btn-pill btn-ghost !min-h-[38px] px-6 text-xs font-semibold">Pindai ulang</button>
      </div>
    `);
    sheetBody?.querySelector('#o3-retry')?.addEventListener('click', closeSheet);
  };

  const handleDecodedPayload = async (payload: string) => {
    if (busy || stopped) return;
    busy = true;
    try {
      const member = await apiRequest<MemberSummaryItem>('/api/owner/scan', {
        method: 'POST',
        body: { payload },
      });
      showMemberFound(member);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        await stopCamera();
        navigate('/admin/masuk', true);
        return;
      }
      showScanError(
        'invalid_qr',
        'QR tidak valid',
        'QR tidak dikenali atau sudah tidak berlaku. Minta pelanggan menunjukkan kartu terbaru.'
      );
    }
  };

  app.querySelector('#o3-back')?.addEventListener('click', async () => {
    stopped = true;
    await stopCamera();
    navigate('/admin');
  });

  app.querySelector('#o3-torch')?.addEventListener('click', async () => {
    if (!scanner || !scanner.isScanning) return;
    try {
      torchOn = !torchOn;
      await scanner.applyVideoConstraints({
        advanced: [{ torch: torchOn } as MediaTrackConstraintSet],
      });
    } catch {
      torchOn = false;
    }
  });

  kodeInput?.addEventListener('input', () => {
    kodeInput.value = kodeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  });

  app.querySelector('#o3-manual-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const code6 = kodeInput?.value.trim().toUpperCase() ?? '';
    if (!/^[A-Z0-9]{6}$/.test(code6)) {
      showScanError('not_found', 'Member tidak ditemukan', 'Periksa kode atau pindai ulang.');
      return;
    }
    try {
      const member = await apiRequest<MemberSummaryItem>(`/api/members/ZC-${code6}`);
      showMemberFound(member);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        await stopCamera();
        navigate('/admin/masuk', true);
        return;
      }
      showScanError('not_found', 'Member tidak ditemukan', 'Periksa kode atau pindai ulang.');
    }
  });

  const startCamera = () => {
    permCardEl?.classList.add('hidden');
    viewfinderEl?.classList.remove('hidden');
    statusEl?.classList.remove('hidden');
    try {
      scanner = scanner ?? new Html5Qrcode('o3-reader');
      void scanner
        .start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          (decodedText) => {
            void handleDecodedPayload(decodedText);
          },
          () => {
            // Abaikan frame tanpa QR
          }
        )
        .catch(() => {
          viewfinderEl?.classList.add('hidden');
          statusEl?.classList.add('hidden');
          permCardEl?.classList.remove('hidden');
        });
    } catch {
      viewfinderEl?.classList.add('hidden');
      statusEl?.classList.add('hidden');
      permCardEl?.classList.remove('hidden');
    }
  };

  app.querySelector('#o3-perm-retry')?.addEventListener('click', startCamera);
  startCamera();

  return () => {
    stopped = true;
    void stopCamera();
  };
}
