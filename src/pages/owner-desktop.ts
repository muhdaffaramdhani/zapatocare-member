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
  renderLogoLockup,
  renderPinBoxesHtml,
  wirePinBoxes,
} from '../components/ui.js';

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
              '/owner',
              `<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>`
            )}
            ${navItem(
              'member',
              'Daftar Member',
              '/owner/member',
              `<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2 20c1.2-3.5 12.8-3.5 14 0"/><circle cx="17" cy="9" r="2.5"/><path d="M16 20c.8-2.2 4.8-2.2 6 0"/></svg>`
            )}
            ${navItem(
              'pengingat',
              'Pengingat',
              '/owner/pengingat',
              `<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M18 8a6 6 0 1 0-12 0c0 7-3 7-3 7h18s-3 0-3-7"/><path d="M10 19a2 2 0 0 0 4 0"/></svg>`
            )}
            ${navItem(
              'pengaturan',
              'Pengaturan',
              '/owner/pengaturan',
              `<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`
            )}
          </nav>
        </div>

        <button id="d-logout-btn" type="button" class="btn-pill btn-ghost w-full justify-start px-4 text-[var(--color-danger-600)]">
          Keluar Admin
        </button>
      </aside>

      <div class="flex-1 min-w-0 flex flex-col">
        <header class="h-[72px] glass-blur border-b border-[var(--color-neutral-100)] px-8 flex items-center justify-between sticky top-0 z-20">
          <h1 class="text-xl font-bold tracking-tight">${escapeHtml(title)}</h1>
          <div class="flex items-center gap-3">
            ${actionHtml}
            <div class="w-9 h-9 rounded-full bg-gradient-to-br from-[var(--color-primary-500)] to-[var(--color-primary-700)] text-white font-semibold text-sm flex items-center justify-center">
              O
            </div>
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
  app.querySelector('#d-logout-btn')?.addEventListener('click', async () => {
    await apiRequest('/api/owner/keluar', { method: 'POST' });
    navigate('/owner/masuk', true);
  });
}

/**
 * D0 Masuk Admin (Split 2 Panel)
 */
