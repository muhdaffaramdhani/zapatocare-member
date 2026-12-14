import QRCode from 'qrcode';
import { ApiClientError, apiRequest } from '../lib/api.js';
import { downloadPrintableCardPng } from '../lib/print-card.js';
import { navigate } from '../lib/router.js';
import { formatPoin, formatRupiah, formatTanggal } from '../shared/format.js';
import type { CaraKartuFisik, JenisKartuFisik, MetodePembayaran } from '../shared/types.js';
import {
  type MemberDetailResponse,
  type MemberSummaryItem,
  type OwnerSettingsResponse,
  type PengingatResponse,
  type TransaksiPreviewResponse,
  type TransaksiReceiptResponse,
  labelJenisKartu,
} from '../components/owner-ui.js';
import {
  bindNavButtons,
  escapeHtml,
  renderCustomSelectHtml,
  renderLogoLockup,
  renderPinBoxesHtml,
  syncSegmentedThumb,
  wireCustomSelects,
  wirePinBoxes,
} from '../components/ui.js';
import { renderFlippableMemberCard, wireFlippableMemberCard } from '../components/flip-card.js';

interface OwnerDashboardResponse {
  tanggal_hari_ini: string;
  tanggal_label: string;
  kpi: {
    omzet_bulan_ini: number;
    transaksi_bulan_ini: number;
    member_aktif: number;
    poin_beredar: number;
    perlu_diingatkan: number;
  };
  grafik_mingguan: Array<{
    label: string;
    transaksi: number;
    omzet: number;
  }>;
  pengingat_teratas: Array<{
    kode: string;
    nama: string;
    poin_aktif: number;
    hari_sejak_order: number | null;
    pesan: string;
  }>;
  aktivitas_terbaru: Array<{
    id: string;
    kode: string;
    nama: string;
    tanggal: string;
    nominal: number;
    metode: MetodePembayaran;
    poin_didapat: number;
  }>;
}

function showDesktopToast(text: string): void {
  document.getElementById('zc-desktop-toast')?.remove();
  const toast = document.createElement('div');
  toast.id = 'zc-desktop-toast';
  toast.className =
    'fixed top-5 left-1/2 -translate-x-1/2 z-[100] bg-[var(--color-neutral-900)] text-white px-4 py-2 rounded-full text-xs font-semibold shadow-xl flex items-center gap-2 transition-opacity duration-200';
  toast.innerHTML = `<svg viewBox="0 0 24 24" class="w-3.5 h-3.5 text-emerald-400 shrink-0" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg><span>${escapeHtml(text)}</span>`;
  document.body.appendChild(toast);
  setTimeout(() => {
    toast.classList.add('opacity-0');
    setTimeout(() => toast.remove(), 200);
  }, 2000);
}

