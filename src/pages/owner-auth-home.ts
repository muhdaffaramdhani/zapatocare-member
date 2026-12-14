import { Html5Qrcode } from 'html5-qrcode';
import { ApiClientError, apiRequest } from '../lib/api.js';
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
  app.innerHTML = `
    <main class="min-h-screen px-5 pt-10 pb-28 flex justify-center" style="${ownerPageBgStyle()}">
      <div class="w-full max-w-[390px] space-y-5">
        <div class="h-12 w-1/2 bg-[var(--color-neutral-100)] rounded-[var(--radius-lg)] animate-pulse"></div>
        <div class="h-36 bg-[var(--color-neutral-100)] rounded-[var(--radius-xl)] animate-pulse"></div>
        <div class="grid grid-cols-2 gap-3">
          <div class="h-24 bg-[var(--color-neutral-100)] rounded-[var(--radius-xl)] animate-pulse"></div>
          <div class="h-24 bg-[var(--color-neutral-100)] rounded-[var(--radius-xl)] animate-pulse"></div>
        </div>
      </div>
      ${renderOwnerTabBar('beranda')}
    </main>
  `;
  bindNavButtons(app);

  try {
    const data = await apiRequest<OwnerBerandaResponse>('/api/owner/beranda');

    app.innerHTML = `
      <main class="min-h-screen px-5 pt-10 pb-28 flex justify-center" style="${ownerPageBgStyle()}">
        <div class="w-full max-w-[390px] space-y-5">
          <header class="flex items-center justify-between">
            <div>
              <p class="text-xs font-medium text-[var(--color-neutral-600)]">${escapeHtml(data.tanggal_label)}</p>
              <h1 class="text-2xl font-bold tracking-tight">Beranda</h1>
            </div>
            <button type="button" data-nav="/admin/pengaturan" aria-label="Pengaturan" class="w-10 h-10 rounded-full bg-[var(--color-primary-50)] border border-[var(--color-primary-200)] text-[var(--color-primary-600)] flex items-center justify-center cursor-pointer">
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
        </div>
        ${renderOwnerTabBar('beranda')}
      </main>
    `;

    bindNavButtons(app);
    app.querySelectorAll<HTMLButtonElement>('[data-copy]').forEach((btn) => {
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
  } catch (err) {
    if (err instanceof ApiClientError && err.status === 401) {
      navigate('/admin/masuk', true);
      return;
    }
    app.innerHTML = `<main class="p-6 text-center text-sm text-[var(--color-danger-600)]">Gagal memuat beranda.</main>`;
  }
}

/**
 * O3 Pemindai QR (Html5Qrcode + Input Manual ZC-)
 */
export function renderOwnerScan(app: HTMLElement): () => void {
  let scanner: Html5Qrcode | null = null;
  let stopped = false;
  let busy = false;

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
    <main class="min-h-screen bg-[var(--color-neutral-900)] text-white px-5 pt-10 pb-8 flex flex-col justify-between items-center">
      <div class="w-full max-w-[390px] flex items-center justify-between">
        <button id="o3-back" type="button" class="w-11 h-11 rounded-full bg-white/15 border border-white/25 flex items-center justify-center cursor-pointer" aria-label="Kembali">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg>
        </button>
        <h1 class="text-base font-semibold">Pindai QR</h1>
        <div class="w-11"></div>
      </div>

      <div class="w-full max-w-[390px] space-y-4 my-4">
        <div class="relative mx-auto w-[280px] h-[280px] rounded-[var(--radius-xl)] overflow-hidden bg-black/60 border border-white/20 flex items-center justify-center">
          <div id="o3-reader" class="w-full h-full"></div>
          <div class="pointer-events-none absolute inset-4 border-2 border-white/40 rounded-[var(--radius-lg)]"></div>
        </div>
        <p id="o3-cam-status" class="text-center text-xs text-white/75">
          Arahkan kamera ke QR di kartu member
        </p>

        <div id="o3-result" class="hidden"></div>
      </div>

      <form id="o3-manual-form" class="w-full max-w-[390px] bg-white/10 border border-white/20 rounded-[var(--radius-xl)] p-4 space-y-3">
        <label for="o3-manual-kode" class="block text-xs font-semibold text-white/85">Atau masukkan kode member manual</label>
        <div class="flex gap-2">
          <div class="flex-1 flex items-center h-11 rounded-[var(--radius-md)] bg-white text-[var(--color-neutral-900)] px-3 gap-2">
            <span class="text-xs font-semibold text-[var(--color-neutral-500)]">ZC-</span>
            <input id="o3-manual-kode" type="text" maxlength="6" placeholder="8F3K2Q" class="w-full bg-transparent font-mono-tabular font-bold text-sm uppercase outline-none" />
          </div>
          <button type="submit" class="btn-pill btn-primary !min-h-[44px]">Cari</button>
        </div>
      </form>
    </main>
  `;

  const statusEl = app.querySelector<HTMLElement>('#o3-cam-status');
  const resultEl = app.querySelector<HTMLElement>('#o3-result');
  const kodeInput = app.querySelector<HTMLInputElement>('#o3-manual-kode');

  const showMemberFound = (m: MemberSummaryItem) => {
    if (!resultEl) return;
    resultEl.className = 'card-surface text-[var(--color-neutral-900)] p-4 space-y-3';
    resultEl.innerHTML = `
      <div class="flex items-center justify-between">
        <div>
          <div class="text-base font-bold">${escapeHtml(m.nama)}</div>
          <div class="text-xs font-mono-tabular text-[var(--color-neutral-500)]">${escapeHtml(m.kode)} · ${formatPoin(m.poin_aktif)}</div>
        </div>
        <span class="badge-pill ${m.status === 'aktif' ? 'bg-[var(--color-success-100)] text-[var(--color-success-700)]' : 'bg-[var(--color-danger-100)] text-[var(--color-danger-600)]'}">${m.status}</span>
      </div>
      <div class="flex gap-2">
        <button id="o3-go-tx" type="button" class="btn-pill btn-primary flex-1">Catat Transaksi</button>
        <button id="o3-go-detail" type="button" class="btn-pill btn-ghost">Detail</button>
      </div>
    `;
    resultEl.querySelector('#o3-go-tx')?.addEventListener('click', async () => {
      await stopCamera();
      navigate(`/admin/transaksi/${encodeURIComponent(m.kode)}`);
    });
    resultEl.querySelector('#o3-go-detail')?.addEventListener('click', async () => {
      await stopCamera();
      navigate(`/admin/member/${encodeURIComponent(m.kode)}`);
    });
  };

  const showScanError = (title: string, desc: string) => {
    if (!resultEl) return;
    resultEl.className = 'rounded-[var(--radius-xl)] bg-[var(--color-danger-100)] text-[var(--color-danger-600)] p-4 space-y-2';
    resultEl.innerHTML = `
      <div class="text-sm font-semibold">${escapeHtml(title)}</div>
      <p class="text-xs">${escapeHtml(desc)}</p>
      <button id="o3-retry" type="button" class="btn-pill bg-white text-[var(--color-danger-600)] !min-h-[36px] text-xs">Pindai Ulang</button>
    `;
    resultEl.querySelector('#o3-retry')?.addEventListener('click', () => {
      resultEl.className = 'hidden';
      busy = false;
    });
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
        'QR Tidak Valid',
        err instanceof Error ? err.message : 'QR tidak dikenali atau sudah kedaluwarsa.'
      );
    }
  };

  app.querySelector('#o3-back')?.addEventListener('click', async () => {
    stopped = true;
    await stopCamera();
    navigate('/admin');
  });

  kodeInput?.addEventListener('input', () => {
    kodeInput.value = kodeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  });

  app.querySelector('#o3-manual-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const code6 = kodeInput?.value.trim().toUpperCase() ?? '';
    if (!/^[A-Z0-9]{6}$/.test(code6)) {
      showScanError('Kode Tidak Valid', 'Masukkan 6 karakter kode member setelah ZC-.');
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
      showScanError('Member Tidak Ditemukan', `Kode ZC-${code6} tidak terdaftar.`);
    }
  });

  try {
    scanner = new Html5Qrcode('o3-reader');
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
        if (statusEl) {
          statusEl.textContent = 'Kamera tidak tersedia atau izin ditolak. Gunakan input manual di bawah.';
        }
      });
  } catch {
    if (statusEl) {
      statusEl.textContent = 'Kamera tidak tersedia. Gunakan input manual di bawah.';
    }
  }

  return () => {
    stopped = true;
    void stopCamera();
  };
}