export function renderDesktopLogin(app: HTMLElement): void {
  app.innerHTML = `
    <div class="min-h-screen grid grid-cols-2">
      <section
        class="p-16 flex flex-col justify-end text-white relative overflow-hidden"
        style="background: linear-gradient(129deg, var(--color-primary-800) 0%, var(--color-primary-600) 55%, var(--color-primary-500) 100%);"
      >
        <div class="relative z-10 space-y-6 max-w-md">
          <img src="/assets/logo.png" alt="Zapatocare" class="w-[72px] h-[72px] rounded-full bg-white p-1 shadow-md" />
          <div class="space-y-3">
            <h1 class="text-5xl font-extrabold tracking-tight leading-tight">Zapatocare Admin</h1>
            <p class="text-sm text-white/80">Kelola member, poin, dan transaksi dari satu tempat.</p>
          </div>
        </div>
      </section>

      <section class="flex items-center justify-center p-12 bg-[var(--color-neutral-25)]">
        <form id="d0-form" class="card-surface p-10 w-[440px] space-y-6">
          <div class="space-y-1.5">
            <h2 class="text-2xl font-bold tracking-tight">Masuk sebagai admin</h2>
            <p class="text-sm text-[var(--color-neutral-600)]">Masukkan PIN owner untuk membuka dashboard.</p>
          </div>

          ${renderPinBoxesHtml('d0-pin', 'PIN Owner (6 digit)')}
          <p id="d0-error" class="hidden text-xs font-medium text-[var(--color-danger-600)]"></p>
          <button id="d0-submit" type="submit" class="btn-pill btn-primary w-full">Masuk</button>
        </form>
      </section>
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
      navigate('/owner', true);
    } catch (err) {
      errEl.textContent = err instanceof Error ? err.message : 'PIN owner salah.';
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
  app.innerHTML = renderDesktopShell('dashboard', 'Dashboard', `<p class="text-sm text-[var(--color-neutral-500)]">Memuat dashboard...</p>`);
  bindShellLogout(app);

  try {
    const data = await apiRequest<OwnerDashboardResponse>('/api/owner/dashboard');
    const maxTx = Math.max(1, ...data.grafik_mingguan.map((g) => g.transaksi));

    const content = `
      <section class="grid grid-cols-4 gap-5">
        <div class="card-surface p-5 space-y-3">
          <div class="w-10 h-10 rounded-[var(--radius-md)] bg-[var(--color-primary-500)] text-white flex items-center justify-center font-bold">Rp</div>
          <div>
            <p class="text-xs text-[var(--color-neutral-500)]">Omzet bulan ini</p>
            <p class="text-2xl font-bold font-mono-tabular mt-0.5">${formatRupiah(data.kpi.omzet_bulan_ini)}</p>
          </div>
        </div>
        <div class="card-surface p-5 space-y-3">
          <div class="w-10 h-10 rounded-[var(--radius-md)] bg-[var(--color-amber-500)] text-white flex items-center justify-center font-bold">#</div>
          <div>
            <p class="text-xs text-[var(--color-neutral-500)]">Transaksi bulan ini</p>
            <p class="text-2xl font-bold font-mono-tabular mt-0.5">${data.kpi.transaksi_bulan_ini}</p>
          </div>
        </div>
        <div class="card-surface p-5 space-y-3">
          <div class="w-10 h-10 rounded-[var(--radius-md)] bg-[var(--color-info-600)] text-white flex items-center justify-center font-bold">M</div>
          <div>
            <p class="text-xs text-[var(--color-neutral-500)]">Member aktif</p>
            <p class="text-2xl font-bold font-mono-tabular mt-0.5">${data.kpi.member_aktif}</p>
          </div>
        </div>
        <div class="card-surface p-5 space-y-3">
          <div class="w-10 h-10 rounded-[var(--radius-md)] bg-[var(--color-warning-700)] text-white flex items-center justify-center font-bold">P</div>
          <div>
            <p class="text-xs text-[var(--color-neutral-500)]">Poin beredar</p>
            <p class="text-2xl font-bold font-mono-tabular mt-0.5">${formatPoin(data.kpi.poin_beredar)}</p>
          </div>
        </div>
      </section>

      <section class="grid grid-cols-3 gap-6">
        <div class="card-surface p-6 col-span-2 space-y-4">
          <div class="flex items-center justify-between">
            <h2 class="text-base font-semibold">Transaksi per Minggu (Bulan Ini)</h2>
            <span class="text-xs text-[var(--color-neutral-500)]">${escapeHtml(data.tanggal_label)}</span>
          </div>
          <div class="grid grid-cols-4 gap-4 items-end h-52 pt-6">
            ${data.grafik_mingguan
              .map((w) => {
                const pct = Math.max(8, Math.round((w.transaksi / maxTx) * 100));
                return `
                  <div class="flex flex-col items-center gap-2 h-full justify-end">
                    <span class="text-xs font-mono-tabular font-semibold text-[var(--color-neutral-600)]">${w.transaksi} tx</span>
                    <div class="w-full max-w-[64px] rounded-t-[var(--radius-md)] bg-gradient-to-t from-[var(--color-primary-600)] to-[var(--color-primary-400,#4d94db)] transition-all" style="height: ${pct}%;"></div>
                    <span class="text-xs font-medium text-[var(--color-neutral-600)]">${escapeHtml(w.label)}</span>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>

        <div class="card-surface p-6 space-y-4">
          <div class="flex items-center justify-between">
            <h2 class="text-base font-semibold">Perlu Diingatkan (${data.kpi.perlu_diingatkan})</h2>
            <button type="button" data-nav="/owner/pengingat" class="text-xs font-semibold text-[var(--color-primary-600)] cursor-pointer">Lihat semua</button>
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

    app.innerHTML = renderDesktopShell(
      'dashboard',
      'Dashboard',
      content,
      `<button type="button" data-nav="/owner/member" class="btn-pill btn-primary !min-h-[40px]">Kelola Member</button>`
    );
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
      navigate('/owner/masuk', true);
    }
  }
}

/**
 * D7 Modal Buat Member (Desktop)
 */
function openDesktopCreateMemberModal(app: HTMLElement, onCreated: () => void): void {
  const modal = document.createElement('div');
  modal.className = 'fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-6';
  modal.innerHTML = `
    <div class="card-surface p-8 w-[560px] max-w-full space-y-5">
      <div class="flex items-center justify-between">
        <h2 class="text-lg font-bold">Tambah Member Baru</h2>
        <button id="d7-close" type="button" class="w-9 h-9 rounded-full hover:bg-[var(--color-neutral-50)] cursor-pointer">✕</button>
      </div>
      <form id="d7-form" class="space-y-4">
        <div class="space-y-1.5">
          <label class="text-xs font-semibold">Nama Pelanggan</label>
          <input id="d7-nama" type="text" maxlength="40" placeholder="Contoh: Raka Pratama" class="input-field" required />
        </div>
        <p id="d7-err" class="hidden text-xs text-[var(--color-danger-600)]"></p>
        <div class="flex justify-end gap-2">
          <button id="d7-cancel" type="button" class="btn-pill btn-ghost">Batal</button>
          <button id="d7-submit" type="submit" class="btn-pill btn-primary">Buat Member</button>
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

  modal.querySelector('#d7-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nama = modal.querySelector<HTMLInputElement>('#d7-nama')?.value.trim() ?? '';
    const errEl = modal.querySelector<HTMLElement>('#d7-err');
    const btn = modal.querySelector<HTMLButtonElement>('#d7-submit');
    if (!btn || !errEl) return;
    btn.disabled = true;
    btn.textContent = 'Membuat...';

    try {
      const created = await apiRequest<{ kode: string; nama: string; link_kartu: string; qr: string }>(
        '/api/members',
        { method: 'POST', body: { nama } }
      );
      const qrDataUrl = await QRCode.toDataURL(created.qr, { width: 200, margin: 1 });
      const fullLink = `${window.location.origin}${created.link_kartu}`;

      modal.querySelector('.card-surface')!.innerHTML = `
        <div class="text-center space-y-4">
          <h2 class="text-lg font-bold">Member Berhasil Dibuat</h2>
          <p class="text-sm font-semibold">${escapeHtml(created.nama)}</p>
          <img src="${qrDataUrl}" alt="QR" class="w-40 h-40 mx-auto rounded-[var(--radius-md)] border border-[var(--color-neutral-100)]" />
          <div class="font-mono-tabular font-bold text-lg text-[var(--color-primary-600)]">${escapeHtml(created.kode)}</div>
          <p class="text-xs text-[var(--color-neutral-500)] break-all">${escapeHtml(fullLink)}</p>
          <div class="flex justify-center gap-2 pt-2">
            <button id="d7-copy" type="button" class="btn-pill btn-secondary">Salin Link</button>
            <button id="d7-done" type="button" class="btn-pill btn-primary">Selesai</button>
          </div>
        </div>
      `;
      modal.querySelector('#d7-copy')?.addEventListener('click', async (ev) => {
        await navigator.clipboard.writeText(fullLink);
        (ev.currentTarget as HTMLButtonElement).textContent = 'Tersalin!';
      });
      modal.querySelector('#d7-done')?.addEventListener('click', () => {
        close();
        onCreated();
      });
    } catch (err) {
      errEl.textContent = err instanceof Error ? err.message : 'Gagal membuat member.';
      errEl.classList.remove('hidden');
      btn.disabled = false;
      btn.textContent = 'Buat Member';
    }
  });
}

/**
 * D2 Daftar Member (DataTable)
 */
export async function renderDesktopMembers(app: HTMLElement): Promise<void> {
  let q = '';
  let filter: 'semua' | 'perlu' = 'semua';

  const loadRows = async () => {
    try {
      const res = await apiRequest<{ items: MemberSummaryItem[]; total: number }>(
        `/api/members?q=${encodeURIComponent(q)}&filter=${filter}`
      );
      const tbody = app.querySelector('#d2-tbody');
      if (!tbody) return;

      if (res.items.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" class="py-10 text-center text-sm text-[var(--color-neutral-500)]">Member tidak ditemukan.</td></tr>`;
        return;
      }

      tbody.innerHTML = res.items
        .map(
          (m) => `
            <tr class="hover:bg-[var(--color-neutral-25)]">
              <td class="py-3.5 font-semibold">${escapeHtml(m.nama)}</td>
              <td class="py-3.5 font-mono-tabular text-xs font-semibold text-[var(--color-primary-700)]">${escapeHtml(m.kode)}</td>
              <td class="py-3.5 font-mono-tabular font-semibold">${formatPoin(m.poin_aktif)}</td>
              <td class="py-3.5 text-xs text-[var(--color-neutral-600)]">${m.order_terakhir ? `${formatTanggal(m.order_terakhir)} (${m.hari_sejak_order ?? 0}h)` : 'Belum pernah'}</td>
              <td class="py-3.5">
                <span class="badge-pill ${m.status === 'aktif' ? 'bg-[var(--color-success-100)] text-[var(--color-success-700)]' : 'bg-[var(--color-danger-100)] text-[var(--color-danger-600)]'}">${m.status}</span>
              </td>
              <td class="py-3.5 text-right">
                <button type="button" data-nav="/owner/member/${escapeHtml(m.kode)}" class="btn-pill btn-secondary !min-h-[34px] !px-3.5 text-xs">Detail</button>
              </td>
            </tr>
          `
        )
        .join('');
      bindNavButtons(app);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        navigate('/owner/masuk', true);
      }
    }
  };

  const content = `
    <div class="flex items-center justify-between gap-4">
      <input id="d2-search" type="search" placeholder="Cari nama atau kode ZC-..." class="input-field max-w-sm" />
      <div class="segmented-control">
        <button type="button" data-filter="semua" class="segmented-item is-active">Semua</button>
        <button type="button" data-filter="perlu" class="segmented-item">Perlu diingatkan</button>
      </div>
    </div>

    <div class="card-surface overflow-hidden">
      <table class="w-full text-sm text-left">
        <thead class="bg-[var(--color-neutral-25)] text-xs text-[var(--color-neutral-500)] border-b border-[var(--color-neutral-100)]">
          <tr>
            <th class="px-5 py-3.5 font-semibold">Nama</th>
            <th class="px-5 py-3.5 font-semibold">Kode</th>
            <th class="px-5 py-3.5 font-semibold">Poin Aktif</th>
            <th class="px-5 py-3.5 font-semibold">Order Terakhir</th>
            <th class="px-5 py-3.5 font-semibold">Status</th>
            <th class="px-5 py-3.5 font-semibold text-right">Aksi</th>
          </tr>
        </thead>
        <tbody id="d2-tbody" class="divide-y divide-[var(--color-neutral-100)] [&>tr>td]:px-5">
          <tr><td colspan="6" class="py-10 text-center text-sm text-[var(--color-neutral-500)]">Memuat...</td></tr>
        </tbody>
      </table>
    </div>
  `;

  app.innerHTML = renderDesktopShell(
    'member',
    'Daftar Member',
    content,
    `<button id="d2-new-btn" type="button" class="btn-pill btn-primary !min-h-[40px]">+ Tambah Member</button>`
  );
  bindShellLogout(app);

  app.querySelector('#d2-new-btn')?.addEventListener('click', () => {
    openDesktopCreateMemberModal(app, () => void loadRows());
  });

  let timer: ReturnType<typeof setTimeout> | null = null;
  app.querySelector<HTMLInputElement>('#d2-search')?.addEventListener('input', (e) => {
    q = (e.target as HTMLInputElement).value;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void loadRows(), 250);
  });

  app.querySelectorAll<HTMLElement>('[data-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const f = btn.getAttribute('data-filter');
      if (f === 'semua' || f === 'perlu') {
        filter = f;
        app.querySelectorAll('[data-filter]').forEach((b) => b.classList.toggle('is-active', b === btn));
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

    const content = `
      <div class="grid grid-cols-3 gap-6 items-start">
        <div class="space-y-4">
          <div class="member-card-hero p-6 space-y-4">
            <div class="relative z-10 flex items-center justify-between">
              <div>
                <div class="text-xs text-white/80">KODE MEMBER</div>
                <div class="font-mono-tabular font-bold text-base">${escapeHtml(data.kode)}</div>
              </div>
              <span class="badge-pill bg-white/20 text-white">${data.status}</span>
            </div>
            <div class="relative z-10 flex items-end justify-between gap-3">
              <div>
                <div class="text-xs text-white/80">Poin aktif</div>
                <div class="text-3xl font-bold font-mono-tabular">${formatPoin(data.poin_aktif)}</div>
                <div class="text-xs text-white/90">Setara ${formatRupiah(data.setara_potongan)}</div>
              </div>
              <img src="${qrDataUrl}" alt="QR" class="w-20 h-20 rounded-[var(--radius-md)] bg-white p-1" />
            </div>
          </div>

          <div class="card-surface p-5 space-y-2.5">
            <button id="d3-open-tx" type="button" class="btn-pill btn-primary w-full" ${data.status !== 'aktif' ? 'disabled' : ''}>Catat Transaksi</button>
            <button id="d3-open-card" type="button" class="btn-pill btn-secondary w-full" ${data.status !== 'aktif' ? 'disabled' : ''}>Terbitkan Kartu Fisik</button>
            <div class="grid grid-cols-2 gap-2">
              <button id="d3-dl-horiz" type="button" class="btn-pill btn-ghost text-xs">Cetak Kartu (H)</button>
              <button id="d3-dl-vert" type="button" class="btn-pill btn-ghost text-xs">Cetak Tag (V)</button>
              <button id="d3-open-edit" type="button" class="btn-pill btn-ghost">Ubah Info</button>
              <button id="d3-reset-pin" type="button" class="btn-pill btn-ghost">Reset PIN</button>
            </div>
            <p id="d3-fb" class="hidden text-xs font-medium text-[var(--color-success-700)] pt-1"></p>
          </div>
        </div>

        <div class="col-span-2 space-y-6">
          <section class="card-surface p-6 space-y-3">
            <h2 class="text-base font-semibold">Kartu Fisik</h2>
            ${
              data.kartu_fisik.length === 0
                ? `<p class="text-xs text-[var(--color-neutral-500)]">Belum ada kartu fisik diterbitkan.</p>`
                : `<div class="divide-y divide-[var(--color-neutral-100)]">
                    ${data.kartu_fisik
                      .map(
                        (k) => `
                          <div class="py-3 flex items-center justify-between">
                            <div>
                              <div class="text-sm font-semibold">${labelJenisKartu(k.jenis)}</div>
                              <div class="text-xs text-[var(--color-neutral-500)]">${k.cara === 'poin' ? formatPoin(k.poin_dipakai) : 'Tunai'} · ${formatTanggal(k.dicatat_pada)}</div>
                            </div>
                            <select data-kartu-status="${k.id}" class="text-xs font-semibold border border-[var(--color-neutral-200)] rounded-[var(--radius-md)] px-3 py-1.5 bg-white">
                              <option value="dipesan" ${k.status === 'dipesan' ? 'selected' : ''}>Dipesan</option>
                              <option value="diserahkan" ${k.status === 'diserahkan' ? 'selected' : ''}>Diserahkan</option>
                              <option value="hilang" ${k.status === 'hilang' ? 'selected' : ''}>Hilang</option>
                            </select>
                          </div>
                        `
                      )
                      .join('')}
                  </div>`
            }
          </section>

          <section class="card-surface p-6 space-y-3">
            <h2 class="text-base font-semibold">Riwayat Transaksi (${data.riwayat.length})</h2>
            <table class="w-full text-sm text-left">
              <thead class="text-xs text-[var(--color-neutral-500)] border-b border-[var(--color-neutral-100)]">
                <tr>
                  <th class="py-2">Tanggal</th>
                  <th class="py-2">Metode</th>
                  <th class="py-2 text-right">Harga Jasa</th>
                  <th class="py-2 text-right">Potongan</th>
                  <th class="py-2 text-right">Total Bayar</th>
                  <th class="py-2 text-right">Sisa Poin</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[var(--color-neutral-100)]">
                ${
                  data.riwayat.length === 0
                    ? `<tr><td colspan="6" class="py-6 text-center text-xs text-[var(--color-neutral-500)]">Belum ada transaksi.</td></tr>`
                    : data.riwayat
                        .map(
                          (tx) => `
                            <tr>
                              <td class="py-2.5 text-xs">${formatTanggal(tx.tanggal)}</td>
                              <td class="py-2.5 text-xs uppercase font-semibold">${tx.metode}</td>
                              <td class="py-2.5 text-right font-mono-tabular">${formatRupiah(tx.harga_jasa)}</td>
                              <td class="py-2.5 text-right font-mono-tabular">${tx.potongan_rupiah > 0 ? formatRupiah(-tx.potongan_rupiah) : 'Rp0'}</td>
                              <td class="py-2.5 text-right font-mono-tabular font-semibold">${formatRupiah(tx.nominal)}</td>
                              <td class="py-2.5 text-right font-mono-tabular text-xs">${tx.sisa_poin} / +${tx.poin_didapat}</td>
                            </tr>
                          `
                        )
                        .join('')
                }
              </tbody>
            </table>
          </section>
        </div>
      </div>
    `;

    app.innerHTML = renderDesktopShell(
      'member',
      data.nama,
      content,
      `<button type="button" data-nav="/owner/member" class="btn-pill btn-ghost !min-h-[40px]">← Daftar Member</button>`
    );
    bindShellLogout(app);

    app.querySelector('#d3-open-tx')?.addEventListener('click', () => openDesktopTransaksiSheet(app, data));

    app.querySelector('#d3-dl-horiz')?.addEventListener('click', () => {
      void downloadPrintableCardPng({
        kode: data.kode,
        nama: data.nama,
        qrPayload: data.qr,
        orientation: 'horizontal',
      });
    });

    app.querySelector('#d3-dl-vert')?.addEventListener('click', () => {
      void downloadPrintableCardPng({
        kode: data.kode,
        nama: data.nama,
        qrPayload: data.qr,
        orientation: 'vertical',
      });
    });

    app.querySelector('#d3-reset-pin')?.addEventListener('click', async () => {
      await apiRequest(`/api/members/${encodeURIComponent(data.kode)}/reset-pin`, { method: 'POST' });
      const fb = app.querySelector<HTMLElement>('#d3-fb');
      if (fb) {
        fb.textContent = 'PIN member berhasil direset.';
        fb.classList.remove('hidden');
      }
    });

    app.querySelectorAll<HTMLSelectElement>('[data-kartu-status]').forEach((sel) => {
      sel.addEventListener('change', async () => {
        const id = sel.getAttribute('data-kartu-status');
        if (!id) return;
        await apiRequest(`/api/kartu/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body: { status: sel.value },
        });
        void renderDesktopMemberDetail(app, data.kode);
      });
    });

    app.querySelector('#d3-open-edit')?.addEventListener('click', () => {
      const m = document.createElement('div');
      m.className = 'fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-6';
      m.innerHTML = `
        <form class="card-surface p-6 w-[440px] space-y-4">
          <h3 class="text-base font-bold">Ubah Info Member</h3>
          <div><label class="text-xs font-semibold block mb-1">Nama</label><input id="d3-nama" type="text" maxlength="40" value="${escapeHtml(data.nama)}" class="input-field" required /></div>
          <div><label class="text-xs font-semibold block mb-1">Status</label><select id="d3-status" class="input-field"><option value="aktif" ${data.status === 'aktif' ? 'selected' : ''}>Aktif</option><option value="nonaktif" ${data.status === 'nonaktif' ? 'selected' : ''}>Nonaktif</option></select></div>
          <div class="flex justify-end gap-2"><button id="d3-ec" type="button" class="btn-pill btn-ghost">Batal</button><button type="submit" class="btn-pill btn-primary">Simpan</button></div>
        </form>
      `;
      app.appendChild(m);
      m.querySelector('#d3-ec')?.addEventListener('click', () => m.remove());
      m.querySelector('form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        await apiRequest(`/api/members/${encodeURIComponent(data.kode)}`, {
          method: 'PATCH',
          body: {
            nama: m.querySelector<HTMLInputElement>('#d3-nama')?.value.trim(),
            status: m.querySelector<HTMLSelectElement>('#d3-status')?.value,
          },
        });
        m.remove();
        void renderDesktopMemberDetail(app, data.kode);
      });
    });

    app.querySelector('#d3-open-card')?.addEventListener('click', () => {
      const m = document.createElement('div');
      m.className = 'fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-6';
      m.innerHTML = `
        <form class="card-surface p-6 w-[440px] space-y-4">
          <h3 class="text-base font-bold">Terbitkan Kartu Fisik</h3>
          <div><label class="text-xs font-semibold block mb-1">Jenis</label><select id="d3-kj" class="input-field"><option value="emoney_custom">Kartu E-money Custom (250 poin)</option><option value="tag_lanyard">Tag Lanyard (100 poin)</option><option value="paket">Paket E-money + Tag (300 poin)</option></select></div>
          <div><label class="text-xs font-semibold block mb-1">Cara</label><select id="d3-kc" class="input-field"><option value="poin">Tukar Poin</option><option value="tunai">Bayar Tunai</option></select></div>
          <p id="d3-kerr" class="hidden text-xs text-[var(--color-danger-600)]"></p>
          <div class="flex justify-end gap-2"><button id="d3-kcancel" type="button" class="btn-pill btn-ghost">Batal</button><button type="submit" class="btn-pill btn-primary">Terbitkan</button></div>
        </form>
      `;
      app.appendChild(m);
      m.querySelector('#d3-kcancel')?.addEventListener('click', () => m.remove());
      m.querySelector('form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await apiRequest(`/api/members/${encodeURIComponent(data.kode)}/kartu`, {
            method: 'POST',
            body: {
              jenis: m.querySelector<HTMLSelectElement>('#d3-kj')?.value as JenisKartuFisik,
              cara: m.querySelector<HTMLSelectElement>('#d3-kc')?.value as CaraKartuFisik,
            },
          });
          m.remove();
          void renderDesktopMemberDetail(app, data.kode);
        } catch (err) {
          const errEl = m.querySelector<HTMLElement>('#d3-kerr');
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
      navigate('/owner/masuk', true);
    }
  }
}

/**
 * D4 Side Sheet Catat Transaksi (480px di kanan D3)
 */
function openDesktopTransaksiSheet(app: HTMLElement, member: MemberDetailResponse): void {
  const sheetWrap = document.createElement('div');
  sheetWrap.className = 'fixed inset-0 z-50 bg-black/40 flex justify-end';
  sheetWrap.innerHTML = `
    <aside class="w-[480px] max-w-full h-full bg-white shadow-2xl p-7 flex flex-col justify-between overflow-y-auto">
      <div class="space-y-5">
        <div class="flex items-center justify-between border-b border-[var(--color-neutral-100)] pb-4">
          <div>
            <h2 class="text-lg font-bold">Catat Transaksi</h2>
            <p class="text-xs text-[var(--color-neutral-500)]">${escapeHtml(member.nama)} (${escapeHtml(member.kode)}) · ${formatPoin(member.poin_aktif)}</p>
          </div>
          <button id="d4-close" type="button" class="w-9 h-9 rounded-full hover:bg-[var(--color-neutral-50)] cursor-pointer">✕</button>
        </div>

        <form id="d4-form" class="space-y-4">
          <div>
            <label class="text-xs font-semibold block mb-1">Harga Jasa (kelipatan Rp500)</label>
            <input id="d4-harga" type="number" step="500" min="500" placeholder="35000" class="input-field font-mono-tabular font-bold" required />
          </div>
          <div>
            <label class="text-xs font-semibold block mb-1">Metode Pembayaran</label>
            <div class="segmented-control w-full">
              <button type="button" data-d4m="cash" class="segmented-item flex-1 is-active">Cash</button>
              <button type="button" data-d4m="qris" class="segmented-item flex-1">QRIS</button>
            </div>
          </div>
          <label class="flex items-center justify-between text-xs font-semibold cursor-pointer">
            <span>Pakai poin untuk potongan</span>
            <input id="d4-use-point" type="checkbox" class="w-4 h-4 accent-[var(--color-primary-500)]" ${member.poin_aktif === 0 ? 'disabled' : ''} />
          </label>
          <div id="d4-pbox" class="hidden flex gap-2">
            <input id="d4-poin" type="number" min="0" max="${member.poin_aktif}" value="0" class="input-field font-mono-tabular" />
            <button id="d4-maks" type="button" class="btn-pill btn-secondary shrink-0">Maks</button>
          </div>
          <div class="rounded-[var(--radius-lg)] bg-[var(--color-neutral-50)] p-4 space-y-1.5 text-xs">
            <div class="flex justify-between"><span>Potongan</span><span id="d4-pot" class="font-mono-tabular">Rp0</span></div>
            <div class="flex justify-between text-sm font-bold"><span>Total Bayar</span><span id="d4-tot" class="font-mono-tabular text-[var(--color-primary-600)]">Rp0</span></div>
            <div class="flex justify-between"><span>Poin baru</span><span id="d4-baru" class="font-mono-tabular">+0 poin</span></div>
          </div>
          <p id="d4-err" class="hidden text-xs text-[var(--color-danger-600)]"></p>
          <button id="d4-submit" type="submit" class="btn-pill btn-primary w-full">Simpan Transaksi</button>
        </form>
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
  const errEl = sheetWrap.querySelector<HTMLElement>('#d4-err');

  const close = () => sheetWrap.remove();
  sheetWrap.querySelector('#d4-close')?.addEventListener('click', close);
  sheetWrap.addEventListener('click', (e) => {
    if (e.target === sheetWrap) close();
  });

  const runPreview = async () => {
    const harga = Number(hargaEl?.value ?? 0);
    if (!harga || harga <= 0) return;
    try {
      const prev = await apiRequest<TransaksiPreviewResponse>('/api/transaksi/hitung', {
        method: 'POST',
        body: {
          kode: member.kode,
          harga,
          metode,
          poin_diminta: pakaiPoin ? Number(poinEl?.value ?? 0) : 0,
          pakai_maks: pakaiPoin && pakaiMaks,
        },
      });
      lastPreview = prev;
      errEl?.classList.add('hidden');
      sheetWrap.querySelector('#d4-pot')!.textContent = prev.potongan > 0 ? formatRupiah(-prev.potongan) : 'Rp0';
      sheetWrap.querySelector('#d4-tot')!.textContent = formatRupiah(prev.total_bayar);
      sheetWrap.querySelector('#d4-baru')!.textContent = `+${prev.poin_baru} poin`;
    } catch (err) {
      if (errEl) {
        errEl.textContent = err instanceof Error ? err.message : 'Input tidak valid.';
        errEl.classList.remove('hidden');
      }
    }
  };

  const schedule = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void runPreview(), 300);
  };

  sheetWrap.querySelectorAll<HTMLElement>('[data-d4m]').forEach((b) => {
    b.addEventListener('click', () => {
      const m = b.getAttribute('data-d4m');
      if (m === 'cash' || m === 'qris') {
        metode = m;
        sheetWrap.querySelectorAll('[data-d4m]').forEach((el) => el.classList.toggle('is-active', el === b));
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
    const btn = sheetWrap.querySelector<HTMLButtonElement>('#d4-submit');
    if (!btn || !hargaEl || !errEl) return;
    btn.disabled = true;
    btn.textContent = 'Menyimpan...';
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
      sheetWrap.querySelector('aside')!.innerHTML = `
        <div class="space-y-5 text-center pt-6">
          <h2 class="text-xl font-bold">Transaksi Berhasil</h2>
          <p class="text-xs text-[var(--color-neutral-500)]">${escapeHtml(member.nama)} · ${formatRupiah(receipt.total_bayar)}</p>
          <p class="text-sm font-semibold text-[var(--color-success-700)]">+${receipt.poin_didapat} poin · Saldo ${formatPoin(receipt.poin_setelah)}</p>
          <button id="d4-ok" type="button" class="btn-pill btn-primary w-full">Selesai</button>
        </div>
      `;
      sheetWrap.querySelector('#d4-ok')?.addEventListener('click', () => {
        close();
        void renderDesktopMemberDetail(app, member.kode);
      });
    } catch (err) {
      errEl.textContent = err instanceof Error ? err.message : 'Gagal menyimpan transaksi.';
      errEl.classList.remove('hidden');
      btn.disabled = false;
      btn.textContent = 'Simpan Transaksi';
    }
  });
}

/**
 * D5 Pengingat (Desktop)
 */
export async function renderDesktopReminders(app: HTMLElement): Promise<void> {
  try {
    const res = await apiRequest<PengingatResponse>('/api/pengingat');
    const content = `
      <div class="card-surface overflow-hidden">
        <table class="w-full text-sm text-left">
          <thead class="bg-[var(--color-neutral-25)] text-xs text-[var(--color-neutral-500)] border-b border-[var(--color-neutral-100)]">
            <tr>
              <th class="px-5 py-3.5 font-semibold">Member</th>
              <th class="px-5 py-3.5 font-semibold">Poin Aktif</th>
              <th class="px-5 py-3.5 font-semibold">Tidak Berkunjung</th>
              <th class="px-5 py-3.5 font-semibold">Pesan Pengingat</th>
              <th class="px-5 py-3.5 font-semibold text-right">Aksi</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[var(--color-neutral-100)] [&>tr>td]:px-5">
            ${
              res.items.length === 0
                ? `<tr><td colspan="5" class="py-10 text-center text-xs text-[var(--color-neutral-500)]">Semua member masih aktif berkunjung.</td></tr>`
                : res.items
                    .map(
                      (m) => `
                        <tr>
                          <td class="py-3.5 font-semibold">${escapeHtml(m.nama)} <span class="text-xs font-mono-tabular text-[var(--color-neutral-500)]">(${escapeHtml(m.kode)})</span></td>
                          <td class="py-3.5 font-mono-tabular">${formatPoin(m.poin_aktif)}</td>
                          <td class="py-3.5 text-xs">${m.hari_sejak_order ?? 0} hari</td>
                          <td class="py-3.5 text-xs text-[var(--color-neutral-600)] max-w-md">${escapeHtml(m.pesan)}</td>
                          <td class="py-3.5 text-right"><button type="button" data-copy="${escapeHtml(m.pesan)}" class="btn-pill btn-secondary !min-h-[34px] !px-3.5 text-xs">Salin pesan</button></td>
                        </tr>
                      `
                    )
                    .join('')
            }
          </tbody>
        </table>
      </div>
    `;

    app.innerHTML = renderDesktopShell('pengingat', 'Pengingat Member', content);
    bindShellLogout(app);
    app.querySelectorAll<HTMLButtonElement>('[data-copy]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const msg = btn.getAttribute('data-copy');
        if (!msg) return;
        await navigator.clipboard.writeText(msg);
        btn.textContent = 'Tersalin!';
        setTimeout(() => {
          btn.textContent = 'Salin pesan';
        }, 1500);
      });
    });
  } catch (err) {
    if (err instanceof ApiClientError && err.status === 401) {
      navigate('/owner/masuk', true);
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
      <div class="grid grid-cols-2 gap-6 items-start">
        <form id="d6-settings-form" class="card-surface p-6 space-y-4">
          <h2 class="text-base font-semibold">Aturan Poin &amp; Harga Kartu Fisik</h2>
          <div class="grid grid-cols-2 gap-4 text-xs">
            <div><label class="font-semibold block mb-1">Rupiah / 1 poin</label><input name="rupiah_per_poin" type="number" value="${s.rupiah_per_poin}" class="input-field font-mono-tabular" /></div>
            <div><label class="font-semibold block mb-1">Nilai tukar (Rp)</label><input name="nilai_tukar_poin" type="number" value="${s.nilai_tukar_poin}" class="input-field font-mono-tabular" /></div>
            <div><label class="font-semibold block mb-1">Batas potongan (%)</label><input name="batas_potongan_persen" type="number" value="${s.batas_potongan_persen}" class="input-field font-mono-tabular" /></div>
            <div><label class="font-semibold block mb-1">Masa berlaku (hari)</label><input name="masa_berlaku_hari" type="number" value="${s.masa_berlaku_hari}" class="input-field font-mono-tabular" /></div>
            <div><label class="font-semibold block mb-1">Batas pengingat (hari)</label><input name="batas_pengingat_hari" type="number" value="${s.batas_pengingat_hari}" class="input-field font-mono-tabular" /></div>
            <div><label class="font-semibold block mb-1">E-money Custom (poin)</label><input name="harga_emoney_poin" type="number" value="${s.harga_emoney_poin}" class="input-field font-mono-tabular" /></div>
            <div><label class="font-semibold block mb-1">Tag Lanyard (poin)</label><input name="harga_tag_poin" type="number" value="${s.harga_tag_poin}" class="input-field font-mono-tabular" /></div>
            <div><label class="font-semibold block mb-1">Paket (poin)</label><input name="harga_paket_poin" type="number" value="${s.harga_paket_poin}" class="input-field font-mono-tabular" /></div>
          </div>
          <p id="d6-msg" class="hidden text-xs font-medium"></p>
          <button type="submit" class="btn-pill btn-primary">Simpan Pengaturan</button>
        </form>

        <form id="d6-pin-form" class="card-surface p-6 space-y-4">
          <h2 class="text-base font-semibold">Ubah PIN Owner</h2>
          ${renderPinBoxesHtml('d6-pin-lama', 'PIN Lama')}
          ${renderPinBoxesHtml('d6-pin-baru', 'PIN Baru')}
          <p id="d6-pin-msg" class="hidden text-xs font-medium"></p>
          <button type="submit" class="btn-pill btn-secondary">Simpan PIN Owner</button>
        </form>
      </div>
    `;

    app.innerHTML = renderDesktopShell('pengaturan', 'Pengaturan', content);
    bindShellLogout(app);

    const oldPin = wirePinBoxes(app, 'd6-pin-lama');
    const newPin = wirePinBoxes(app, 'd6-pin-baru');

    app.querySelector('#d6-settings-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget as HTMLFormElement);
      const payload = Object.fromEntries(Array.from(fd.entries()).map(([k, v]) => [k, Number(v)]));
      const msgEl = app.querySelector<HTMLElement>('#d6-msg');
      try {
        await apiRequest('/api/settings', { method: 'PUT', body: payload });
        if (msgEl) {
          msgEl.textContent = 'Pengaturan berhasil disimpan.';
          msgEl.className = 'text-xs font-medium text-[var(--color-success-700)]';
        }
      } catch (err) {
        if (msgEl) {
          msgEl.textContent = err instanceof Error ? err.message : 'Gagal menyimpan.';
          msgEl.className = 'text-xs font-medium text-[var(--color-danger-600)]';
        }
      }
    });

    app.querySelector('#d6-pin-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const msgEl = app.querySelector<HTMLElement>('#d6-pin-msg');
      if (!oldPin || !newPin || !msgEl) return;
      try {
        await apiRequest('/api/owner/ubah-pin', {
          method: 'POST',
          body: { pin_lama: oldPin.value, pin_baru: newPin.value },
        });
        oldPin.value = '';
        newPin.value = '';
        wirePinBoxes(app, 'd6-pin-lama');
        wirePinBoxes(app, 'd6-pin-baru');
        msgEl.textContent = 'PIN Owner berhasil diperbarui.';
        msgEl.className = 'text-xs font-medium text-[var(--color-success-700)]';
      } catch (err) {
        msgEl.textContent = err instanceof Error ? err.message : 'Gagal mengubah PIN.';
        msgEl.className = 'text-xs font-medium text-[var(--color-danger-600)]';
      }
    });
  } catch (err) {
    if (err instanceof ApiClientError && err.status === 401) {
      navigate('/owner/masuk', true);
    }
  }
}