function renderDesktopShell(
  active: 'dashboard' | 'member' | 'pengingat' | 'pengaturan',
  title: string,
  contentHtml: string,
  actionHtml = ''
): string {
  const navItem = (
    id: 'dashboard' | 'member' | 'pengingat' | 'pengaturan',
    label: string,
    path: string,
    icon: string
  ) => {
    const isActive = active === id;
    return `
      <button
        type="button"
        data-nav="${path}"
        class="w-full min-h-[44px] px-4 rounded-[var(--radius-full)] flex items-center gap-3 text-sm font-semibold transition-colors cursor-pointer ${
          isActive
            ? 'bg-[var(--color-primary-50)] text-[var(--color-primary-600)]'
            : 'text-[var(--color-neutral-600)] hover:bg-[var(--color-neutral-50)] hover:text-[var(--color-neutral-900)]'
        }"
      >
        ${icon}
        <span>${label}</span>
      </button>
    `;
  };

  return `
    <div class="min-h-screen flex bg-[var(--color-neutral-25)]">
      <aside class="w-[264px] shrink-0 bg-white border-r border-[var(--color-neutral-100)] flex flex-col justify-between p-5 sticky top-0 h-screen">
        <div class="space-y-6">
          <div class="px-1">${renderLogoLockup('Admin Dashboard')}</div>
          <nav class="space-y-1.5" aria-label="Sidebar Admin">
            ${navItem(
              'dashboard',
              'Dashboard',
              '/admin',
              `<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>`
            )}
            ${navItem(
              'member',
              'Daftar Member',
              '/admin/member',
              `<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2 20c1.2-3.5 12.8-3.5 14 0"/><circle cx="17" cy="9" r="2.5"/><path d="M16 20c.8-2.2 4.8-2.2 6 0"/></svg>`
            )}
            ${navItem(
              'pengingat',
              'Pengingat',
              '/admin/pengingat',
              `<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M18 8a6 6 0 1 0-12 0c0 7-3 7-3 7h18s-3 0-3-7"/><path d="M10 19a2 2 0 0 0 4 0"/></svg>`
            )}
            ${navItem(
              'pengaturan',
              'Pengaturan',
              '/admin/pengaturan',
              `<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`
            )}
          </nav>
        </div>

        <button id="d-logout-btn" type="button" class="btn-pill w-full justify-start px-4 text-[var(--color-danger-600)] bg-[var(--color-danger-100)]/40 hover:bg-[var(--color-danger-100)] border border-[var(--color-danger-600)]/25 hover:border-[var(--color-danger-600)]/45 transition-all">
          <svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
          <span>Keluar Admin</span>
        </button>
      </aside>

      <div class="flex-1 min-w-0 flex flex-col">
        <header class="h-[72px] glass-blur border-b border-[var(--color-neutral-100)] px-8 flex items-center justify-between sticky top-0 z-20">
          <h1 class="text-xl font-bold tracking-tight">${escapeHtml(title)}</h1>
          <div class="flex items-center gap-3">
            ${actionHtml}
            <button type="button" data-nav="/admin/pengaturan" title="Pengaturan Admin" class="inline-flex items-center gap-2.5 pl-3.5 pr-1.5 py-1 rounded-full bg-[var(--color-neutral-25)] hover:bg-[var(--color-primary-50)] border border-[var(--color-neutral-100)] hover:border-[var(--color-primary-200)] transition-colors cursor-pointer">
              <span class="text-xs font-semibold text-[var(--color-neutral-700,#3f3f46)]">Admin</span>
              <div class="w-8 h-8 rounded-full bg-[var(--color-primary-50)] border border-[var(--color-primary-100)] text-[var(--color-primary-600)] flex items-center justify-center">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 20c1.6-4 14.4-4 16 0"/></svg>
              </div>
            </button>
          </div>
        </header>

        <main class="p-8 max-w-[1180px] w-full space-y-6">
          ${contentHtml}
        </main>
      </div>
    </div>
  `;
}

function bindShellLogout(app: HTMLElement): void {
  bindNavButtons(app);
  app.querySelector('#d-logout-btn')?.addEventListener('click', () => {
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-6';
    modal.innerHTML = `
      <div class="card-surface p-7 w-[380px] max-w-full space-y-4 shadow-2xl">
        <div class="w-11 h-11 rounded-full bg-[var(--color-danger-100)] text-[var(--color-danger-600)] flex items-center justify-center">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
        </div>
        <div class="space-y-1">
          <h3 class="text-base font-bold">Keluar dari Dashboard Admin?</h3>
          <p class="text-xs text-[var(--color-neutral-500)] leading-relaxed">Sesi admin Anda akan diakhiri dan Anda perlu memasukkan PIN 6 digit lagi untuk masuk.</p>
        </div>
        <div class="flex gap-2.5 pt-1">
          <button id="d-lo-cancel" type="button" class="btn-pill btn-ghost flex-1">Batal</button>
          <button id="d-lo-confirm" type="button" class="btn-pill btn-danger flex-1 font-semibold">Ya, Keluar</button>
        </div>
      </div>
    `;
    app.appendChild(modal);
    modal.querySelector('#d-lo-cancel')?.addEventListener('click', () => modal.remove());
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.remove();
    });
    modal.querySelector('#d-lo-confirm')?.addEventListener('click', async () => {
      await apiRequest('/api/owner/keluar', { method: 'POST' });
      modal.remove();
      navigate('/admin/masuk', true);
    });
  });
}

/**
 * D0 Masuk Admin (Split 2 Panel Modern & Berlapis)
 */
export function renderDesktopLogin(app: HTMLElement): void {
  app.innerHTML = `
    <div
      class="min-h-screen flex items-center justify-center p-8"
      style="background: radial-gradient(circle at 85% 12%, rgba(199, 221, 243, 0.7) 0%, rgba(250, 251, 252, 0) 45%), radial-gradient(circle at 12% 88%, rgba(229, 238, 249, 0.85) 0%, rgba(242, 242, 247, 1) 60%);"
    >
      <div class="w-full max-w-[1040px] bg-white rounded-[32px] p-4 grid grid-cols-12 gap-4 shadow-[0_24px_60px_-15px_rgba(0,56,111,0.18)] border border-[var(--color-neutral-100)]">
        <!-- Panel Merek Kiri -->
        <section
          class="col-span-6 rounded-[24px] p-10 flex flex-col justify-between text-white relative overflow-hidden min-h-[600px]"
          style="background: linear-gradient(145deg, var(--color-primary-700) 0%, var(--color-primary-500) 65%, #2584eb 100%);"
        >
          <div class="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-white/10 blur-2xl pointer-events-none"></div>
          <div class="absolute -bottom-24 -left-16 w-80 h-80 rounded-full bg-[var(--color-primary-800)]/40 blur-2xl pointer-events-none"></div>
          <div class="absolute inset-0 opacity-20 bg-cover bg-center pointer-events-none" style="background-image: url('/assets/card-bg.png');"></div>

          <div class="relative z-10 space-y-4">
            <span class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 backdrop-blur-xs text-xs font-semibold tracking-wide">
              <span class="w-2 h-2 rounded-full bg-emerald-300"></span>
              Platform Member Digital
            </span>
            <h1 class="text-4xl font-extrabold tracking-tight leading-[1.15]">
              Kelola member &amp; poin lebih rapi.
            </h1>
            <p class="text-sm text-white/85 leading-relaxed max-w-sm">
              Pantau transaksi, saldo poin, dan pengingat pelanggan ZapatoCare dari satu dashboard.
            </p>
          </div>

          <!-- Sorotan Fitur Admin (Tanpa Data Pelanggan / Detail Teknis) -->
          <div class="relative z-10 pt-6">
            <div class="space-y-2.5 max-w-[360px]">
              <div class="rounded-[16px] bg-white/15 backdrop-blur-md border border-white/25 px-4 py-3 flex items-center gap-3 shadow-sm">
                <div class="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                  <svg class="w-4 h-4 text-white" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M4 7V4h3M20 7V4h-3M4 17v3h3M20 17v3h-3"/><path d="M4 12h16"/></svg>
                </div>
                <div>
                  <div class="text-xs font-semibold text-white">Transaksi &amp; Poin Real-time</div>
                  <div class="text-[11px] text-white/75">Hitung potongan Cash/QRIS otomatis.</div>
                </div>
              </div>
              <div class="rounded-[16px] bg-white/15 backdrop-blur-md border border-white/25 px-4 py-3 flex items-center gap-3 shadow-sm">
                <div class="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                  <svg class="w-4 h-4 text-white" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2 20c1.2-3.5 12.8-3.5 14 0"/><circle cx="17" cy="9" r="2.5"/><path d="M16 20c.8-2.2 4.8-2.2 6 0"/></svg>
                </div>
                <div>
                  <div class="text-xs font-semibold text-white">Manajemen Member &amp; Kartu</div>
                  <div class="text-[11px] text-white/75">Kelola saldo poin dan cetak kartu fisik.</div>
                </div>
              </div>
              <div class="rounded-[16px] bg-white/15 backdrop-blur-md border border-white/25 px-4 py-3 flex items-center gap-3 shadow-sm">
                <div class="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                  <svg class="w-4 h-4 text-white" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M18 8a6 6 0 1 0-12 0c0 7-3 7-3 7h18s-3 0-3-7"/><path d="M10 19a2 2 0 0 0 4 0"/></svg>
                </div>
                <div>
                  <div class="text-xs font-semibold text-white">Pengingat Pelanggan</div>
                  <div class="text-[11px] text-white/75">Pantau kunjungan &amp; salin pesan cepat.</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- Panel Form Kanan -->
        <section class="col-span-6 flex items-center justify-center p-10 relative">
          <div class="absolute top-0 right-0 w-56 h-56 rounded-full bg-[var(--color-primary-100)]/60 blur-3xl pointer-events-none"></div>
          <form id="d0-form" class="relative z-10 w-full max-w-[380px] space-y-6">
            <div class="flex justify-center">
              ${renderLogoLockup('Admin Dashboard')}
            </div>

            <div class="text-center space-y-1.5">
              <h2 class="text-2xl font-bold tracking-tight">Selamat Datang</h2>
              <p class="text-sm text-[var(--color-neutral-500)]">Masukkan PIN admin 6 digit untuk membuka dashboard.</p>
            </div>

            <div class="bg-[var(--color-neutral-25)] border border-[var(--color-neutral-100)] rounded-[20px] p-5 space-y-4">
              ${renderPinBoxesHtml('d0-pin', 'PIN Admin (6 digit)')}
              <p id="d0-error" class="hidden text-xs font-medium text-[var(--color-danger-600)]"></p>
            </div>

            <button
              id="d0-submit"
              type="submit"
              class="btn-pill w-full text-white bg-gradient-to-b from-[var(--color-primary-500)] to-[var(--color-primary-600)] shadow-[0_10px_24px_-6px_rgba(0,102,204,0.5)] hover:brightness-105"
            >
              Masuk ke Dashboard
            </button>
          </form>
        </section>
      </div>
    </div>
  `;

  const pinInput = wirePinBoxes(app, 'd0-pin');
  const errEl = app.querySelector<HTMLElement>('#d0-error');
  const btn = app.querySelector<HTMLButtonElement>('#d0-submit');

  app.querySelector('#d0-form')?.addEventListener('submit', async (e) => {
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
      await apiRequest('/api/owner/masuk', { method: 'POST', body: { pin: pinInput.value } });
      navigate('/admin', true);
    } catch (err) {
      errEl.textContent = err instanceof Error ? err.message : 'PIN admin salah.';
      errEl.classList.remove('hidden');
      btn.disabled = false;
      btn.textContent = 'Masuk';
    }
  });
}

/**
 * D1 Dashboard
 */
export async function renderDesktopDashboard(app: HTMLElement): Promise<void> {
  try {
    const data = await apiRequest<OwnerDashboardResponse>('/api/owner/dashboard');
    const maxTx = Math.max(4, ...data.grafik_mingguan.map((g) => g.transaksi));
    const midTx = Math.round(maxTx / 2);

    const content = `
      <section class="grid grid-cols-4 gap-5">
        <div class="card-surface p-5 flex items-start justify-between gap-3">
          <div>
            <p class="text-xs font-medium text-[var(--color-neutral-500)]">Omzet bulan ini</p>
            <p class="text-2xl font-bold font-mono-tabular mt-1.5">${formatRupiah(data.kpi.omzet_bulan_ini)}</p>
          </div>
          <div class="w-11 h-11 rounded-[14px] bg-[var(--color-primary-50)] border border-[var(--color-primary-100)] text-[var(--color-primary-600)] flex items-center justify-center shrink-0">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/></svg>
          </div>
        </div>
        <div class="card-surface p-5 flex items-start justify-between gap-3">
          <div>
            <p class="text-xs font-medium text-[var(--color-neutral-500)]">Transaksi bulan ini</p>
            <p class="text-2xl font-bold font-mono-tabular mt-1.5">${data.kpi.transaksi_bulan_ini}</p>
          </div>
          <div class="w-11 h-11 rounded-[14px] bg-[var(--color-primary-50)] border border-[var(--color-primary-100)] text-[var(--color-primary-600)] flex items-center justify-center shrink-0">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M8 7h8M8 11h8M8 15h5"/></svg>
          </div>
        </div>
        <div class="card-surface p-5 flex items-start justify-between gap-3">
          <div>
            <p class="text-xs font-medium text-[var(--color-neutral-500)]">Member aktif</p>
            <p class="text-2xl font-bold font-mono-tabular mt-1.5">${data.kpi.member_aktif}</p>
          </div>
          <div class="w-11 h-11 rounded-[14px] bg-[var(--color-primary-50)] border border-[var(--color-primary-100)] text-[var(--color-primary-600)] flex items-center justify-center shrink-0">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="9" cy="7" r="3.5"/><path d="M2 21v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2"/><circle cx="17.5" cy="8.5" r="2.5"/><path d="M22 21v-1.5a3.5 3.5 0 0 0-2.5-3.35"/></svg>
          </div>
        </div>
        <div class="card-surface p-5 flex items-start justify-between gap-3">
          <div>
            <p class="text-xs font-medium text-[var(--color-neutral-500)]">Poin beredar</p>
            <p class="text-2xl font-bold font-mono-tabular mt-1.5">${formatPoin(data.kpi.poin_beredar)}</p>
          </div>
          <div class="w-11 h-11 rounded-[14px] bg-[var(--color-primary-50)] border border-[var(--color-primary-100)] text-[var(--color-primary-600)] flex items-center justify-center shrink-0">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="m12 7 1.45 2.95 3.25.47-2.35 2.29.55 3.24L12 14.42l-2.9 1.53.55-3.24-2.35-2.29 3.25-.47Z"/></svg>
          </div>
        </div>
      </section>

      <section class="grid grid-cols-3 gap-6">
        <div class="card-surface p-6 col-span-2 flex flex-col justify-between space-y-5">
          <div class="flex items-start justify-between gap-4">
            <div>
              <h2 class="text-base font-semibold">Transaksi per Minggu</h2>
              <p class="text-xs text-[var(--color-neutral-500)]">Distribusi transaksi &amp; omzet bulan berjalan</p>
            </div>
            <span class="badge-pill bg-[var(--color-neutral-50)] text-[var(--color-neutral-600)]">${escapeHtml(data.tanggal_label)}</span>
          </div>

          <div class="relative h-56 flex gap-3 pt-4">
            <!-- Skala Sumbu Y -->
            <div class="flex flex-col justify-between pb-7 text-[11px] font-mono-tabular text-[var(--color-neutral-500)] text-right w-7 shrink-0">
              <span>${maxTx}</span>
              <span>${midTx}</span>
              <span>0</span>
            </div>

            <!-- Area Grafik + Gridlines -->
            <div class="relative flex-1 flex flex-col justify-end">
              <div class="absolute inset-x-0 top-0 bottom-7 flex flex-col justify-between pointer-events-none">
                <div class="border-b border-dashed border-[var(--color-neutral-200)]"></div>
                <div class="border-b border-dashed border-[var(--color-neutral-200)]"></div>
                <div class="border-b border-[var(--color-neutral-200)]"></div>
              </div>

              <div class="relative z-10 grid grid-cols-4 gap-5 h-full items-end">
                ${data.grafik_mingguan
                  .map((w) => {
                    const pct = w.transaksi === 0 ? 3 : Math.max(10, Math.round((w.transaksi / maxTx) * 100));
                    return `
                      <div class="group flex flex-col items-center h-full justify-end">
                        <div class="relative w-full flex-1 flex items-end justify-center pb-0">
                          <div class="opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none absolute -top-2 bg-[var(--color-neutral-900)] text-white text-[11px] rounded-[8px] px-2.5 py-1 shadow-md whitespace-nowrap z-20">
                            ${w.transaksi} transaksi · ${formatRupiah(w.omzet)}
                          </div>
                          <div
                            class="w-full max-w-[56px] rounded-t-[10px] transition-all duration-200 group-hover:brightness-110 ${
                              w.transaksi === 0
                                ? 'bg-[var(--color-neutral-100)]'
                                : 'bg-gradient-to-t from-[var(--color-primary-600)] to-[#3b8de3] shadow-[0_6px_16px_-4px_rgba(0,102,204,0.35)]'
                            }"
                            style="height: ${pct}%;"
                          ></div>
                        </div>
                        <div class="h-7 flex items-center gap-1.5 pt-2">
                          <span class="text-xs font-medium text-[var(--color-neutral-600)]">${escapeHtml(w.label)}</span>
                          <span class="text-[11px] font-mono-tabular font-semibold text-[var(--color-primary-600)]">(${w.transaksi})</span>
                        </div>
                      </div>
                    `;
                  })
                  .join('')}
              </div>
            </div>
          </div>
        </div>

        <div class="card-surface p-6 space-y-4">
          <div class="flex items-center justify-between">
            <h2 class="text-base font-semibold">Perlu Diingatkan (${data.kpi.perlu_diingatkan})</h2>
            <button type="button" data-nav="/admin/pengingat" class="text-xs font-semibold text-[var(--color-primary-600)] cursor-pointer">Lihat semua</button>
          </div>
          ${
            data.pengingat_teratas.length === 0
              ? `<p class="text-xs text-[var(--color-neutral-500)]">Semua member masih aktif.</p>`
              : `<ul class="divide-y divide-[var(--color-neutral-100)]">
                  ${data.pengingat_teratas
                    .map(
                      (p) => `
                        <li class="py-3 flex items-center justify-between gap-2">
                          <div>
                            <div class="text-sm font-semibold">${escapeHtml(p.nama)}</div>
                            <div class="text-xs text-[var(--color-neutral-500)]">${p.hari_sejak_order ?? 0} hari · ${formatPoin(p.poin_aktif)}</div>
                          </div>
                          <button type="button" data-copy="${escapeHtml(p.pesan)}" class="btn-pill btn-secondary !min-h-[34px] !px-3 text-xs">Salin</button>
                        </li>
                      `
                    )
                    .join('')}
                </ul>`
          }
        </div>
      </section>

      <section class="card-surface p-6 space-y-4">
        <h2 class="text-base font-semibold">Aktivitas Terbaru</h2>
        <table class="w-full text-sm text-left">
          <thead class="text-xs text-[var(--color-neutral-500)] border-b border-[var(--color-neutral-100)]">
            <tr>
              <th class="py-2 font-semibold">Member</th>
              <th class="py-2 font-semibold">Tanggal</th>
              <th class="py-2 font-semibold">Metode</th>
              <th class="py-2 font-semibold text-right">Total Bayar</th>
              <th class="py-2 font-semibold text-right">Poin Baru</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[var(--color-neutral-100)]">
            ${data.aktivitas_terbaru
              .map(
                (tx) => `
                  <tr class="hover:bg-[var(--color-neutral-25)]">
                    <td class="py-3 font-semibold">${escapeHtml(tx.nama)} <span class="text-xs font-mono-tabular text-[var(--color-neutral-500)]">(${escapeHtml(tx.kode)})</span></td>
                    <td class="py-3 text-[var(--color-neutral-600)]">${formatTanggal(tx.tanggal)}</td>
                    <td class="py-3 uppercase text-xs font-semibold">${tx.metode}</td>
                    <td class="py-3 text-right font-mono-tabular font-semibold">${formatRupiah(tx.nominal)}</td>
                    <td class="py-3 text-right text-[var(--color-success-700)] font-semibold">+${tx.poin_didapat} poin</td>
                  </tr>
                `
              )
              .join('')}
          </tbody>
        </table>
      </section>
    `;

    app.innerHTML = renderDesktopShell('dashboard', 'Dashboard', content);
    bindShellLogout(app);

    app.querySelectorAll<HTMLButtonElement>('[data-copy]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const msg = btn.getAttribute('data-copy');
        if (!msg) return;
        await navigator.clipboard.writeText(msg);
        btn.textContent = 'Tersalin!';
        setTimeout(() => {
          btn.textContent = 'Salin';
        }, 1500);
      });
    });
  } catch (err) {
    if (err instanceof ApiClientError && err.status === 401) {
      navigate('/admin/masuk', true);
    }
  }
}

/**
 * D7 Modal Buat Member (Desktop)
 */
function openDesktopCreateMemberModal(app: HTMLElement, onCreated: () => void): void {
  const modal = document.createElement('div');
  modal.className = 'fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-6';
  modal.innerHTML = `
    <div id="d7-box" class="card-surface p-7 w-[460px] max-w-full space-y-4 shadow-2xl">
      <div class="flex items-center justify-between">
        <h2 class="text-lg font-bold text-[var(--color-neutral-900)]">Buat Member</h2>
        <button id="d7-close" type="button" aria-label="Tutup" class="w-8 h-8 rounded-full hover:bg-[var(--color-neutral-100)] text-[var(--color-neutral-500)] flex items-center justify-center cursor-pointer transition-colors">
          <svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
        </button>
      </div>
      <form id="d7-form" class="space-y-4" novalidate>
        <div class="space-y-1.5">
          <label for="d7-nama" class="text-xs font-semibold text-[var(--color-neutral-700)] block">Nama panggilan</label>
          <input id="d7-nama" type="text" maxlength="40" placeholder="Contoh: Rani" class="input-field" required />
          <p id="d7-hint" class="text-[11px] text-[var(--color-neutral-500)]">Cukup nama panggilan. Nomor telepon dan alamat tidak disimpan.</p>
          <p id="d7-err" class="hidden text-[11px] font-medium text-[var(--color-danger-600)]">Nama panggilan wajib diisi.</p>
        </div>

        <div class="rounded-[var(--radius-md)] bg-[var(--color-primary-50)] text-[var(--color-primary-800)] px-3.5 py-2.5 text-xs flex items-center gap-2.5">
          <svg viewBox="0 0 24 24" class="w-4 h-4 shrink-0 text-[var(--color-primary-600)]" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>
          <span>Kode member dibuat otomatis dengan format ZC-XXXXXX.</span>
        </div>

        <div class="flex justify-end gap-2.5 pt-1">
          <button id="d7-cancel" type="button" class="btn-pill btn-ghost px-5">Batal</button>
          <button id="d7-submit" type="submit" class="btn-pill btn-primary px-5 font-semibold" disabled>Buat member</button>
        </div>
      </form>
    </div>
  `;
  app.appendChild(modal);

  const close = () => modal.remove();
  modal.querySelector('#d7-close')?.addEventListener('click', close);
  modal.querySelector('#d7-cancel')?.addEventListener('click', close);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) close();
  });

  const namaInput = modal.querySelector<HTMLInputElement>('#d7-nama');
  const hintEl = modal.querySelector<HTMLElement>('#d7-hint');
  const errEl = modal.querySelector<HTMLElement>('#d7-err');
  const submitBtn = modal.querySelector<HTMLButtonElement>('#d7-submit');
  let touched = false;

  const syncValidation = (showEmptyError = false) => {
    const val = namaInput?.value.trim() ?? '';
    const isEmpty = val.length === 0;
    if (submitBtn) submitBtn.disabled = isEmpty;
    const showErr = isEmpty && (touched || showEmptyError);
    namaInput?.classList.toggle('border-[var(--color-danger-500)]', showErr);
    if (errEl) {
      if (showErr) errEl.textContent = 'Nama panggilan wajib diisi.';
      errEl.classList.toggle('hidden', !showErr);
    }
    hintEl?.classList.toggle('hidden', showErr);
  };

  namaInput?.addEventListener('input', () => {
    touched = true;
    syncValidation();
  });
  namaInput?.addEventListener('blur', () => {
    if (touched) syncValidation(true);
  });
  namaInput?.focus();

  modal.querySelector('#d7-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nama = namaInput?.value.trim() ?? '';
    if (!nama) {
      touched = true;
      syncValidation(true);
      return;
    }
    if (!submitBtn || !errEl) return;
    submitBtn.disabled = true;
    submitBtn.textContent = 'Membuat...';

    try {
      const created = await apiRequest<{ kode: string; nama: string; link_kartu: string; qr: string }>(
        '/api/members',
        { method: 'POST', body: { nama } }
      );
      const qrDataUrl = await QRCode.toDataURL(created.qr, { width: 200, margin: 1 });
      const fullLink = `${window.location.origin}${created.link_kartu}`;
      const displayLink = `${window.location.host}${created.link_kartu}`;

      const box = modal.querySelector<HTMLElement>('#d7-box')!;
      box.className = 'card-surface p-7 w-[500px] max-w-full space-y-5 shadow-2xl';
      box.innerHTML = `
        <div class="text-center space-y-2">
          <div class="w-13 h-13 mx-auto rounded-full bg-[var(--color-primary-600)] text-white flex items-center justify-center shadow-md">
            <svg viewBox="0 0 24 24" class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
          </div>
          <h2 class="text-lg font-bold text-[var(--color-neutral-900)]">Member dibuat</h2>
          <p class="text-xs text-[var(--color-neutral-500)]">Bagikan kartu dan link ini ke pelanggan.</p>
        </div>

        <div class="member-card-hero aspect-[856/540] p-5 flex flex-col justify-between">
          <div class="relative z-10 flex items-center justify-between">
            <div class="flex items-center gap-2">
              <img src="/assets/logo.png" alt="ZapatoCare" class="w-6 h-6 rounded-full bg-white p-0.5" />
              <span class="text-[11px] font-bold tracking-wider text-white/95 uppercase">ZAPATOCARE</span>
            </div>
            <span class="px-2.5 py-0.5 rounded-full text-[10px] font-semibold tracking-wider bg-white/15 border border-white/25 text-white uppercase">MEMBER</span>
          </div>
          <div class="relative z-10 flex items-end justify-between gap-3">
            <div class="space-y-2">
              <div>
                <div class="text-lg font-bold leading-tight text-white">${escapeHtml(created.nama)}</div>
                <div class="text-xs font-mono-tabular text-white/80 tracking-wider mt-0.5">${escapeHtml(created.kode)}</div>
              </div>
              <div>
                <div class="text-[10px] font-semibold tracking-wider text-white/75 uppercase">POIN AKTIF</div>
                <div class="text-2xl font-bold font-mono-tabular leading-none mt-0.5">0 <span class="text-xs font-medium text-white/85">poin</span></div>
              </div>
            </div>
            <img src="${qrDataUrl}" alt="QR" class="w-20 h-20 rounded-[var(--radius-md)] bg-white p-1.5 shadow-md shrink-0" />
          </div>
        </div>

        <div class="space-y-1.5">
          <label class="text-xs font-semibold text-[var(--color-neutral-700)] block">Link kartu pelanggan</label>
          <div class="rounded-[var(--radius-md)] bg-[var(--color-neutral-50)] border border-[var(--color-neutral-100)] px-3.5 py-2.5 text-xs font-mono-tabular text-[var(--color-neutral-800)] truncate">
            ${escapeHtml(displayLink)}
          </div>
          <p class="text-[11px] text-[var(--color-neutral-500)]">Pelanggan membuat PIN saat pertama kali membuka link ini.</p>
        </div>

        <div class="flex items-center justify-center gap-2.5 pt-1">
          <button id="d7-copy" type="button" class="btn-pill btn-primary px-4 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0">
            <svg viewBox="0 0 24 24" class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
            <span>Salin link</span>
          </button>
          <button id="d7-dl" type="button" class="btn-pill btn-ghost px-4 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0">
            <svg viewBox="0 0 24 24" class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            Unduh gambar kartu
          </button>
          <button id="d7-done" type="button" class="px-3 py-2 text-xs font-semibold text-[var(--color-primary-600)] hover:underline cursor-pointer whitespace-nowrap shrink-0">Selesai</button>
        </div>
      `;

      box.querySelector('#d7-copy')?.addEventListener('click', async (ev) => {
        await navigator.clipboard.writeText(fullLink);
        const btnEl = ev.currentTarget as HTMLButtonElement;
        const span = btnEl.querySelector('span');
        if (span) span.textContent = 'Link disalin';
        setTimeout(() => {
          if (span) span.textContent = 'Salin link';
        }, 1800);
      });
      box.querySelector('#d7-dl')?.addEventListener('click', () => {
        void downloadPrintableCardPng({
          kode: created.kode,
          nama: created.nama,
          qrPayload: created.qr,
          orientation: 'horizontal',
        });
      });
      box.querySelector('#d7-done')?.addEventListener('click', () => {
        close();
        onCreated();
      });
    } catch (err) {
      errEl.textContent = err instanceof Error ? err.message : 'Gagal membuat member.';
      errEl.classList.remove('hidden');
      hintEl?.classList.add('hidden');
      submitBtn.disabled = false;
      submitBtn.textContent = 'Buat member';
    }
  });
}

/**
 * D2 Daftar Member (DataTable)
 */
export async function renderDesktopMembers(app: HTMLElement): Promise<void> {
  let q = '';
  let filter: 'semua' | 'perlu' = 'semua';
  let halaman = 1;
  let totalHalaman = 1;

  const loadRows = async () => {
    try {
      const res = await apiRequest<{
        items: MemberSummaryItem[];
        total: number;
        halaman: number;
        total_halaman: number;
      }>(`/api/members?q=${encodeURIComponent(q)}&filter=${filter}&halaman=${halaman}`);
      halaman = res.halaman;
      totalHalaman = res.total_halaman;

      const tbody = app.querySelector('#d2-tbody');
      const pageInfo = app.querySelector('#d2-page-info');
      const pagesWrap = app.querySelector('#d2-pages');

      if (pageInfo) {
        const startItem = res.total === 0 ? 0 : (halaman - 1) * 20 + 1;
        const endItem = Math.min(res.total, (halaman - 1) * 20 + res.items.length);
        pageInfo.textContent = `Menampilkan ${startItem}–${endItem} dari ${res.total}`;
      }

      if (pagesWrap) {
        const pageButtons = Array.from({ length: totalHalaman }, (_, idx) => {
          const p = idx + 1;
          const active = p === halaman;
          return `<button type="button" data-page="${p}" class="w-8 h-8 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
            active
              ? 'bg-[var(--color-primary-500)] text-white shadow-xs'
              : 'bg-[var(--color-neutral-50)] text-[var(--color-neutral-600)] hover:bg-[var(--color-neutral-100)]'
          }">${p}</button>`;
        }).join('');

        pagesWrap.innerHTML = `
          <button id="d2-prev" type="button" class="w-8 h-8 rounded-full bg-[var(--color-neutral-50)] hover:bg-[var(--color-neutral-100)] disabled:opacity-40 flex items-center justify-center cursor-pointer" ${halaman <= 1 ? 'disabled' : ''} aria-label="Sebelumnya">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg>
          </button>
          ${pageButtons}
          <button id="d2-next" type="button" class="w-8 h-8 rounded-full bg-[var(--color-neutral-50)] hover:bg-[var(--color-neutral-100)] disabled:opacity-40 flex items-center justify-center cursor-pointer" ${halaman >= totalHalaman ? 'disabled' : ''} aria-label="Berikutnya">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg>
          </button>
        `;

        pagesWrap.querySelector('#d2-prev')?.addEventListener('click', () => {
          if (halaman > 1) {
            halaman -= 1;
            void loadRows();
          }
        });
        pagesWrap.querySelector('#d2-next')?.addEventListener('click', () => {
          if (halaman < totalHalaman) {
            halaman += 1;
            void loadRows();
          }
        });
        pagesWrap.querySelectorAll<HTMLButtonElement>('[data-page]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const target = Number(btn.getAttribute('data-page'));
            if (target && target !== halaman) {
              halaman = target;
              void loadRows();
            }
          });
        });
      }

      if (!tbody) return;

      if (res.items.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" class="py-10 text-center text-sm text-[var(--color-neutral-500)]">Member tidak ditemukan.</td></tr>`;
        return;
      }

      tbody.innerHTML = res.items
        .map(
          (m) => `
            <tr class="hover:bg-[var(--color-neutral-25)] transition-colors">
              <td class="py-3.5">
                <div class="flex items-center gap-3">
                  <div class="w-9 h-9 rounded-full bg-gradient-to-br from-[#7eb5ec] to-[var(--color-primary-500)] text-white font-semibold text-sm flex items-center justify-center shrink-0">
                    ${escapeHtml(m.nama.charAt(0).toUpperCase())}
                  </div>
                  <div class="leading-tight">
                    <div class="font-semibold text-[var(--color-neutral-900)]">${escapeHtml(m.nama)}</div>
                    <div class="font-mono-tabular text-xs text-[var(--color-neutral-500)]">${escapeHtml(m.kode)}</div>
                  </div>
                </div>
              </td>
              <td class="py-3.5">
                <span class="badge-pill ${m.status === 'aktif' ? 'bg-[var(--color-success-100)] text-[var(--color-success-700)]' : 'bg-[var(--color-neutral-100)] text-[var(--color-neutral-600)]'}">
                  <span class="w-1.5 h-1.5 rounded-full ${m.status === 'aktif' ? 'bg-[var(--color-success-700)]' : 'bg-[var(--color-neutral-500)]'}"></span>
                  ${m.status === 'aktif' ? 'Aktif' : 'Nonaktif'}
                </span>
              </td>
              <td class="py-3.5 font-mono-tabular font-semibold text-[var(--color-amber-700)]">${formatPoin(m.poin_aktif)}</td>
              <td class="py-3.5 text-xs text-[var(--color-neutral-600)]">${m.order_terakhir ? formatTanggal(m.order_terakhir) : 'Belum pernah'}</td>
              <td class="py-3.5 text-xs font-mono-tabular text-[var(--color-neutral-600)]">
                ${m.hari_sejak_order === null ? '−' : `${m.hari_sejak_order} hari`}
              </td>
              <td class="py-3.5 text-right">
                <button type="button" data-nav="/admin/member/${escapeHtml(m.kode)}" class="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-primary-600)] hover:text-[var(--color-primary-800)] min-h-[34px] px-2 cursor-pointer">
                  <span>Lihat detail</span>
                  <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg>
                </button>
              </td>
            </tr>
          `
        )
        .join('');
      bindNavButtons(app);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        navigate('/admin/masuk', true);
      }
    }
  };

  const content = `
    <div class="flex items-center justify-between gap-4">
      <div class="flex items-center gap-3">
        <div class="segmented-control">
          <span id="d2-seg-thumb" class="segmented-thumb"></span>
          <button type="button" data-filter="semua" class="segmented-item is-active">Semua</button>
          <button type="button" data-filter="perlu" class="segmented-item">Perlu diingatkan</button>
        </div>

        <div class="relative w-72">
          <svg class="w-4 h-4 text-[var(--color-neutral-400,#a1a1aa)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
          <input
            id="d2-search"
            type="search"
            placeholder="Cari nama atau kode member"
            class="w-full h-[42px] pl-10 pr-4 rounded-full bg-white border border-[var(--color-neutral-200)] text-sm text-[var(--color-neutral-900)] placeholder:text-[var(--color-neutral-400,#a1a1aa)] shadow-xs outline-none focus:border-[var(--color-primary-500)] focus:ring-2 focus:ring-[var(--color-primary-100)] transition-all"
          />
        </div>
      </div>

      <button id="d2-new-btn" type="button" class="btn-pill btn-primary !min-h-[42px]">+ Buat member</button>
    </div>

    <div class="card-surface overflow-hidden">
      <table class="w-full text-sm text-left">
        <thead class="bg-[var(--color-neutral-25)] text-[11px] uppercase tracking-wider text-[var(--color-neutral-500)] border-b border-[var(--color-neutral-100)]">
          <tr>
            <th class="px-5 py-3.5 font-semibold">Member</th>
            <th class="px-5 py-3.5 font-semibold">Status</th>
            <th class="px-5 py-3.5 font-semibold">Poin Aktif</th>
            <th class="px-5 py-3.5 font-semibold">Order Terakhir</th>
            <th class="px-5 py-3.5 font-semibold">Hari Sejak Order</th>
            <th class="px-5 py-3.5 font-semibold text-right">Aksi</th>
          </tr>
        </thead>
        <tbody id="d2-tbody" class="divide-y divide-[var(--color-neutral-100)] [&>tr>td]:px-5">
          <tr><td colspan="6" class="py-10 text-center text-sm text-[var(--color-neutral-500)]">Memuat...</td></tr>
        </tbody>
      </table>
      <div class="px-5 py-3.5 border-t border-[var(--color-neutral-100)] bg-[var(--color-neutral-25)] flex items-center justify-between text-xs text-[var(--color-neutral-600)]">
        <span id="d2-page-info" class="font-medium">Memuat...</span>
        <div id="d2-pages" class="flex items-center gap-1.5"></div>
      </div>
    </div>
  `;

  app.innerHTML = renderDesktopShell('member', 'Member', content);
  bindShellLogout(app);
  requestAnimationFrame(() => syncSegmentedThumb(app, '#d2-seg-thumb'));

  app.querySelector('#d2-new-btn')?.addEventListener('click', () => {
    openDesktopCreateMemberModal(app, () => void loadRows());
  });

  let timer: ReturnType<typeof setTimeout> | null = null;
  app.querySelector<HTMLInputElement>('#d2-search')?.addEventListener('input', (e) => {
    q = (e.target as HTMLInputElement).value;
    halaman = 1;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void loadRows(), 250);
  });

  app.querySelectorAll<HTMLElement>('[data-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const f = btn.getAttribute('data-filter');
      if (f === 'semua' || f === 'perlu') {
        filter = f;
        halaman = 1;
        app.querySelectorAll('[data-filter]').forEach((b) => b.classList.toggle('is-active', b === btn));
        syncSegmentedThumb(app, '#d2-seg-thumb');
        void loadRows();
      }
    });
  });

  await loadRows();
}

/**
 * D3 Detail Member (+ D4 SideSheet Catat Transaksi 480px)
 */
export async function renderDesktopMemberDetail(
  app: HTMLElement,
  kode: string,
  openTransaksiSheet = false
): Promise<void> {
  try {
    const data = await apiRequest<MemberDetailResponse>(`/api/members/${encodeURIComponent(kode)}`);
    const qrDataUrl = await QRCode.toDataURL(data.qr, { width: 200, margin: 1 });
    const isAktif = data.status === 'aktif';
    const latestKartu = data.kartu_fisik[0];
    const kartuLabelStatus = latestKartu
      ? `${labelJenisKartu(latestKartu.jenis)} · ${
          latestKartu.status === 'dipesan'
            ? 'Dipesan'
            : latestKartu.status === 'diserahkan'
              ? 'Diserahkan'
              : 'Hilang'
        }`
      : 'Belum ada';

    interface HistoryDisplayRow {
      kind: 'transaksi' | 'pakai_poin';
      tanggal: string;
      metode: string;
      nominalText: string;
      poinText: string;
      hangusText: string;
    }

    const allRows: HistoryDisplayRow[] = [];
    for (const tx of data.riwayat) {
      allRows.push({
        kind: 'transaksi',
        tanggal: formatTanggal(tx.tanggal),
        metode: tx.metode === 'qris' ? 'QRIS' : 'Cash',
        nominalText: formatRupiah(tx.nominal),
        poinText: `+${tx.poin_didapat} poin`,
        hangusText: formatTanggal(tx.tanggal_hangus),
      });
      if (tx.potongan_rupiah > 0) {
        const poinDipakai = Math.round(tx.potongan_rupiah / 50);
        allRows.push({
          kind: 'pakai_poin',
          tanggal: formatTanggal(tx.tanggal),
          metode: '—',
          nominalText: `−${formatRupiah(tx.potongan_rupiah)}`,
          poinText: `−${poinDipakai} poin`,
          hangusText: '—',
        });
      }
    }

    const renderHistoryRows = (tab: 'all' | 'transaksi' | 'pakai_poin'): string => {
      const filtered =
        tab === 'all' ? allRows : allRows.filter((r) => r.kind === tab);
      if (filtered.length === 0) {
        return `<tr><td colspan="6" class="py-8 text-center text-xs text-[var(--color-neutral-500)]">Belum ada riwayat pada kategori ini.</td></tr>`;
      }
      return filtered
        .map((r) => {
          const jenisBadge =
            r.kind === 'transaksi'
              ? `<span class="inline-flex items-center gap-2 font-medium text-[var(--color-neutral-900)]">
                  <span class="w-6 h-6 rounded-md bg-[var(--color-primary-50)] text-[var(--color-primary-600)] flex items-center justify-center shrink-0">
                    <svg viewBox="0 0 24 24" class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/></svg>
                  </span>
                  Transaksi
                </span>`
              : `<span class="inline-flex items-center gap-2 font-medium text-[var(--color-neutral-900)]">
                  <span class="w-6 h-6 rounded-md bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                    <svg viewBox="0 0 24 24" class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"/></svg>
                  </span>
                  Pakai poin
                </span>`;
          const poinClass =
            r.kind === 'transaksi'
              ? 'text-[var(--color-success-700)] font-semibold'
              : 'text-[var(--color-danger-600)] font-semibold';
          return `
            <tr class="hover:bg-[var(--color-neutral-50)]/70 transition-colors">
              <td class="py-3 pl-4 pr-3 text-xs text-[var(--color-neutral-600)] whitespace-nowrap">${r.tanggal}</td>
              <td class="py-3 px-3 text-xs whitespace-nowrap">${jenisBadge}</td>
              <td class="py-3 px-3 text-xs text-[var(--color-neutral-600)]">${r.metode}</td>
              <td class="py-3 px-3 text-xs font-mono-tabular font-semibold text-[var(--color-neutral-900)] whitespace-nowrap">${r.nominalText}</td>
              <td class="py-3 px-3 text-xs font-mono-tabular whitespace-nowrap ${poinClass}">${r.poinText}</td>
              <td class="py-3 pl-3 pr-4 text-xs text-[var(--color-neutral-500)] whitespace-nowrap">${r.hangusText}</td>
            </tr>
          `;
        })
        .join('');
    };

    const content = `
      <div class="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-6 items-start">
        <div class="space-y-4">
          ${renderFlippableMemberCard({
            idPrefix: 'd3',
            nama: data.nama,
            kode: data.kode,
            poinAktif: data.poin_aktif,
            qrDataUrl,
            dibuatPada: data.dibuat_pada,
            transactions: data.riwayat.map((tx) => ({
              tanggal: tx.tanggal,
              poin_didapat: tx.poin_didapat,
            })),
          })}

          <div class="card-surface p-5 space-y-3.5 relative">
            <div class="flex items-center justify-between">
              <h2 class="text-sm font-bold text-[var(--color-neutral-900)]">Informasi</h2>
              <div class="relative">
                <button
                  id="d3-more-btn"
                  type="button"
                  aria-label="Opsi lainnya"
                  class="w-7 h-7 rounded-full hover:bg-[var(--color-neutral-100)] text-[var(--color-neutral-500)] hover:text-[var(--color-neutral-900)] flex items-center justify-center transition-colors cursor-pointer"
                >
                  <svg viewBox="0 0 24 24" class="w-4 h-4" fill="currentColor"><circle cx="5" cy="12" r="1.75"/><circle cx="12" cy="12" r="1.75"/><circle cx="19" cy="12" r="1.75"/></svg>
                </button>
                <div
                  id="d3-more-menu"
                  class="hidden absolute right-0 top-full mt-1.5 w-48 rounded-[var(--radius-lg)] bg-white border border-[var(--color-neutral-200)] shadow-lg py-1.5 z-30 text-xs"
                >
                  <button id="d3-dl-horiz" type="button" class="w-full px-3.5 py-2 text-left text-[var(--color-neutral-800)] hover:bg-[var(--color-neutral-50)] flex items-center gap-2.5 font-medium cursor-pointer">
                    <svg viewBox="0 0 24 24" class="w-3.5 h-3.5 text-[var(--color-neutral-500)]" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
                    Cetak Kartu
                  </button>
                  <button id="d3-open-edit" type="button" class="w-full px-3.5 py-2 text-left text-[var(--color-neutral-800)] hover:bg-[var(--color-neutral-50)] flex items-center gap-2.5 font-medium cursor-pointer">
                    <svg viewBox="0 0 24 24" class="w-3.5 h-3.5 text-[var(--color-neutral-500)]" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>
                    Ubah Nama
                  </button>
                  <button id="d3-toggle-status" type="button" class="w-full px-3.5 py-2 text-left text-[var(--color-neutral-800)] hover:bg-[var(--color-neutral-50)] flex items-center gap-2.5 font-medium cursor-pointer">
                    <svg viewBox="0 0 24 24" class="w-3.5 h-3.5 text-[var(--color-neutral-500)]" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18.36 6.64a9 9 0 1 1-12.73 0"/><line x1="12" y1="2" x2="12" y2="12"/></svg>
                    ${isAktif ? 'Nonaktifkan Member' : 'Aktifkan Member'}
                  </button>
                  <div class="my-1 border-t border-[var(--color-neutral-100)]"></div>
                  <button id="d3-delete-member" type="button" class="w-full px-3.5 py-2 text-left text-[var(--color-danger-600)] hover:bg-red-50 flex items-center gap-2.5 font-semibold cursor-pointer">
                    <svg viewBox="0 0 24 24" class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>
                    Hapus Member
                  </button>
                </div>
              </div>
            </div>
            <dl class="space-y-2.5 text-xs">
              <div class="flex items-center justify-between gap-3">
                <dt class="text-[var(--color-neutral-500)]">Nama panggilan</dt>
                <dd class="font-semibold text-[var(--color-neutral-900)] text-right">${escapeHtml(data.nama)}</dd>
              </div>
              <div class="flex items-center justify-between gap-3">
                <dt class="text-[var(--color-neutral-500)]">Status</dt>
                <dd>
                  ${
                    isAktif
                      ? `<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--color-success-50)] text-[var(--color-success-700)]"><span class="w-1.5 h-1.5 rounded-full bg-[var(--color-success-600)]"></span>Aktif</span>`
                      : `<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--color-neutral-100)] text-[var(--color-neutral-600)]"><span class="w-1.5 h-1.5 rounded-full bg-[var(--color-neutral-400)]"></span>Nonaktif</span>`
                  }
                </dd>
              </div>
              <div class="flex items-center justify-between gap-3">
                <dt class="text-[var(--color-neutral-500)]">Poin aktif</dt>
                <dd class="font-mono-tabular font-semibold text-amber-700">${formatPoin(data.poin_aktif)}</dd>
              </div>
              <div class="flex items-center justify-between gap-3">
                <dt class="text-[var(--color-neutral-500)]">Setara potongan</dt>
                <dd class="font-mono-tabular font-semibold text-[var(--color-neutral-900)]">${formatRupiah(data.setara_potongan)}</dd>
              </div>
              <div class="flex items-center justify-between gap-3">
                <dt class="text-[var(--color-neutral-500)]">Order terakhir</dt>
                <dd class="font-semibold text-[var(--color-neutral-900)]">${data.order_terakhir ? formatTanggal(data.order_terakhir) : '—'}</dd>
              </div>
              <div class="flex items-center justify-between gap-3">
                <dt class="text-[var(--color-neutral-500)]">Member sejak</dt>
                <dd class="font-semibold text-[var(--color-neutral-900)]">${formatTanggal(data.dibuat_pada)}</dd>
              </div>
              <div class="flex items-center justify-between gap-3">
                <dt class="text-[var(--color-neutral-500)]">Kartu fisik</dt>
                <dd class="font-semibold text-[var(--color-neutral-900)] text-right">${escapeHtml(kartuLabelStatus)}</dd>
              </div>
            </dl>
          </div>

          <div class="space-y-2.5">
            <div class="grid grid-cols-2 gap-2.5">
              <button id="d3-open-tx" type="button" class="btn-pill btn-primary !min-h-[42px] text-xs font-semibold flex items-center justify-center gap-1.5" ${!isAktif ? 'disabled' : ''}>
                <svg viewBox="0 0 24 24" class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>
                Catat transaksi
              </button>
              <button id="d3-reset-pin" type="button" class="btn-pill btn-ghost !min-h-[42px] text-xs font-semibold flex items-center justify-center gap-1.5">
                <svg viewBox="0 0 24 24" class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.5" cy="15.5" r="4.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/></svg>
                Reset PIN
              </button>
            </div>
            <button id="d3-open-card" type="button" class="btn-pill btn-ghost w-full !min-h-[42px] text-xs font-semibold flex items-center justify-center gap-2" ${!isAktif ? 'disabled' : ''}>
              <svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg>
              Terbitkan kartu fisik
            </button>
            ${
              !isAktif
                ? `<div class="rounded-[var(--radius-lg)] bg-red-50 border border-red-200 px-3.5 py-2.5 flex items-start gap-2 text-xs text-[var(--color-danger-700)] leading-relaxed">
                    <svg viewBox="0 0 24 24" class="w-4 h-4 shrink-0 mt-0.5 text-[var(--color-danger-600)]" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                    <span><strong>Member nonaktif</strong> — tidak dapat mencatat transaksi atau menerbitkan kartu fisik.</span>
                  </div>`
                : ''
            }
          </div>
        </div>

        <div class="space-y-6">
          <section class="card-surface p-6 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <h2 class="text-base font-bold text-[var(--color-neutral-900)]">Riwayat transaksi</h2>
              <div class="segmented-control" data-d3-tabs>
                <div class="segmented-thumb"></div>
                <button type="button" data-d3-tab="all" class="segmented-item is-active">Semua</button>
                <button type="button" data-d3-tab="transaksi" class="segmented-item">Transaksi</button>
                <button type="button" data-d3-tab="pakai_poin" class="segmented-item">Pakai poin</button>
              </div>
            </div>
            <div class="overflow-x-auto">
              <table class="w-full text-sm text-left">
                <thead class="text-[11px] font-semibold tracking-wider text-[var(--color-neutral-400)] uppercase border-y border-[var(--color-neutral-100)] bg-[var(--color-neutral-50)]/60">
                  <tr>
                    <th class="py-2.5 pl-4 pr-3">TANGGAL</th>
                    <th class="py-2.5 px-3">JENIS</th>
                    <th class="py-2.5 px-3">METODE</th>
                    <th class="py-2.5 px-3">NOMINAL</th>
                    <th class="py-2.5 px-3">POIN</th>
                    <th class="py-2.5 pl-3 pr-4">HANGUS</th>
                  </tr>
                </thead>
                <tbody id="d3-history-body" class="divide-y divide-[var(--color-neutral-100)]">
                  ${renderHistoryRows('all')}
                </tbody>
              </table>
            </div>
          </section>

          ${
            data.kartu_fisik.length > 0
              ? `<section class="card-surface p-6 space-y-3">
                  <h2 class="text-sm font-bold text-[var(--color-neutral-900)]">Status Kartu Fisik</h2>
                  <div class="divide-y divide-[var(--color-neutral-100)]">
                    ${data.kartu_fisik
                      .map(
                        (k) => `
                          <div class="py-3 flex items-center justify-between gap-3">
                            <div>
                              <div class="text-sm font-semibold">${labelJenisKartu(k.jenis)}</div>
                              <div class="text-xs text-[var(--color-neutral-500)]">${k.cara === 'poin' ? formatPoin(k.poin_dipakai) : 'Tunai'} · ${formatTanggal(k.dicatat_pada)}</div>
                            </div>
                            ${renderCustomSelectHtml(
                              `kartu-${k.id}`,
                              [
                                { value: 'dipesan', label: 'Dipesan', tone: 'amber' },
                                { value: 'diserahkan', label: 'Diserahkan', tone: 'success' },
                                { value: 'hilang', label: 'Hilang', tone: 'danger' },
                              ],
                              k.status,
                              `data-kartu-id="${k.id}"`
                            )}
                          </div>
                        `
                      )
                      .join('')}
                  </div>
                </section>`
              : ''
          }
        </div>
      </div>
    `;

    app.innerHTML = renderDesktopShell(
      'member',
      'Detail Member',
      content,
      `<button type="button" data-nav="/admin/member" class="btn-pill btn-ghost !min-h-[40px] !px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold"><svg viewBox="0 0 24 24" class="w-4 h-4 text-[var(--color-neutral-600)]" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>Daftar Member</button>`
    );
    bindShellLogout(app);
    wireFlippableMemberCard(app, 'd3');

    const moreBtn = app.querySelector<HTMLButtonElement>('#d3-more-btn');
    const moreMenu = app.querySelector<HTMLElement>('#d3-more-menu');
    moreBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      moreMenu?.classList.toggle('hidden');
    });
    moreMenu?.addEventListener('click', () => moreMenu.classList.add('hidden'));
    document.addEventListener('click', () => moreMenu?.classList.add('hidden'));

    const tabsWrap = app.querySelector<HTMLElement>('[data-d3-tabs]');
    const historyBody = app.querySelector<HTMLElement>('#d3-history-body');
    if (tabsWrap && historyBody) {
      requestAnimationFrame(() => syncSegmentedThumb(tabsWrap, '.segmented-thumb'));
      tabsWrap.querySelectorAll<HTMLButtonElement>('button[data-d3-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          tabsWrap.querySelectorAll('button').forEach((b) => b.classList.remove('is-active'));
          btn.classList.add('is-active');
          syncSegmentedThumb(tabsWrap, '.segmented-thumb');
          const tab = btn.dataset.d3Tab as 'all' | 'transaksi' | 'pakai_poin';
          historyBody.innerHTML = renderHistoryRows(tab);
        });
      });
    }

    app.querySelector('#d3-open-tx')?.addEventListener('click', () => openDesktopTransaksiSheet(app, data));

    app.querySelector('#d3-dl-horiz')?.addEventListener('click', () => {
      void downloadPrintableCardPng({
        kode: data.kode,
        nama: data.nama,
        qrPayload: data.qr,
        orientation: 'horizontal',
      });
    });

    app.querySelector('#d3-delete-member')?.addEventListener('click', () => {
      const m = document.createElement('div');
      m.className = 'fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-6';
      m.innerHTML = `
        <div class="card-surface p-7 w-[420px] max-w-full space-y-4 shadow-2xl">
          <h3 class="text-base font-bold">Hapus Member ${escapeHtml(data.nama)}?</h3>
          <p class="text-xs text-[var(--color-neutral-600)] leading-relaxed">
            Data member <span class="font-mono-tabular font-semibold">${escapeHtml(data.kode)}</span> beserta seluruh riwayat transaksi dan kartu fisiknya akan dihapus permanen.
          </p>
          <div class="flex gap-2.5 pt-1">
            <button id="d3-del-cancel" type="button" class="btn-pill btn-ghost flex-1">Batal</button>
            <button id="d3-del-confirm" type="button" class="btn-pill btn-danger flex-1 font-semibold">Ya, Hapus</button>
          </div>
        </div>
      `;
      app.appendChild(m);
      m.querySelector('#d3-del-cancel')?.addEventListener('click', () => m.remove());
      m.addEventListener('click', (e) => {
        if (e.target === m) m.remove();
      });
      m.querySelector('#d3-del-confirm')?.addEventListener('click', async () => {
        await apiRequest(`/api/members/${encodeURIComponent(data.kode)}`, { method: 'DELETE' });
        m.remove();
        showDesktopToast('Member dihapus');
        navigate('/admin/member', true);
      });
    });

    app.querySelector('#d3-reset-pin')?.addEventListener('click', () => {
      const m = document.createElement('div');
      m.className = 'fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-6';
      m.innerHTML = `
        <div class="card-surface p-7 w-[420px] max-w-full space-y-4 shadow-2xl">
          <h3 class="text-base font-bold text-[var(--color-neutral-900)]">Reset PIN ${escapeHtml(data.nama)}?</h3>
          <p class="text-xs text-[var(--color-neutral-600)] leading-relaxed">
            PIN lama dihapus. Pelanggan membuat PIN baru saat masuk berikutnya.
          </p>
          <div class="flex justify-end gap-2.5 pt-1">
            <button id="d3-rp-cancel" type="button" class="btn-pill btn-ghost px-5">Batal</button>
            <button id="d3-rp-confirm" type="button" class="btn-pill bg-[var(--color-danger-600)] hover:bg-[var(--color-danger-700)] text-white px-5 font-semibold">Reset PIN</button>
          </div>
        </div>
      `;
      app.appendChild(m);
      m.querySelector('#d3-rp-cancel')?.addEventListener('click', () => m.remove());
      m.addEventListener('click', (e) => {
        if (e.target === m) m.remove();
      });
      m.querySelector('#d3-rp-confirm')?.addEventListener('click', async () => {
        await apiRequest(`/api/members/${encodeURIComponent(data.kode)}/reset-pin`, { method: 'POST' });
        m.remove();
        showDesktopToast('PIN member direset');
      });
    });

    app.querySelector('#d3-toggle-status')?.addEventListener('click', () => {
      const nextStatus = isAktif ? 'nonaktif' : 'aktif';
      const m = document.createElement('div');
      m.className = 'fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-6';
      m.innerHTML = `
        <div class="card-surface p-7 w-[430px] max-w-full space-y-4 shadow-2xl">
          <h3 class="text-base font-bold text-[var(--color-neutral-900)]">${
            isAktif
              ? `Nonaktifkan member ${escapeHtml(data.nama)}?`
              : `Aktifkan kembali member ${escapeHtml(data.nama)}?`
          }</h3>
          <p class="text-xs text-[var(--color-neutral-600)] leading-relaxed">${
            isAktif
              ? 'Member tidak dapat bertransaksi atau menukar poin saat nonaktif. Poin tersimpan aman dan dapat diaktifkan kembali.'
              : 'Member dapat kembali bertransaksi, mengumpulkan poin, dan memakai kartu member seperti biasa.'
          }</p>
          <div class="flex justify-end gap-2.5 pt-1">
            <button id="d3-st-cancel" type="button" class="btn-pill btn-ghost px-5">Batal</button>
            <button id="d3-st-confirm" type="button" class="btn-pill ${
              isAktif
                ? 'bg-[var(--color-danger-600)] hover:bg-[var(--color-danger-700)] text-white'
                : 'btn-primary'
            } px-5 font-semibold">${isAktif ? 'Nonaktifkan' : 'Aktifkan kembali'}</button>
          </div>
        </div>
      `;
      app.appendChild(m);
      m.querySelector('#d3-st-cancel')?.addEventListener('click', () => m.remove());
      m.addEventListener('click', (e) => {
        if (e.target === m) m.remove();
      });
      m.querySelector('#d3-st-confirm')?.addEventListener('click', async () => {
        await apiRequest(`/api/members/${encodeURIComponent(data.kode)}`, {
          method: 'PATCH',
          body: { status: nextStatus },
        });
        m.remove();
        showDesktopToast(nextStatus === 'aktif' ? 'Member diaktifkan' : 'Member dinonaktifkan');
        void renderDesktopMemberDetail(app, data.kode);
      });
    });

    wireCustomSelects(app, async (_id, status, container) => {
      const kartuId = container.getAttribute('data-kartu-id');
      if (!kartuId) return;
      await apiRequest(`/api/kartu/${encodeURIComponent(kartuId)}`, {
        method: 'PATCH',
        body: { status },
      });
      showDesktopToast('Status kartu diperbarui');
      void renderDesktopMemberDetail(app, data.kode);
    });

    app.querySelector('#d3-open-edit')?.addEventListener('click', () => {
      const m = document.createElement('div');
      m.className = 'fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-6';
      m.innerHTML = `
        <form class="card-surface p-6 w-[420px] space-y-4 shadow-2xl">
          <h3 class="text-base font-bold">Ubah Nama Member</h3>
          <div><label class="text-xs font-semibold block mb-1">Nama panggilan</label><input id="d3-nama" type="text" maxlength="40" value="${escapeHtml(data.nama)}" class="input-field" required /></div>
          <div class="flex justify-end gap-2"><button id="d3-ec" type="button" class="btn-pill btn-ghost">Batal</button><button type="submit" class="btn-pill btn-primary">Simpan</button></div>
        </form>
      `;
      app.appendChild(m);
      m.querySelector('#d3-ec')?.addEventListener('click', () => m.remove());
      m.addEventListener('click', (e) => {
        if (e.target === m) m.remove();
      });
      m.querySelector('form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        await apiRequest(`/api/members/${encodeURIComponent(data.kode)}`, {
          method: 'PATCH',
          body: {
            nama: m.querySelector<HTMLInputElement>('#d3-nama')?.value.trim(),
          },
        });
        m.remove();
        showDesktopToast('Nama member diperbarui');
        void renderDesktopMemberDetail(app, data.kode);
      });
    });

    app.querySelector('#d3-open-card')?.addEventListener('click', () => {
      const cardOptions: Array<{
        jenis: JenisKartuFisik;
        title: string;
        desc: string;
        poin: number;
      }> = [
        {
          jenis: 'emoney_custom',
          title: 'Kartu E-money Custom',
          desc: 'QR member dicetak di kartu e-money atau Flazz',
          poin: 2500,
        },
        {
          jenis: 'tag_lanyard',
          title: 'Tag Lanyard',
          desc: 'Kartu gantung leher',
          poin: 1000,
        },
        {
          jenis: 'paket',
          title: 'Paket Kartu + Tag',
          desc: 'Kartu e-money custom dan tag lanyard',
          poin: 3000,
        },
      ];

      let selectedJenis: JenisKartuFisik | null = null;
      let selectedCara: CaraKartuFisik = 'poin';

      const m = document.createElement('div');
      m.className = 'fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-6';
      m.innerHTML = `
        <div id="d3-kmodal" class="card-surface p-7 w-[480px] max-w-full space-y-5 shadow-2xl">
          <div>
            <h3 class="text-lg font-bold text-[var(--color-neutral-900)]">Terbitkan kartu fisik</h3>
            <p class="text-xs text-[var(--color-neutral-500)] mt-1">Kartu dicetak pihak ketiga. Saldo e-money tidak terhubung dengan aplikasi.</p>
          </div>

          <div class="space-y-2.5" id="d3-klist">
            ${cardOptions
              .map(
                (opt) => `
                  <button type="button" data-kjenis="${opt.jenis}" class="w-full text-left p-3.5 rounded-[var(--radius-lg)] border border-[var(--color-neutral-200)] bg-white hover:border-[var(--color-primary-300)] transition-colors flex items-center justify-between gap-3 cursor-pointer">
                    <div class="flex items-center gap-3">
                      <span class="k-radio w-5 h-5 rounded-full border-2 border-[var(--color-neutral-300)] flex items-center justify-center shrink-0"></span>
                      <div>
                        <div class="text-sm font-semibold text-[var(--color-neutral-900)]">${opt.title}</div>
                        <div class="text-[11px] text-[var(--color-neutral-500)]">${opt.desc}</div>
                      </div>
                    </div>
                    <span class="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 whitespace-nowrap">${opt.poin.toLocaleString('id-ID')} poin</span>
                  </button>
                `
              )
              .join('')}
          </div>

          <div class="segmented-control w-full" id="d3-kcara-seg">
            <div class="segmented-thumb"></div>
            <button type="button" data-kcara="poin" class="segmented-item flex-1 text-center is-active">Tukar poin</button>
            <button type="button" data-kcara="tunai" class="segmented-item flex-1 text-center">Bayar tunai</button>
          </div>

          <div id="d3-kinfo" class="rounded-[var(--radius-lg)] border border-[var(--color-neutral-200)] p-3.5 text-xs space-y-2"></div>
          <p id="d3-kerr" class="hidden text-xs text-[var(--color-danger-600)]"></p>

          <div class="flex justify-end gap-2.5">
            <button id="d3-kcancel" type="button" class="btn-pill btn-ghost px-5">Batal</button>
            <button id="d3-ksubmit" type="button" class="btn-pill btn-primary px-5 font-semibold" disabled>Catat penerbitan</button>
          </div>
        </div>
      `;
      app.appendChild(m);

      const segWrap = m.querySelector<HTMLElement>('#d3-kcara-seg');
      const infoEl = m.querySelector<HTMLElement>('#d3-kinfo');
      const submitBtn = m.querySelector<HTMLButtonElement>('#d3-ksubmit');
      const errEl = m.querySelector<HTMLElement>('#d3-kerr');

      const refreshModalState = () => {
        m.querySelectorAll<HTMLButtonElement>('[data-kjenis]').forEach((btn) => {
          const active = btn.dataset.kjenis === selectedJenis;
          btn.classList.toggle('border-[var(--color-primary-600)]', active);
          btn.classList.toggle('bg-[var(--color-primary-50)]/40', active);
          const radio = btn.querySelector<HTMLElement>('.k-radio');
          if (radio) {
            radio.className = active
              ? 'k-radio w-5 h-5 rounded-full border-[5px] border-[var(--color-primary-600)] bg-white shrink-0'
              : 'k-radio w-5 h-5 rounded-full border-2 border-[var(--color-neutral-300)] shrink-0';
          }
        });

        const selectedOpt = cardOptions.find((o) => o.jenis === selectedJenis);
        const minNeeded = selectedOpt ? selectedOpt.poin : 1000;
        const poinCukup = data.poin_aktif >= minNeeded;

        if (infoEl) {
          if (selectedCara === 'poin') {
            infoEl.innerHTML = `
              <div class="flex items-center justify-between"><span class="text-[var(--color-neutral-500)]">Poin saat ini</span><span class="font-semibold font-mono-tabular">${formatPoin(data.poin_aktif)}</span></div>
              <div class="flex items-center justify-between"><span class="text-[var(--color-neutral-500)]">${selectedOpt ? 'Poin dibutuhkan' : 'Minimal tukar kartu'}</span><span class="font-semibold font-mono-tabular">${formatPoin(minNeeded)}</span></div>
              ${
                !poinCukup
                  ? `<div class="rounded-lg bg-amber-50 text-amber-800 px-3 py-2 text-[11px] font-medium">Poin belum cukup untuk ditukar kartu. Pilih Bayar tunai.</div>`
                  : ''
              }
            `;
          } else {
            infoEl.innerHTML = `<div class="text-[var(--color-neutral-600)]">Pembayaran dilakukan di luar aplikasi. Poin tidak berkurang.</div>`;
          }
        }

        if (submitBtn) {
          const canSubmit = Boolean(selectedJenis) && (selectedCara === 'tunai' || poinCukup);
          submitBtn.disabled = !canSubmit;
        }
      };

      if (segWrap) {
        requestAnimationFrame(() => syncSegmentedThumb(segWrap, '.segmented-thumb'));
        segWrap.querySelectorAll<HTMLButtonElement>('button[data-kcara]').forEach((btn) => {
          btn.addEventListener('click', () => {
            segWrap.querySelectorAll('button').forEach((b) => b.classList.remove('is-active'));
            btn.classList.add('is-active');
            syncSegmentedThumb(segWrap, '.segmented-thumb');
            selectedCara = btn.dataset.kcara as CaraKartuFisik;
            refreshModalState();
          });
        });
      }

      m.querySelectorAll<HTMLButtonElement>('[data-kjenis]').forEach((btn) => {
        btn.addEventListener('click', () => {
          selectedJenis = btn.dataset.kjenis as JenisKartuFisik;
          refreshModalState();
        });
      });

      refreshModalState();

      m.querySelector('#d3-kcancel')?.addEventListener('click', () => m.remove());
      m.addEventListener('click', (e) => {
        if (e.target === m) m.remove();
      });

      submitBtn?.addEventListener('click', async () => {
        if (!selectedJenis) return;
        try {
          await apiRequest(`/api/members/${encodeURIComponent(data.kode)}/kartu`, {
            method: 'POST',
            body: { jenis: selectedJenis, cara: selectedCara },
          });
          const modalBox = m.querySelector<HTMLElement>('#d3-kmodal');
          if (modalBox) {
            modalBox.className = 'card-surface p-8 w-[400px] max-w-full text-center space-y-4 shadow-2xl';
            modalBox.innerHTML = `
              <div class="w-14 h-14 mx-auto rounded-full bg-[var(--color-primary-600)] text-white flex items-center justify-center">
                <svg viewBox="0 0 24 24" class="w-7 h-7" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
              </div>
              <div>
                <h3 class="text-lg font-bold text-[var(--color-neutral-900)]">Penerbitan dicatat</h3>
                <p class="text-xs text-[var(--color-neutral-500)] mt-1">Kirim file cetak ke pihak pencetak.</p>
              </div>
              <div class="flex items-center justify-center gap-2.5 pt-2">
                <button id="d3-kdl" type="button" class="btn-pill btn-primary px-5 text-xs font-semibold flex items-center gap-2">
                  <svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                  Unduh file cetak
                </button>
                <button id="d3-kdone" type="button" class="btn-pill btn-ghost px-5 text-xs font-semibold">Selesai</button>
              </div>
            `;
            modalBox.querySelector('#d3-kdl')?.addEventListener('click', () => {
              void downloadPrintableCardPng({
                kode: data.kode,
                nama: data.nama,
                qrPayload: data.qr,
                orientation: 'horizontal',
              });
            });
            modalBox.querySelector('#d3-kdone')?.addEventListener('click', () => {
              m.remove();
              void renderDesktopMemberDetail(app, data.kode);
            });
          }
        } catch (err) {
          if (errEl) {
            errEl.textContent = err instanceof Error ? err.message : 'Gagal menerbitkan kartu.';
            errEl.classList.remove('hidden');
          }
        }
      });
    });

    if (openTransaksiSheet) {
      openDesktopTransaksiSheet(app, data);
    }
  } catch (err) {
    if (err instanceof ApiClientError && err.status === 401) {
      navigate('/admin/masuk', true);
    }
  }
}

/**
 * D4 Side Sheet Catat Transaksi (480px di kanan D3)
 */
function openDesktopTransaksiSheet(app: HTMLElement, member: MemberDetailResponse): void {
  const sheetWrap = document.createElement('div');
  sheetWrap.className = 'fixed inset-0 z-50 bg-black/40 opacity-0 transition-opacity duration-300 flex justify-end';
  sheetWrap.innerHTML = `
    <aside class="w-[460px] max-w-full h-full bg-white shadow-2xl p-6 flex flex-col justify-between overflow-y-auto translate-x-full transition-transform duration-300 ease-out">
      <div class="space-y-4">
        <div class="flex items-center justify-between">
          <h2 class="text-lg font-bold text-[var(--color-neutral-900)]">Catat Transaksi</h2>
          <button id="d4-close" type="button" aria-label="Tutup" class="w-8 h-8 rounded-full hover:bg-[var(--color-neutral-100)] text-[var(--color-primary-600)] flex items-center justify-center cursor-pointer transition-colors">
            <svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>
        </div>

        <div class="rounded-[var(--radius-lg)] bg-[var(--color-neutral-50)] px-3.5 py-3 flex items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <div class="w-9 h-9 rounded-full bg-[var(--color-primary-600)] text-white text-sm font-bold flex items-center justify-center shrink-0">
              ${escapeHtml(member.nama.charAt(0).toUpperCase())}
            </div>
            <div class="min-w-0">
              <div class="text-sm font-bold text-[var(--color-neutral-900)] truncate">${escapeHtml(member.nama)}</div>
              <div class="text-xs font-mono-tabular text-[var(--color-neutral-500)]">${escapeHtml(member.kode)}</div>
            </div>
          </div>
          <span class="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 whitespace-nowrap shrink-0">
            ${formatPoin(member.poin_aktif)}
          </span>
        </div>

        <form id="d4-form" class="space-y-4">
          <div>
            <label for="d4-harga" class="text-xs font-semibold text-[var(--color-neutral-700)] block mb-1.5">Harga jasa</label>
            <div class="flex items-center rounded-[var(--radius-md)] border border-[var(--color-neutral-200)] bg-white focus-within:border-[var(--color-primary-600)] focus-within:ring-2 focus-within:ring-[var(--color-primary-100)] transition-all overflow-hidden">
              <span class="pl-3.5 pr-2.5 py-2.5 text-xs font-semibold text-[var(--color-neutral-500)] border-r border-[var(--color-neutral-200)] select-none">Rp</span>
              <input id="d4-harga" type="number" step="500" min="500" placeholder="35000" class="w-full px-3 py-2.5 text-sm font-mono-tabular font-semibold text-[var(--color-neutral-900)] outline-none bg-transparent" required />
            </div>
          </div>

          <div>
            <label class="text-xs font-semibold text-[var(--color-neutral-700)] block mb-1.5">Metode pembayaran</label>
            <div class="segmented-control w-full" id="d4-metode-seg">
              <div class="segmented-thumb"></div>
              <button type="button" data-d4m="cash" class="segmented-item flex-1 text-center is-active">Cash</button>
              <button type="button" data-d4m="qris" class="segmented-item flex-1 text-center">QRIS</button>
            </div>
          </div>

          <div class="flex items-center justify-between py-0.5">
            <span class="text-xs font-semibold text-[var(--color-neutral-800)]">Pakai poin</span>
            <label class="relative inline-flex items-center cursor-pointer">
              <input id="d4-use-point" type="checkbox" class="sr-only peer" ${member.poin_aktif === 0 ? 'disabled' : ''} />
              <div class="w-11 h-6 bg-[var(--color-neutral-200)] rounded-full peer peer-checked:bg-[var(--color-primary-600)] peer-disabled:opacity-50 transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-5 after:w-5 after:shadow-xs after:transition-transform peer-checked:after:translate-x-5"></div>
            </label>
          </div>

          <div id="d4-pbox" class="hidden space-y-1.5">
            <label for="d4-poin" class="text-xs font-semibold text-[var(--color-neutral-700)] block">Jumlah poin</label>
            <div id="d4-poin-wrap" class="flex items-center rounded-[var(--radius-md)] border border-[var(--color-neutral-200)] bg-white focus-within:border-[var(--color-primary-600)] transition-colors overflow-hidden">
              <input id="d4-poin" type="number" min="0" max="${member.poin_aktif}" value="0" class="w-full px-3.5 py-2.5 text-sm font-mono-tabular font-semibold text-[var(--color-neutral-900)] outline-none bg-transparent" />
              <span class="pr-3.5 text-xs font-medium text-[var(--color-neutral-500)] select-none">poin</span>
            </div>
            <p id="d4-poin-help" class="text-[11px] text-[var(--color-neutral-500)]">Maksimal ${formatPoin(member.poin_aktif)}.</p>
            <button id="d4-maks" type="button" class="text-xs font-semibold text-[var(--color-primary-600)] hover:underline cursor-pointer pt-0.5">Pakai maksimal</button>
          </div>

          <div id="d4-notice" class="hidden rounded-[var(--radius-md)] px-3.5 py-2.5 text-[11px] leading-relaxed items-start gap-2"></div>

          <div class="rounded-[var(--radius-lg)] border border-[var(--color-neutral-200)] p-4 space-y-2.5 text-xs">
            <div class="font-bold text-[var(--color-neutral-900)]">Ringkasan</div>
            <div class="flex items-center justify-between">
              <span class="text-[var(--color-neutral-500)]">Harga jasa</span>
              <span id="d4-sum-harga" class="font-mono-tabular font-semibold text-[var(--color-neutral-900)]">Rp0</span>
            </div>
            <div id="d4-sum-pot-row" class="hidden items-center justify-between">
              <span id="d4-sum-pot-label" class="text-[var(--color-neutral-500)]">Potongan poin</span>
              <span id="d4-pot" class="font-mono-tabular font-semibold text-[var(--color-success-700)]">Rp0</span>
            </div>
            <div class="border-t border-[var(--color-neutral-100)] pt-2.5 flex items-start justify-between">
              <span class="text-[var(--color-neutral-500)] pt-1">Total bayar</span>
              <div class="text-right space-y-1">
                <div id="d4-tot" class="text-xl font-bold font-mono-tabular text-[var(--color-neutral-900)]">Rp0</div>
                <div id="d4-hemat-badge" class="hidden px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 border border-emerald-200 text-emerald-700"></div>
              </div>
            </div>
            <div class="flex items-center justify-between">
              <span class="text-[var(--color-neutral-500)]">Poin didapat</span>
              <span id="d4-baru" class="font-mono-tabular font-semibold text-amber-700">+0 poin</span>
            </div>
            <div class="flex items-center justify-between">
              <span class="text-[var(--color-neutral-500)]">Poin setelah transaksi</span>
              <span id="d4-setelah" class="font-mono-tabular font-semibold text-[var(--color-neutral-900)]">${formatPoin(member.poin_aktif)}</span>
            </div>
          </div>

          <p id="d4-err" class="hidden text-xs text-[var(--color-danger-600)]"></p>
        </form>
      </div>

      <div class="pt-4 border-t border-[var(--color-neutral-100)] space-y-2">
        <button id="d4-submit" type="submit" form="d4-form" class="btn-pill btn-primary w-full font-semibold">Simpan transaksi</button>
        <button id="d4-cancel" type="button" class="w-full py-2 text-xs font-semibold text-[var(--color-primary-600)] hover:underline cursor-pointer">Batal</button>
      </div>
    </aside>
  `;
  app.appendChild(sheetWrap);

  let metode: MetodePembayaran = 'cash';
  let pakaiPoin = false;
  let pakaiMaks = false;
  let lastPreview: TransaksiPreviewResponse | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const hargaEl = sheetWrap.querySelector<HTMLInputElement>('#d4-harga');
  const poinEl = sheetWrap.querySelector<HTMLInputElement>('#d4-poin');
  const poinWrap = sheetWrap.querySelector<HTMLElement>('#d4-poin-wrap');
  const poinHelp = sheetWrap.querySelector<HTMLElement>('#d4-poin-help');
  const noticeEl = sheetWrap.querySelector<HTMLElement>('#d4-notice');
  const errEl = sheetWrap.querySelector<HTMLElement>('#d4-err');
  const submitBtn = sheetWrap.querySelector<HTMLButtonElement>('#d4-submit');
  const segWrap = sheetWrap.querySelector<HTMLElement>('#d4-metode-seg');

  const asideEl = sheetWrap.querySelector('aside');
  requestAnimationFrame(() => {
    sheetWrap.classList.remove('opacity-0');
    asideEl?.classList.remove('translate-x-full');
    if (segWrap) syncSegmentedThumb(segWrap, '.segmented-thumb');
  });

  const close = () => {
    sheetWrap.classList.add('opacity-0');
    asideEl?.classList.add('translate-x-full');
    setTimeout(() => sheetWrap.remove(), 300);
  };
  sheetWrap.querySelector('#d4-close')?.addEventListener('click', close);
  sheetWrap.querySelector('#d4-cancel')?.addEventListener('click', close);
  sheetWrap.addEventListener('click', (e) => {
    if (e.target === sheetWrap) close();
  });

  const setInvalidSummary = (harga: number) => {
    sheetWrap.querySelector('#d4-sum-harga')!.textContent = harga > 0 ? formatRupiah(harga) : 'Rp0';
    const potRow = sheetWrap.querySelector('#d4-sum-pot-row');
    potRow?.classList.remove('hidden');
    potRow?.classList.add('flex');
    sheetWrap.querySelector('#d4-sum-pot-label')!.textContent = 'Potongan poin';
    sheetWrap.querySelector('#d4-pot')!.textContent = '—';
    sheetWrap.querySelector('#d4-tot')!.textContent = '—';
    const hematBadge = sheetWrap.querySelector('#d4-hemat-badge');
    hematBadge?.classList.add('hidden');
    hematBadge?.classList.remove('inline-block');
    sheetWrap.querySelector('#d4-baru')!.textContent = '—';
    sheetWrap.querySelector('#d4-setelah')!.textContent = '—';
    if (submitBtn) submitBtn.disabled = true;
  };

  const runPreview = async () => {
    const harga = Number(hargaEl?.value ?? 0);
    const diminta = pakaiPoin ? Number(poinEl?.value ?? 0) : 0;

    if (!harga || harga <= 0) {
      noticeEl?.classList.add('hidden');
      return;
    }

    if (pakaiPoin && diminta > member.poin_aktif) {
      poinWrap?.classList.add('border-[var(--color-danger-500)]');
      if (poinHelp) {
        poinHelp.textContent = `Maksimal ${formatPoin(member.poin_aktif)}.`;
        poinHelp.className = 'text-[11px] font-medium text-[var(--color-danger-600)]';
      }
      noticeEl?.classList.add('hidden');
      setInvalidSummary(harga);
      return;
    }

    poinWrap?.classList.remove('border-[var(--color-danger-500)]');
    if (submitBtn) submitBtn.disabled = false;

    try {
      const prev = await apiRequest<TransaksiPreviewResponse>('/api/transaksi/hitung', {
        method: 'POST',
        body: {
          kode: member.kode,
          harga,
          metode,
          poin_diminta: diminta,
          pakai_maks: pakaiPoin && pakaiMaks,
        },
      });
      lastPreview = prev;
      errEl?.classList.add('hidden');

      if (poinHelp) {
        poinHelp.textContent = `Maksimal ${formatPoin(prev.poin_maks)} (batas 50% = ${formatRupiah(prev.poin_maks * 50)})`;
        poinHelp.className = 'text-[11px] text-[var(--color-neutral-500)]';
      }

      if (noticeEl) {
        if (metode === 'cash' && prev.disesuaikan) {
          noticeEl.className =
            'rounded-[var(--radius-md)] bg-[var(--color-primary-50)] text-[var(--color-primary-800)] px-3.5 py-2.5 text-[11px] leading-relaxed flex items-start gap-2';
          noticeEl.innerHTML = `<svg viewBox="0 0 24 24" class="w-4 h-4 shrink-0 mt-0.5 text-[var(--color-primary-600)]" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg><span>Cash: poin disesuaikan menjadi ${prev.poin_dipakai} agar total bayar ${formatRupiah(prev.total_bayar)} (kelipatan Rp1.000).</span>`;
        } else if (metode === 'qris') {
          noticeEl.className =
            'rounded-[var(--radius-md)] bg-[var(--color-neutral-50)] text-[var(--color-neutral-600)] px-3.5 py-2.5 text-[11px] leading-relaxed';
          noticeEl.textContent = 'QRIS: tanpa pembulatan. Pembayaran dilakukan di luar aplikasi.';
        } else {
          noticeEl.classList.add('hidden');
        }
      }

      sheetWrap.querySelector('#d4-sum-harga')!.textContent = formatRupiah(prev.harga_jasa);
      const potRow = sheetWrap.querySelector('#d4-sum-pot-row');
      const hematBadge = sheetWrap.querySelector<HTMLElement>('#d4-hemat-badge');
      if (prev.potongan > 0) {
        potRow?.classList.remove('hidden');
        potRow?.classList.add('flex');
        sheetWrap.querySelector('#d4-sum-pot-label')!.textContent = `Potongan poin (${prev.poin_dipakai} poin)`;
        sheetWrap.querySelector('#d4-pot')!.textContent = `−${formatRupiah(prev.potongan)}`;
        if (hematBadge) {
          hematBadge.textContent = `Hemat ${formatRupiah(prev.potongan)}`;
          hematBadge.classList.remove('hidden');
          hematBadge.classList.add('inline-block');
        }
      } else {
        potRow?.classList.add('hidden');
        potRow?.classList.remove('flex');
        hematBadge?.classList.add('hidden');
        hematBadge?.classList.remove('inline-block');
      }

      sheetWrap.querySelector('#d4-tot')!.textContent = formatRupiah(prev.total_bayar);
      sheetWrap.querySelector('#d4-baru')!.textContent = `+${prev.poin_baru} poin`;
      sheetWrap.querySelector('#d4-setelah')!.textContent = formatPoin(prev.poin_setelah);
    } catch (err) {
      if (errEl) {
        errEl.textContent = err instanceof Error ? err.message : 'Input tidak valid.';
        errEl.classList.remove('hidden');
      }
    }
  };

  const schedule = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void runPreview(), 250);
  };

  sheetWrap.querySelectorAll<HTMLElement>('[data-d4m]').forEach((b) => {
    b.addEventListener('click', () => {
      const m = b.getAttribute('data-d4m');
      if (m === 'cash' || m === 'qris') {
        metode = m;
        sheetWrap.querySelectorAll('[data-d4m]').forEach((el) => el.classList.toggle('is-active', el === b));
        if (segWrap) syncSegmentedThumb(segWrap, '.segmented-thumb');
        schedule();
      }
    });
  });
  hargaEl?.addEventListener('input', schedule);
  poinEl?.addEventListener('input', () => {
    pakaiMaks = false;
    schedule();
  });
  sheetWrap.querySelector<HTMLInputElement>('#d4-use-point')?.addEventListener('change', (e) => {
    pakaiPoin = (e.target as HTMLInputElement).checked;
    sheetWrap.querySelector('#d4-pbox')?.classList.toggle('hidden', !pakaiPoin);
    schedule();
  });
  sheetWrap.querySelector('#d4-maks')?.addEventListener('click', () => {
    pakaiMaks = true;
    if (lastPreview && poinEl) poinEl.value = String(lastPreview.poin_maks);
    schedule();
  });

  sheetWrap.querySelector('#d4-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!submitBtn || !hargaEl || !errEl) return;
    submitBtn.disabled = true;
    submitBtn.textContent = 'Menyimpan...';
    try {
      const receipt = await apiRequest<TransaksiReceiptResponse>('/api/transaksi', {
        method: 'POST',
        body: {
          kode: member.kode,
          harga: Number(hargaEl.value),
          metode,
          poin_diminta: pakaiPoin ? Number(poinEl?.value ?? 0) : 0,
          pakai_maks: pakaiPoin && pakaiMaks,
        },
      });
      const nowTime = new Intl.DateTimeFormat('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date());
      const aside = sheetWrap.querySelector('aside')!;
      aside.innerHTML = `
        <div class="flex justify-end">
          <button id="d4-ok-x" type="button" aria-label="Tutup" class="w-8 h-8 rounded-full hover:bg-[var(--color-neutral-100)] text-[var(--color-primary-600)] flex items-center justify-center cursor-pointer">
            <svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>
        </div>

        <div class="space-y-6 my-auto py-4">
          <div class="text-center space-y-2.5">
            <div class="w-14 h-14 mx-auto rounded-full bg-[var(--color-primary-600)] text-white flex items-center justify-center shadow-md">
              <svg viewBox="0 0 24 24" class="w-7 h-7" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
            </div>
            <h2 class="text-lg font-bold text-[var(--color-neutral-900)]">Transaksi tersimpan</h2>
            <p class="text-xs text-[var(--color-neutral-500)]">${escapeHtml(member.nama)} · ${receipt.metode === 'qris' ? 'QRIS' : 'Cash'} · ${nowTime}</p>
          </div>

          <div class="rounded-[var(--radius-lg)] border border-[var(--color-neutral-200)] p-4 space-y-2.5 text-xs">
            <div class="flex items-center justify-between">
              <span class="text-[var(--color-neutral-500)]">Harga jasa</span>
              <span class="font-mono-tabular font-semibold text-[var(--color-neutral-900)]">${formatRupiah(receipt.harga_jasa)}</span>
            </div>
            ${
              receipt.potongan > 0
                ? `<div class="flex items-center justify-between">
                    <span class="text-[var(--color-neutral-500)]">Potongan poin (${receipt.poin_dipakai} poin)</span>
                    <span class="font-mono-tabular font-semibold text-[var(--color-success-700)]">−${formatRupiah(receipt.potongan)}</span>
                  </div>`
                : ''
            }
            <div class="border-t border-dashed border-[var(--color-neutral-200)] pt-2.5 flex items-start justify-between">
              <span class="text-[var(--color-neutral-500)] pt-1">Total bayar</span>
              <div class="text-right space-y-1">
                <div class="text-xl font-bold font-mono-tabular text-[var(--color-neutral-900)]">${formatRupiah(receipt.total_bayar)}</div>
                ${
                  receipt.potongan > 0
                    ? `<div class="inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 border border-emerald-200 text-emerald-700">Hemat ${formatRupiah(receipt.potongan)}</div>`
                    : ''
                }
              </div>
            </div>
            <div class="flex items-center justify-between">
              <span class="text-[var(--color-neutral-500)]">Poin didapat</span>
              <span class="font-mono-tabular font-semibold text-amber-700">+${receipt.poin_didapat} poin</span>
            </div>
            <div class="flex items-center justify-between pt-0.5">
              <span class="text-[var(--color-neutral-500)]">Poin ${escapeHtml(member.nama)} sekarang</span>
              <span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 font-mono-tabular">${formatPoin(receipt.poin_setelah)}</span>
            </div>
          </div>
        </div>

        <button id="d4-ok" type="button" class="btn-pill btn-primary w-full font-semibold">Selesai</button>
      `;
      const finish = () => {
        close();
        void renderDesktopMemberDetail(app, member.kode);
      };
      aside.querySelector('#d4-ok')?.addEventListener('click', finish);
      aside.querySelector('#d4-ok-x')?.addEventListener('click', finish);
    } catch (err) {
      errEl.textContent = err instanceof Error ? err.message : 'Gagal menyimpan transaksi.';
      errEl.classList.remove('hidden');
      submitBtn.disabled = false;
      submitBtn.textContent = 'Simpan transaksi';
    }
  });
}

/**
 * D5 Pengingat (Desktop)
 */
export async function renderDesktopReminders(app: HTMLElement): Promise<void> {
  try {
    const res = await apiRequest<PengingatResponse>('/api/pengingat');
    const pageSize = 10;
    let currentPage = 1;
    const totalItems = res.items.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));

    const TEMPLATE_STORAGE_KEY = 'zapatocare_reminder_template';
    const defaultTemplate =
      'Halo kak {nama}, sudah lebih dari 2 bulan sepatumu belum dirawat di ZapatoCare. Yuk kembali, poin member kakak masih aktif {poin} poin.';
    let currentTemplate = localStorage.getItem(TEMPLATE_STORAGE_KEY) || defaultTemplate;

    const formatReminderMessage = (nama: string, poin: number): string =>
      currentTemplate.replace(/\{nama\}/g, nama).replace(/\{poin\}/g, String(poin));

    const renderTemplatePreviewHtml = (tpl: string): string =>
      escapeHtml(tpl)
        .replace(
          /\{nama\}/g,
          '<span class="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">{nama}</span>'
        )
        .replace(
          /\{poin\}/g,
          '<span class="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">{poin}</span>'
        );

    const renderTableRows = (): string => {
      const start = (currentPage - 1) * pageSize;
      const slice = res.items.slice(start, start + pageSize);
      return slice
        .map(
          (m) => `
            <tr class="hover:bg-[var(--color-neutral-50)]/70 transition-colors">
              <td class="py-3.5 px-5">
                <button type="button" data-nav="/admin/member/${encodeURIComponent(m.kode)}" class="flex items-center gap-3 text-left cursor-pointer group">
                  <span class="w-9 h-9 rounded-full bg-[var(--color-primary-600)] text-white text-xs font-bold flex items-center justify-center shrink-0">
                    ${escapeHtml(m.nama.charAt(0).toUpperCase())}
                  </span>
                  <span>
                    <span class="block text-sm font-semibold text-[var(--color-neutral-900)] group-hover:text-[var(--color-primary-600)] transition-colors">${escapeHtml(m.nama)}</span>
                    <span class="block text-[11px] font-mono-tabular text-[var(--color-neutral-500)]">${escapeHtml(m.kode)}</span>
                  </span>
                </button>
              </td>
              <td class="py-3.5 px-5 text-xs text-[var(--color-neutral-600)] whitespace-nowrap">${m.order_terakhir ? formatTanggal(m.order_terakhir) : '—'}</td>
              <td class="py-3.5 px-5 whitespace-nowrap">
                <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[var(--color-primary-50)] text-[var(--color-primary-700)]">
                  <span class="w-1.5 h-1.5 rounded-full bg-[var(--color-primary-600)]"></span>
                  ${m.hari_sejak_order ?? 0} hari
                </span>
              </td>
              <td class="py-3.5 px-5 font-mono-tabular text-xs font-semibold text-amber-700 whitespace-nowrap">${formatPoin(m.poin_aktif)}</td>
              <td class="py-3.5 px-5 text-right whitespace-nowrap">
                <button type="button" data-copy-nama="${escapeHtml(m.nama)}" data-copy-poin="${m.poin_aktif}" class="btn-pill btn-ghost !min-h-[34px] !px-3.5 text-xs font-semibold inline-flex items-center gap-1.5">
                  <svg viewBox="0 0 24 24" class="w-3.5 h-3.5 text-[var(--color-neutral-500)]" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                  <span>Salin pesan</span>
                </button>
              </td>
            </tr>
          `
        )
        .join('');
    };

    const renderFooterText = (): string => {
      const start = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1;
      const end = Math.min(totalItems, currentPage * pageSize);
      return `Menampilkan ${start}–${end} dari ${totalItems}`;
    };

    const leftColumn =
      totalItems === 0
        ? `<div class="card-surface p-12 text-center space-y-3">
            <div class="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 mx-auto flex items-center justify-center">
              <svg viewBox="0 0 24 24" class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="m9 12 2 2 4-4"/></svg>
            </div>
            <h2 class="text-sm font-bold text-[var(--color-neutral-900)]">Semua member aktif</h2>
            <p class="text-xs text-[var(--color-neutral-500)]">Tidak ada member yang perlu diingatkan.</p>
          </div>`
        : `<div class="card-surface overflow-hidden">
            <table class="w-full text-sm text-left">
              <thead class="bg-[var(--color-neutral-50)]/70 text-[11px] font-semibold tracking-wider text-[var(--color-neutral-400)] uppercase border-b border-[var(--color-neutral-100)]">
                <tr>
                  <th class="px-5 py-3">MEMBER</th>
                  <th class="px-5 py-3">ORDER TERAKHIR</th>
                  <th class="px-5 py-3">HARI</th>
                  <th class="px-5 py-3">POIN AKTIF</th>
                  <th class="px-5 py-3 text-right">AKSI</th>
                </tr>
              </thead>
              <tbody id="d5-tbody" class="divide-y divide-[var(--color-neutral-100)]">
                ${renderTableRows()}
              </tbody>
            </table>
            <div class="px-5 py-3 border-t border-[var(--color-neutral-100)] flex items-center justify-between text-xs text-[var(--color-neutral-500)]">
              <span id="d5-range">${renderFooterText()}</span>
              ${
                totalPages > 1
                  ? `<div class="flex items-center gap-1.5">
                      <button id="d5-prev" type="button" class="btn-pill btn-ghost !min-h-[30px] !px-3 text-xs">←</button>
                      <span id="d5-page-label" class="px-2 font-medium">${currentPage} / ${totalPages}</span>
                      <button id="d5-next" type="button" class="btn-pill btn-ghost !min-h-[30px] !px-3 text-xs">→</button>
                    </div>`
                  : ''
              }
            </div>
          </div>`;

    const content = `
      <div class="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-6 items-start">
        <div>${leftColumn}</div>
        <aside class="card-surface p-5 space-y-3.5">
          <div class="flex items-center justify-between">
            <h2 class="text-sm font-bold text-[var(--color-neutral-900)]">Template pesan</h2>
            <button id="d5-edit-tpl" type="button" class="text-xs font-semibold text-[var(--color-primary-600)] hover:underline cursor-pointer">Ubah</button>
          </div>
          <div id="d5-tpl-preview" class="rounded-[var(--radius-lg)] bg-[var(--color-neutral-50)] p-4 text-xs leading-relaxed text-[var(--color-neutral-700)]">
            ${renderTemplatePreviewHtml(currentTemplate)}
          </div>
          <div id="d5-tpl-editor" class="hidden space-y-2.5">
            <textarea id="d5-tpl-textarea" rows="4" class="w-full rounded-[var(--radius-md)] border border-[var(--color-neutral-200)] bg-white p-3 text-xs leading-relaxed text-[var(--color-neutral-900)] focus:border-[var(--color-primary-600)] focus:ring-2 focus:ring-[var(--color-primary-100)] outline-none resize-none">${escapeHtml(currentTemplate)}</textarea>
            <div class="flex items-center justify-between gap-2">
              <button id="d5-tpl-reset" type="button" class="text-[11px] font-medium text-[var(--color-neutral-500)] hover:text-[var(--color-neutral-800)] cursor-pointer">Reset default</button>
              <div class="flex items-center gap-1.5">
                <button id="d5-tpl-cancel" type="button" class="btn-pill btn-ghost !min-h-[32px] !px-3 text-xs">Batal</button>
                <button id="d5-tpl-save" type="button" class="btn-pill btn-primary !min-h-[32px] !px-3.5 text-xs font-semibold">Simpan</button>
              </div>
            </div>
          </div>
          <p class="text-[11px] text-[var(--color-neutral-500)]">{nama} dan {poin} diisi otomatis saat pesan disalin.</p>
          <button id="d5-copy-template" type="button" class="btn-pill btn-ghost w-full !min-h-[40px] text-xs font-semibold">Salin template</button>
        </aside>
      </div>
    `;

    app.innerHTML = renderDesktopShell('pengingat', 'Pengingat', content);
    bindShellLogout(app);

    const showCopiedToast = () => {
      app.querySelector('#d5-toast')?.remove();
      const toast = document.createElement('div');
      toast.id = 'd5-toast';
      toast.className =
        'fixed top-5 left-1/2 -translate-x-1/2 z-50 bg-[var(--color-neutral-900)] text-white px-4 py-2 rounded-full text-xs font-semibold shadow-xl flex items-center gap-2 transition-opacity duration-200';
      toast.innerHTML = `<svg viewBox="0 0 24 24" class="w-3.5 h-3.5 text-emerald-400" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg><span>Pesan disalin</span>`;
      app.appendChild(toast);
      setTimeout(() => {
        toast.classList.add('opacity-0');
        setTimeout(() => toast.remove(), 200);
      }, 1800);
    };

    const bindCopyButtons = () => {
      app.querySelectorAll<HTMLButtonElement>('[data-copy-nama]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const nama = btn.getAttribute('data-copy-nama') ?? '';
          const poin = Number(btn.getAttribute('data-copy-poin') ?? 0);
          await navigator.clipboard.writeText(formatReminderMessage(nama, poin));
          const origHtml = btn.innerHTML;
          btn.className =
            'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[var(--color-success-700)]';
          btn.innerHTML = `<svg viewBox="0 0 24 24" class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg><span>Tersalin</span>`;
          showCopiedToast();
          setTimeout(() => {
            btn.className =
              'btn-pill btn-ghost !min-h-[34px] !px-3.5 text-xs font-semibold inline-flex items-center gap-1.5';
            btn.innerHTML = origHtml;
          }, 1800);
        });
      });
    };

    bindCopyButtons();

    const tplPreview = app.querySelector<HTMLElement>('#d5-tpl-preview');
    const tplEditor = app.querySelector<HTMLElement>('#d5-tpl-editor');
    const tplTextarea = app.querySelector<HTMLTextAreaElement>('#d5-tpl-textarea');
    const editTplBtn = app.querySelector<HTMLButtonElement>('#d5-edit-tpl');

    const setEditingTemplate = (editing: boolean) => {
      tplPreview?.classList.toggle('hidden', editing);
      tplEditor?.classList.toggle('hidden', !editing);
      editTplBtn?.classList.toggle('hidden', editing);
      if (editing && tplTextarea) {
        tplTextarea.value = currentTemplate;
        tplTextarea.focus();
      }
    };

    editTplBtn?.addEventListener('click', () => setEditingTemplate(true));
    app.querySelector('#d5-tpl-cancel')?.addEventListener('click', () => setEditingTemplate(false));
    app.querySelector('#d5-tpl-reset')?.addEventListener('click', () => {
      if (tplTextarea) tplTextarea.value = defaultTemplate;
    });
    app.querySelector('#d5-tpl-save')?.addEventListener('click', () => {
      const next = tplTextarea?.value.trim();
      if (!next) return;
      currentTemplate = next;
      localStorage.setItem(TEMPLATE_STORAGE_KEY, currentTemplate);
      if (tplPreview) tplPreview.innerHTML = renderTemplatePreviewHtml(currentTemplate);
      setEditingTemplate(false);
    });

    app.querySelector('#d5-copy-template')?.addEventListener('click', async () => {
      await navigator.clipboard.writeText(currentTemplate);
      showCopiedToast();
    });

    const refreshPage = () => {
      const tbody = app.querySelector('#d5-tbody');
      const range = app.querySelector('#d5-range');
      const pageLabel = app.querySelector('#d5-page-label');
      if (tbody) tbody.innerHTML = renderTableRows();
      if (range) range.textContent = renderFooterText();
      if (pageLabel) pageLabel.textContent = `${currentPage} / ${totalPages}`;
      bindNavButtons(app);
      bindCopyButtons();
    };

    app.querySelector('#d5-prev')?.addEventListener('click', () => {
      if (currentPage > 1) {
        currentPage -= 1;
        refreshPage();
      }
    });
    app.querySelector('#d5-next')?.addEventListener('click', () => {
      if (currentPage < totalPages) {
        currentPage += 1;
        refreshPage();
      }
    });
  } catch (err) {
    if (err instanceof ApiClientError && err.status === 401) {
      navigate('/admin/masuk', true);
    }
  }
}

/**
 * D6 Pengaturan (Desktop)
 */
export async function renderDesktopSettings(app: HTMLElement): Promise<void> {
  try {
    const s = await apiRequest<OwnerSettingsResponse>('/api/settings');
    const content = `
      <div class="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6 items-start">
        <form id="d6-settings-form" class="card-surface p-6 space-y-5">
          <div>
            <h2 class="text-base font-bold text-[var(--color-neutral-900)]">Aturan poin</h2>
            <p class="text-xs text-[var(--color-neutral-500)] mt-0.5">Perubahan berlaku untuk transaksi berikutnya.</p>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label class="font-semibold text-[var(--color-neutral-700)] block mb-1.5">Rupiah per poin (perolehan)</label>
              <div class="flex items-center rounded-[var(--radius-md)] border border-[var(--color-neutral-200)] bg-white focus-within:border-[var(--color-primary-600)] focus-within:ring-2 focus-within:ring-[var(--color-primary-100)] transition-all overflow-hidden">
                <span class="pl-3.5 pr-2.5 py-2.5 font-semibold text-[var(--color-neutral-500)] border-r border-[var(--color-neutral-200)] select-none">Rp</span>
                <input name="rupiah_per_poin" type="number" min="100" value="${s.rupiah_per_poin}" class="w-full px-3 py-2.5 text-sm font-mono-tabular font-semibold text-[var(--color-neutral-900)] outline-none bg-transparent" required />
              </div>
            </div>
            <div>
              <label class="font-semibold text-[var(--color-neutral-700)] block mb-1.5">Nilai tukar poin</label>
              <div class="flex items-center rounded-[var(--radius-md)] border border-[var(--color-neutral-200)] bg-white focus-within:border-[var(--color-primary-600)] focus-within:ring-2 focus-within:ring-[var(--color-primary-100)] transition-all overflow-hidden">
                <span class="pl-3.5 pr-2.5 py-2.5 font-semibold text-[var(--color-neutral-500)] border-r border-[var(--color-neutral-200)] select-none">Rp</span>
                <input name="nilai_tukar_poin" type="number" min="1" value="${s.nilai_tukar_poin}" class="w-full px-3 py-2.5 text-sm font-mono-tabular font-semibold text-[var(--color-neutral-900)] outline-none bg-transparent" required />
              </div>
            </div>
            <div>
              <label class="font-semibold text-[var(--color-neutral-700)] block mb-1.5">Batas potongan per transaksi</label>
              <div id="d6-batas-wrap" class="flex items-center rounded-[var(--radius-md)] border border-[var(--color-neutral-200)] bg-white focus-within:border-[var(--color-primary-600)] focus-within:ring-2 focus-within:ring-[var(--color-primary-100)] transition-all overflow-hidden">
                <input id="d6-batas-input" name="batas_potongan_persen" type="number" min="1" value="${s.batas_potongan_persen}" class="w-full px-3.5 py-2.5 text-sm font-mono-tabular font-semibold text-[var(--color-neutral-900)] outline-none bg-transparent" required />
                <span class="pr-3.5 font-medium text-[var(--color-neutral-500)] select-none">%</span>
              </div>
              <p id="d6-batas-err" class="hidden text-[11px] font-medium text-[var(--color-danger-600)] mt-1">Maksimal 100%.</p>
            </div>
            <div>
              <label class="font-semibold text-[var(--color-neutral-700)] block mb-1.5">Masa berlaku poin</label>
              <div class="flex items-center rounded-[var(--radius-md)] border border-[var(--color-neutral-200)] bg-white focus-within:border-[var(--color-primary-600)] focus-within:ring-2 focus-within:ring-[var(--color-primary-100)] transition-all overflow-hidden">
                <input name="masa_berlaku_hari" type="number" min="1" value="${s.masa_berlaku_hari}" class="w-full px-3.5 py-2.5 text-sm font-mono-tabular font-semibold text-[var(--color-neutral-900)] outline-none bg-transparent" required />
                <span class="pr-3.5 font-medium text-[var(--color-neutral-500)] select-none">hari</span>
              </div>
            </div>
            <div>
              <label class="font-semibold text-[var(--color-neutral-700)] block mb-1.5">Batas pengingat</label>
              <div class="flex items-center rounded-[var(--radius-md)] border border-[var(--color-neutral-200)] bg-white focus-within:border-[var(--color-primary-600)] focus-within:ring-2 focus-within:ring-[var(--color-primary-100)] transition-all overflow-hidden">
                <input name="batas_pengingat_hari" type="number" min="1" value="${s.batas_pengingat_hari}" class="w-full px-3.5 py-2.5 text-sm font-mono-tabular font-semibold text-[var(--color-neutral-900)] outline-none bg-transparent" required />
                <span class="pr-3.5 font-medium text-[var(--color-neutral-500)] select-none">hari</span>
              </div>
            </div>
          </div>

          <div class="pt-1 space-y-3">
            <div class="text-[11px] font-semibold tracking-wider text-[var(--color-neutral-400)] uppercase">KARTU FISIK</div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label class="font-semibold text-[var(--color-neutral-700)] block mb-1.5">Harga Kartu E-money Custom</label>
                <div class="flex items-center rounded-[var(--radius-md)] border border-[var(--color-neutral-200)] bg-white focus-within:border-[var(--color-primary-600)] focus-within:ring-2 focus-within:ring-[var(--color-primary-100)] transition-all overflow-hidden">
                  <input name="harga_emoney_poin" type="number" min="1" value="${s.harga_emoney_poin}" class="w-full px-3.5 py-2.5 text-sm font-mono-tabular font-semibold text-[var(--color-neutral-900)] outline-none bg-transparent" required />
                  <span class="pr-3.5 font-medium text-[var(--color-neutral-500)] select-none">poin</span>
                </div>
              </div>
              <div>
                <label class="font-semibold text-[var(--color-neutral-700)] block mb-1.5">Harga Tag Lanyard</label>
                <div class="flex items-center rounded-[var(--radius-md)] border border-[var(--color-neutral-200)] bg-white focus-within:border-[var(--color-primary-600)] focus-within:ring-2 focus-within:ring-[var(--color-primary-100)] transition-all overflow-hidden">
                  <input name="harga_tag_poin" type="number" min="1" value="${s.harga_tag_poin}" class="w-full px-3.5 py-2.5 text-sm font-mono-tabular font-semibold text-[var(--color-neutral-900)] outline-none bg-transparent" required />
                  <span class="pr-3.5 font-medium text-[var(--color-neutral-500)] select-none">poin</span>
                </div>
              </div>
              <div>
                <label class="font-semibold text-[var(--color-neutral-700)] block mb-1.5">Harga Paket Kartu + Tag</label>
                <div class="flex items-center rounded-[var(--radius-md)] border border-[var(--color-neutral-200)] bg-white focus-within:border-[var(--color-primary-600)] focus-within:ring-2 focus-within:ring-[var(--color-primary-100)] transition-all overflow-hidden">
                  <input name="harga_paket_poin" type="number" min="1" value="${s.harga_paket_poin}" class="w-full px-3.5 py-2.5 text-sm font-mono-tabular font-semibold text-[var(--color-neutral-900)] outline-none bg-transparent" required />
                  <span class="pr-3.5 font-medium text-[var(--color-neutral-500)] select-none">poin</span>
                </div>
              </div>
            </div>
          </div>

          <div class="rounded-[var(--radius-md)] bg-[var(--color-primary-50)] text-[var(--color-primary-800)] px-3.5 py-2.5 text-xs flex items-center gap-2.5">
            <svg viewBox="0 0 24 24" class="w-4 h-4 shrink-0 text-[var(--color-primary-600)]" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>
            <span>Poin segera hangus (30 hari) bersifat tetap.</span>
          </div>

          <p id="d6-msg" class="hidden text-xs font-medium"></p>

          <div class="pt-3 border-t border-[var(--color-neutral-100)] flex justify-end">
            <button id="d6-save-btn" type="submit" class="btn-pill btn-primary px-6 text-xs font-semibold">Simpan pengaturan</button>
          </div>
        </form>

        <aside class="card-surface p-5 space-y-3">
          <h2 class="text-sm font-bold text-[var(--color-neutral-900)]">Keamanan</h2>
          <div class="divide-y divide-[var(--color-neutral-100)]">
            <button id="d6-open-pin-modal" type="button" class="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-[var(--color-neutral-50)] -mx-2 px-2 rounded-[var(--radius-md)] transition-colors cursor-pointer">
              <span class="flex items-center gap-3">
                <span class="w-8 h-8 rounded-full bg-[var(--color-primary-50)] text-[var(--color-primary-600)] flex items-center justify-center shrink-0">
                  <svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.5" cy="15.5" r="4.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/></svg>
                </span>
                <span class="text-xs font-semibold text-[var(--color-neutral-900)]">Ubah PIN admin</span>
              </span>
              <svg viewBox="0 0 24 24" class="w-4 h-4 text-[var(--color-neutral-400)]" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
            </button>

            <button id="d6-logout-btn" type="button" class="w-full py-3 flex items-center gap-3 text-left hover:bg-red-50/70 -mx-2 px-2 rounded-[var(--radius-md)] transition-colors cursor-pointer">
              <span class="w-8 h-8 rounded-full bg-red-50 text-[var(--color-danger-600)] flex items-center justify-center shrink-0">
                <svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
              </span>
              <span class="text-xs font-semibold text-[var(--color-danger-600)]">Keluar</span>
            </button>
          </div>
          <p class="text-[11px] text-[var(--color-neutral-400)] pt-1">ZapatoCare Member - Versi 1.0</p>
        </aside>
      </div>
    `;

    app.innerHTML = renderDesktopShell('pengaturan', 'Pengaturan', content);
    bindShellLogout(app);

    const showToast = (text: string) => {
      app.querySelector('#d6-toast')?.remove();
      const toast = document.createElement('div');
      toast.id = 'd6-toast';
      toast.className =
        'fixed top-5 left-1/2 -translate-x-1/2 z-50 bg-[var(--color-neutral-900)] text-white px-4 py-2 rounded-full text-xs font-semibold shadow-xl flex items-center gap-2 transition-opacity duration-200';
      toast.innerHTML = `<svg viewBox="0 0 24 24" class="w-3.5 h-3.5 text-emerald-400" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg><span>${escapeHtml(text)}</span>`;
      app.appendChild(toast);
      setTimeout(() => {
        toast.classList.add('opacity-0');
        setTimeout(() => toast.remove(), 200);
      }, 2000);
    };

    const batasInput = app.querySelector<HTMLInputElement>('#d6-batas-input');
    const batasWrap = app.querySelector<HTMLElement>('#d6-batas-wrap');
    const batasErr = app.querySelector<HTMLElement>('#d6-batas-err');
    const saveBtn = app.querySelector<HTMLButtonElement>('#d6-save-btn');

    const validateBatas = (): boolean => {
      const val = Number(batasInput?.value ?? 0);
      const invalid = val > 100 || val < 1;
      batasWrap?.classList.toggle('border-[var(--color-danger-500)]', invalid);
      if (batasErr) {
        batasErr.textContent = val > 100 ? 'Maksimal 100%.' : 'Minimal 1%.';
        batasErr.classList.toggle('hidden', !invalid);
      }
      if (saveBtn) saveBtn.disabled = invalid;
      return !invalid;
    };
    batasInput?.addEventListener('input', validateBatas);

    app.querySelector('#d6-settings-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!validateBatas()) return;
      const fd = new FormData(e.currentTarget as HTMLFormElement);
      const payload = Object.fromEntries(Array.from(fd.entries()).map(([k, v]) => [k, Number(v)]));
      const msgEl = app.querySelector<HTMLElement>('#d6-msg');
      try {
        await apiRequest('/api/settings', { method: 'PUT', body: payload });
        msgEl?.classList.add('hidden');
        showToast('Pengaturan disimpan');
      } catch (err) {
        if (msgEl) {
          msgEl.textContent = err instanceof Error ? err.message : 'Gagal menyimpan.';
          msgEl.className = 'text-xs font-medium text-[var(--color-danger-600)]';
        }
      }
    });

    app.querySelector('#d6-logout-btn')?.addEventListener('click', () => {
      const m = document.createElement('div');
      m.className = 'fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-6';
      m.innerHTML = `
        <div class="card-surface p-7 w-[410px] max-w-full space-y-4 shadow-2xl relative">
          <button id="d6-lo-x" type="button" aria-label="Tutup" class="absolute right-5 top-5 w-7 h-7 rounded-full hover:bg-[var(--color-neutral-100)] text-[var(--color-neutral-500)] flex items-center justify-center cursor-pointer">
            <svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>
          <h3 class="text-base font-bold text-[var(--color-neutral-900)]">Keluar dari akun?</h3>
          <p class="text-xs text-[var(--color-neutral-600)]">Kamu perlu memasukkan PIN admin lagi.</p>
          <div class="flex justify-end gap-2.5 pt-1">
            <button id="d6-lo-cancel" type="button" class="btn-pill btn-ghost px-5">Batal</button>
            <button id="d6-lo-confirm" type="button" class="btn-pill bg-[var(--color-danger-600)] hover:bg-[var(--color-danger-700)] text-white px-5 font-semibold">Keluar</button>
          </div>
        </div>
      `;
      app.appendChild(m);
      m.querySelector('#d6-lo-x')?.addEventListener('click', () => m.remove());
      m.querySelector('#d6-lo-cancel')?.addEventListener('click', () => m.remove());
      m.addEventListener('click', (e) => {
        if (e.target === m) m.remove();
      });
      m.querySelector('#d6-lo-confirm')?.addEventListener('click', async () => {
        await apiRequest('/api/auth/logout', { method: 'POST' });
        m.remove();
        navigate('/admin/masuk', true);
      });
    });

    app.querySelector('#d6-open-pin-modal')?.addEventListener('click', () => {
      let pinLama = '';
      const m = document.createElement('div');
      m.className = 'fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-6';
      m.innerHTML = `<div id="d6-pin-box" class="card-surface p-7 w-[430px] max-w-full space-y-5 shadow-2xl relative"></div>`;
      app.appendChild(m);
      const box = m.querySelector<HTMLElement>('#d6-pin-box')!;
      m.addEventListener('click', (e) => {
        if (e.target === m) m.remove();
      });

      const isWeakPin = (p: string) =>
        p === pinLama ||
        '0123456789'.includes(p) ||
        '9876543210'.includes(p) ||
        new Set(p.split('')).size === 1;

      const renderStep1 = (errorMsg?: string) => {
        box.innerHTML = `
          <button id="d6-pm-x" type="button" aria-label="Tutup" class="absolute right-5 top-5 w-7 h-7 rounded-full hover:bg-[var(--color-neutral-100)] text-[var(--color-neutral-500)] flex items-center justify-center cursor-pointer">
            <svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>
          <div>
            <h3 class="text-base font-bold text-[var(--color-neutral-900)]">Masukkan PIN lama</h3>
            <p class="text-xs text-[var(--color-neutral-500)] mt-1">Verifikasi PIN admin saat ini sebelum membuat PIN baru.</p>
          </div>
          ${renderPinBoxesHtml('d6-pm-lama', 'PIN lama')}
          <p id="d6-pm1-err" class="${errorMsg ? '' : 'hidden'} text-xs font-medium text-[var(--color-danger-600)]">${escapeHtml(errorMsg ?? '')}</p>
          <div class="flex justify-end gap-2.5 pt-1">
            <button id="d6-pm-cancel" type="button" class="btn-pill btn-ghost px-5">Batal</button>
            <button id="d6-pm-next" type="button" class="btn-pill btn-primary px-5 font-semibold" disabled>Lanjut</button>
          </div>
        `;
        box.querySelector('#d6-pm-x')?.addEventListener('click', () => m.remove());
        box.querySelector('#d6-pm-cancel')?.addEventListener('click', () => m.remove());
        const nextBtn = box.querySelector<HTMLButtonElement>('#d6-pm-next')!;
        const err1El = box.querySelector<HTMLElement>('#d6-pm1-err')!;
        const oldInput = wirePinBoxes(box, 'd6-pm-lama', (val) => {
          nextBtn.disabled = val.length !== 6;
        });
        if (errorMsg) {
          box.querySelectorAll('[data-pin-box]').forEach((b) => b.classList.add('border-[var(--color-danger-500)]'));
        }
        nextBtn.addEventListener('click', async () => {
          const val = oldInput?.value ?? '';
          if (val.length !== 6) return;
          nextBtn.disabled = true;
          nextBtn.textContent = 'Memverifikasi...';
          try {
            await apiRequest('/api/owner/masuk', {
              method: 'POST',
              body: { pin: val },
            });
            pinLama = val;
            renderStep2();
          } catch (err) {
            const msg = err instanceof ApiClientError && err.status === 401
              ? 'PIN admin lama salah.'
              : err instanceof Error
                ? err.message
                : 'PIN admin lama salah.';
            err1El.textContent = msg;
            err1El.classList.remove('hidden');
            box.querySelectorAll('[data-pin-box]').forEach((b) => b.classList.add('border-[var(--color-danger-500)]'));
            nextBtn.disabled = false;
            nextBtn.textContent = 'Lanjut';
          }
        });
      };

      const renderStep2 = () => {
        box.innerHTML = `
          <button id="d6-pm-x" type="button" aria-label="Tutup" class="absolute right-5 top-5 w-7 h-7 rounded-full hover:bg-[var(--color-neutral-100)] text-[var(--color-neutral-500)] flex items-center justify-center cursor-pointer">
            <svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>
          <div>
            <h3 class="text-base font-bold text-[var(--color-neutral-900)]">Buat PIN baru</h3>
            <p class="text-xs text-[var(--color-neutral-500)] mt-1">PIN lama terverifikasi. Masukkan PIN 6 digit yang baru.</p>
          </div>
          <div class="space-y-3">
            <div>
              ${renderPinBoxesHtml('d6-pm-baru', 'PIN baru')}
              <p id="d6-pm2-err1" class="hidden text-[11px] font-medium text-[var(--color-danger-600)] mt-1"></p>
            </div>
            <div>
              ${renderPinBoxesHtml('d6-pm-ulang', 'Ulangi PIN baru')}
              <p id="d6-pm2-err2" class="hidden text-[11px] font-medium text-[var(--color-danger-600)] mt-1">PIN tidak sama.</p>
              <p class="text-[11px] text-[var(--color-neutral-500)] mt-1">Hindari tanggal lahir atau angka berurutan.</p>
            </div>
          </div>
          <div class="flex justify-end gap-2.5 pt-1">
            <button id="d6-pm-cancel" type="button" class="btn-pill btn-ghost px-5">Batal</button>
            <button id="d6-pm-save" type="button" class="btn-pill btn-primary px-5 font-semibold" disabled>Simpan PIN</button>
          </div>
        `;
        box.querySelector('#d6-pm-x')?.addEventListener('click', () => m.remove());
        box.querySelector('#d6-pm-cancel')?.addEventListener('click', () => m.remove());

        const savePinBtn = box.querySelector<HTMLButtonElement>('#d6-pm-save')!;
        const err1 = box.querySelector<HTMLElement>('#d6-pm2-err1')!;
        const err2 = box.querySelector<HTMLElement>('#d6-pm2-err2')!;

        let v1 = '';
        let v2 = '';

        const validate = () => {
          const weak = v1.length === 6 && isWeakPin(v1);
          const mismatch = v2.length === 6 && v1.length === 6 && v1 !== v2;

          err1.textContent = 'PIN baru tidak boleh sama dengan PIN lama atau angka berurutan.';
          err1.classList.toggle('hidden', !weak);
          err2.classList.toggle('hidden', !mismatch);

          savePinBtn.disabled = !(v1.length === 6 && v2.length === 6 && !weak && !mismatch);
        };

        wirePinBoxes(box, 'd6-pm-baru', (val) => {
          v1 = val;
          validate();
        });
        wirePinBoxes(box, 'd6-pm-ulang', (val) => {
          v2 = val;
          validate();
        });

        savePinBtn.addEventListener('click', async () => {
          savePinBtn.disabled = true;
          try {
            await apiRequest('/api/owner/ubah-pin', {
              method: 'POST',
              body: { pin_lama: pinLama, pin_baru: v1 },
            });
            m.remove();
            showToast('PIN diperbarui');
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Gagal mengubah PIN.';
            if (err instanceof ApiClientError && err.status === 401) {
              renderStep1(msg);
            } else {
              err1.textContent = msg;
              err1.classList.remove('hidden');
              savePinBtn.disabled = false;
            }
          }
        });
      };

      renderStep1();
    });
  } catch (err) {
    if (err instanceof ApiClientError && err.status === 401) {
      navigate('/admin/masuk', true);
    }
  }
}
