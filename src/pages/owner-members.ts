import QRCode from 'qrcode';
import { ApiClientError, apiRequest, getCached } from '../lib/api.js';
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
  ownerPageBgStyle,
  renderOwnerTabBar,
} from '../components/owner-ui.js';
import {
  bindNavButtons,
  escapeHtml,
  renderCustomSelectHtml,
  renderPinBoxesHtml,
  syncSegmentedThumb,
  wireCustomSelects,
  wirePinBoxes,
} from '../components/ui.js';
import { renderFlippableMemberCard, wireFlippableMemberCard } from '../components/flip-card.js';

function showMobileToast(text: string): void {
  document.getElementById('zc-mobile-toast')?.remove();
  const toast = document.createElement('div');
  toast.id = 'zc-mobile-toast';
  toast.className =
    'fixed top-5 left-1/2 -translate-x-1/2 z-[100] bg-[var(--color-neutral-900)] text-white px-4 py-2 rounded-full text-xs font-semibold shadow-xl flex items-center gap-2 transition-opacity duration-200';
  toast.innerHTML = `<svg viewBox="0 0 24 24" class="w-3.5 h-3.5 text-emerald-400 shrink-0" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg><span>${escapeHtml(text)}</span>`;
  document.body.appendChild(toast);
  setTimeout(() => {
    toast.classList.add('opacity-0');
    setTimeout(() => toast.remove(), 200);
  }, 2000);
}

function openMobileBottomSheet(
  app: HTMLElement,
  renderContent: (body: HTMLElement, close: () => void) => void
): void {
  const backdrop = document.createElement('div');
  backdrop.className =
    'fixed inset-0 z-50 bg-black/45 backdrop-blur-xs opacity-0 transition-opacity duration-300 flex items-end justify-center';
  backdrop.innerHTML = `
    <div data-mbs-panel class="w-full max-w-[430px] bg-white rounded-t-[28px] shadow-2xl px-6 pt-2 pb-7 translate-y-full transition-transform duration-300 ease-out max-h-[90vh] overflow-y-auto">
      <div data-mbs-handle class="w-full py-2 flex justify-center cursor-grab active:cursor-grabbing touch-none select-none">
        <span class="w-10 h-1 rounded-full bg-[var(--color-neutral-200)]"></span>
      </div>
      <div data-mbs-body></div>
    </div>
  `;
  app.appendChild(backdrop);

  const panel = backdrop.querySelector<HTMLElement>('[data-mbs-panel]')!;
  const handle = backdrop.querySelector<HTMLElement>('[data-mbs-handle]')!;
  const body = backdrop.querySelector<HTMLElement>('[data-mbs-body]')!;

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
  let deltaY = 0;
  let dragging = false;
  handle.addEventListener('pointerdown', (e) => {
    dragging = true;
    startY = e.clientY;
    deltaY = 0;
    panel.style.transition = 'none';
    handle.setPointerCapture(e.pointerId);
  });
  handle.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    deltaY = Math.max(0, e.clientY - startY);
    panel.style.transform = `translateY(${deltaY}px)`;
  });
  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    panel.style.transition = '';
    if (deltaY > 90) close();
    else panel.style.transform = '';
  };
  handle.addEventListener('pointerup', endDrag);
  handle.addEventListener('pointercancel', endDrag);

  renderContent(body, close);
}

/**
 * O4 Detail Member
 */
export async function renderOwnerMemberDetail(app: HTMLElement, kode: string): Promise<void> {
  try {
    const data = await apiRequest<MemberDetailResponse>(`/api/members/${encodeURIComponent(kode)}`);
    const qrDataUrl = await QRCode.toDataURL(data.qr, { width: 180, margin: 1 });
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

    app.innerHTML = `
      <main class="min-h-screen px-5 pt-8 pb-28 flex justify-center" style="${ownerPageBgStyle()}">
        <div class="w-full max-w-[390px] space-y-5">
          <header class="flex items-center justify-between">
            <button type="button" data-nav="/admin/member" class="w-9 h-9 rounded-full hover:bg-[var(--color-neutral-100)] flex items-center justify-center text-[var(--color-neutral-700)] cursor-pointer" aria-label="Kembali">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg>
            </button>
            <h1 class="text-sm font-bold text-[var(--color-neutral-900)]">Detail Member</h1>
            <div class="relative">
              <button id="o4-more-btn" type="button" aria-label="Opsi lainnya" class="w-9 h-9 rounded-full hover:bg-[var(--color-neutral-100)] text-[var(--color-neutral-600)] flex items-center justify-center cursor-pointer">
                <svg viewBox="0 0 24 24" class="w-4 h-4" fill="currentColor"><circle cx="5" cy="12" r="1.75"/><circle cx="12" cy="12" r="1.75"/><circle cx="19" cy="12" r="1.75"/></svg>
              </button>
              <div id="o4-more-menu" class="hidden absolute right-0 top-full mt-1.5 w-48 rounded-[var(--radius-lg)] bg-white border border-[var(--color-neutral-200)] shadow-lg py-1.5 z-30 text-xs">
                <button id="o4-dl-horiz" type="button" class="w-full px-3.5 py-2 text-left text-[var(--color-neutral-800)] hover:bg-[var(--color-neutral-50)] flex items-center gap-2.5 font-medium cursor-pointer">Cetak Kartu</button>
                <button id="o4-edit-open" type="button" class="w-full px-3.5 py-2 text-left text-[var(--color-neutral-800)] hover:bg-[var(--color-neutral-50)] flex items-center gap-2.5 font-medium cursor-pointer">Ubah Nama</button>
                <button id="o4-toggle-status" type="button" class="w-full px-3.5 py-2 text-left text-[var(--color-neutral-800)] hover:bg-[var(--color-neutral-50)] flex items-center gap-2.5 font-medium cursor-pointer">${isAktif ? 'Nonaktifkan Member' : 'Aktifkan Member'}</button>
                <div class="my-1 border-t border-[var(--color-neutral-100)]"></div>
                <button id="o4-delete-member" type="button" class="w-full px-3.5 py-2 text-left text-[var(--color-danger-600)] hover:bg-red-50 flex items-center gap-2.5 font-semibold cursor-pointer">Hapus Member</button>
              </div>
            </div>
          </header>

          ${renderFlippableMemberCard({
            idPrefix: 'o4',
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

          <div class="space-y-2.5">
            <div class="grid grid-cols-2 gap-2.5">
              <button type="button" data-nav="/admin/transaksi/${escapeHtml(data.kode)}" class="btn-pill btn-primary !min-h-[42px] text-xs font-semibold flex items-center justify-center gap-1.5" ${!isAktif ? 'disabled' : ''}>
                <svg viewBox="0 0 24 24" class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>
                Catat transaksi
              </button>
              <button id="o4-reset-pin" type="button" class="btn-pill btn-ghost !min-h-[42px] text-xs font-semibold flex items-center justify-center gap-1.5">
                <svg viewBox="0 0 24 24" class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.5" cy="15.5" r="4.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/></svg>
                Reset PIN
              </button>
            </div>
            <button id="o4-card-open" type="button" class="btn-pill btn-ghost w-full !min-h-[42px] text-xs font-semibold flex items-center justify-center gap-2" ${!isAktif ? 'disabled' : ''}>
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

          <section class="card-surface p-5 space-y-3.5">
            <h2 class="text-sm font-bold text-[var(--color-neutral-900)]">Informasi</h2>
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
          </section>

          ${
            data.kartu_fisik.length > 0
              ? `<section class="card-surface p-5 space-y-3">
                  <h2 class="text-sm font-bold text-[var(--color-neutral-900)]">Status Kartu Fisik</h2>
                  <ul class="divide-y divide-[var(--color-neutral-100)]">
                    ${data.kartu_fisik
                      .map(
                        (k) => `
                          <li class="py-3 flex items-center justify-between gap-2">
                            <div>
                              <div class="text-sm font-semibold">${labelJenisKartu(k.jenis)}</div>
                              <div class="text-xs text-[var(--color-neutral-500)]">${k.cara === 'poin' ? formatPoin(k.poin_dipakai) : 'Tunai'} · ${formatTanggal(k.dicatat_pada)}</div>
                            </div>
                            ${renderCustomSelectHtml(
                              `o4-kartu-${k.id}`,
                              [
                                { value: 'dipesan', label: 'Dipesan', tone: 'amber' },
                                { value: 'diserahkan', label: 'Diserahkan', tone: 'success' },
                                { value: 'hilang', label: 'Hilang', tone: 'danger' },
                              ],
                              k.status,
                              `data-kartu-id="${k.id}"`
                            )}
                          </li>
                        `
                      )
                      .join('')}
                  </ul>
                </section>`
              : ''
          }

          <section class="card-surface p-5 space-y-3">
            <h2 class="text-sm font-bold text-[var(--color-neutral-900)]">Riwayat transaksi (${data.riwayat.length})</h2>
            ${
              data.riwayat.length === 0
                ? `<p class="text-xs text-[var(--color-neutral-500)]">Belum ada transaksi.</p>`
                : `<ul class="divide-y divide-[var(--color-neutral-100)]">
                    ${data.riwayat
                      .slice(0, 10)
                      .map(
                        (tx) => `
                          <li class="py-2.5 flex items-center justify-between gap-2">
                            <div>
                              <div class="text-sm font-semibold">${formatRupiah(tx.nominal)}</div>
                              <div class="text-xs text-[var(--color-neutral-500)]">${formatTanggal(tx.tanggal)} · ${tx.metode.toUpperCase()}</div>
                            </div>
                            <div class="text-right text-xs">
                              <div class="font-semibold text-[var(--color-success-700)]">+${tx.poin_didapat} poin</div>
                              <div class="text-[var(--color-neutral-500)]">Sisa ${tx.sisa_poin}</div>
                            </div>
                          </li>
                        `
                      )
                      .join('')}
                  </ul>`
            }
          </section>
        </div>

        ${renderOwnerTabBar('member')}
      </main>
    `;

    bindNavButtons(app);
    wireFlippableMemberCard(app, 'o4');

    const moreBtn = app.querySelector('#o4-more-btn');
    const moreMenu = app.querySelector('#o4-more-menu');
    moreBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      moreMenu?.classList.toggle('hidden');
    });
    moreMenu?.addEventListener('click', () => moreMenu.classList.add('hidden'));
    document.addEventListener('click', () => moreMenu?.classList.add('hidden'));

    app.querySelector('#o4-edit-open')?.addEventListener('click', () => {
      openMobileBottomSheet(app, (body, close) => {
        body.className = 'space-y-4 pt-1';
        body.innerHTML = `
          <h3 class="text-base font-bold text-[var(--color-neutral-900)]">Ubah Nama Member</h3>
          <form id="o4-edit-form" class="space-y-4">
            <div class="space-y-1.5">
              <label class="text-xs font-semibold">Nama panggilan</label>
              <input id="o4-edit-nama" type="text" maxlength="40" value="${escapeHtml(data.nama)}" class="input-field" required />
            </div>
            <div class="space-y-2">
              <button type="submit" class="btn-pill btn-primary w-full font-semibold">Simpan</button>
              <button id="o4-edit-cancel" type="button" class="btn-pill btn-ghost w-full">Batal</button>
            </div>
          </form>
        `;
        body.querySelector('#o4-edit-cancel')?.addEventListener('click', close);
        body.querySelector('#o4-edit-form')?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const nama = body.querySelector<HTMLInputElement>('#o4-edit-nama')?.value.trim() ?? '';
          await apiRequest(`/api/members/${encodeURIComponent(data.kode)}`, {
            method: 'PATCH',
            body: { nama },
          });
          close();
          showMobileToast('Nama member diperbarui');
          void renderOwnerMemberDetail(app, data.kode);
        });
      });
    });

    app.querySelector('#o4-toggle-status')?.addEventListener('click', () => {
      const nextStatus = isAktif ? 'nonaktif' : 'aktif';
      openMobileBottomSheet(app, (body, close) => {
        body.className = 'space-y-4 pt-1';
        body.innerHTML = `
          <div>
            <h3 class="text-base font-bold text-[var(--color-neutral-900)]">${
              isAktif
                ? `Nonaktifkan member ${escapeHtml(data.nama)}?`
                : `Aktifkan kembali member ${escapeHtml(data.nama)}?`
            }</h3>
            <p class="text-xs text-[var(--color-neutral-600)] mt-1 leading-relaxed">${
              isAktif
                ? 'Member tidak dapat bertransaksi atau menukar poin saat nonaktif. Poin tersimpan aman dan dapat diaktifkan kembali.'
                : 'Member dapat kembali bertransaksi, mengumpulkan poin, dan memakai kartu member seperti biasa.'
            }</p>
          </div>
          <div class="space-y-2">
            <button id="o4-st-confirm" type="button" class="btn-pill ${
              isAktif
                ? 'bg-[var(--color-danger-600)] hover:bg-[var(--color-danger-700)] text-white'
                : 'btn-primary'
            } w-full font-semibold">${isAktif ? 'Nonaktifkan' : 'Aktifkan kembali'}</button>
            <button id="o4-st-cancel" type="button" class="btn-pill btn-ghost w-full">Batal</button>
          </div>
        `;
        body.querySelector('#o4-st-cancel')?.addEventListener('click', close);
        body.querySelector('#o4-st-confirm')?.addEventListener('click', async () => {
          await apiRequest(`/api/members/${encodeURIComponent(data.kode)}`, {
            method: 'PATCH',
            body: { status: nextStatus },
          });
          close();
          showMobileToast(nextStatus === 'aktif' ? 'Member diaktifkan' : 'Member dinonaktifkan');
          void renderOwnerMemberDetail(app, data.kode);
        });
      });
    });

    app.querySelector('#o4-reset-pin')?.addEventListener('click', () => {
      openMobileBottomSheet(app, (body, close) => {
        body.className = 'space-y-4 pt-1';
        body.innerHTML = `
          <div>
            <h3 class="text-base font-bold text-[var(--color-neutral-900)]">Reset PIN ${escapeHtml(data.nama)}?</h3>
            <p class="text-xs text-[var(--color-neutral-600)] mt-1 leading-relaxed">
              PIN lama dihapus. Pelanggan membuat PIN baru saat masuk berikutnya.
            </p>
          </div>
          <div class="space-y-2">
            <button id="o4-rp-confirm" type="button" class="btn-pill bg-[var(--color-danger-600)] hover:bg-[var(--color-danger-700)] text-white w-full font-semibold">Reset PIN</button>
            <button id="o4-rp-cancel" type="button" class="btn-pill btn-ghost w-full">Batal</button>
          </div>
        `;
        body.querySelector('#o4-rp-cancel')?.addEventListener('click', close);
        body.querySelector('#o4-rp-confirm')?.addEventListener('click', async () => {
          await apiRequest(`/api/members/${encodeURIComponent(data.kode)}/reset-pin`, { method: 'POST' });
          close();
          showMobileToast('PIN member direset');
        });
      });
    });

    app.querySelector('#o4-card-open')?.addEventListener('click', () => {
      openMobileBottomSheet(app, (body, close) => {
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

        body.className = 'space-y-4 pt-1';
        body.innerHTML = `
          <div>
            <h3 class="text-base font-bold text-[var(--color-neutral-900)]">Terbitkan kartu fisik</h3>
            <p class="text-xs text-[var(--color-neutral-500)] mt-1">Kartu dicetak pihak ketiga. Saldo e-money tidak terhubung dengan aplikasi.</p>
          </div>
          <div class="space-y-2">
            ${cardOptions
              .map(
                (opt) => `
                  <button type="button" data-kjenis="${opt.jenis}" class="w-full text-left p-3 rounded-[var(--radius-lg)] border border-[var(--color-neutral-200)] bg-white flex items-center justify-between gap-2.5 cursor-pointer">
                    <div class="flex items-center gap-2.5 min-w-0">
                      <span class="k-radio w-4 h-4 rounded-full border-2 border-[var(--color-neutral-300)] shrink-0"></span>
                      <div class="min-w-0">
                        <div class="text-xs font-semibold text-[var(--color-neutral-900)]">${opt.title}</div>
                        <div class="text-[11px] text-[var(--color-neutral-500)] leading-snug">${opt.desc}</div>
                      </div>
                    </div>
                    <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-800 whitespace-nowrap shrink-0">${opt.poin.toLocaleString('id-ID')} poin</span>
                  </button>
                `
              )
              .join('')}
          </div>
          <div class="segmented-control w-full" id="o4-kcara-seg">
            <span class="segmented-thumb"></span>
            <button type="button" data-kcara="poin" class="segmented-item flex-1 text-center is-active">Tukar poin</button>
            <button type="button" data-kcara="tunai" class="segmented-item flex-1 text-center">Bayar tunai</button>
          </div>
          <div id="o4-kinfo" class="rounded-[var(--radius-lg)] border border-[var(--color-neutral-200)] p-3 text-xs space-y-1.5"></div>
          <p id="o4-kerr" class="hidden text-xs text-[var(--color-danger-600)]"></p>
          <div class="space-y-2">
            <button id="o4-ksubmit" type="button" class="btn-pill btn-primary w-full font-semibold" disabled>Catat penerbitan</button>
            <button id="o4-kcancel" type="button" class="btn-pill btn-ghost w-full">Batal</button>
          </div>
        `;

        const seg = body.querySelector<HTMLElement>('#o4-kcara-seg')!;
        const infoEl = body.querySelector<HTMLElement>('#o4-kinfo')!;
        const submitBtn = body.querySelector<HTMLButtonElement>('#o4-ksubmit')!;
        const errEl = body.querySelector<HTMLElement>('#o4-kerr')!;

        const refreshState = () => {
          body.querySelectorAll<HTMLButtonElement>('[data-kjenis]').forEach((btn) => {
            const active = btn.dataset.kjenis === selectedJenis;
            btn.classList.toggle('border-[var(--color-primary-600)]', active);
            btn.classList.toggle('bg-[var(--color-primary-50)]/40', active);
            const radio = btn.querySelector<HTMLElement>('.k-radio');
            if (radio) {
              radio.className = active
                ? 'k-radio w-4 h-4 rounded-full border-[4px] border-[var(--color-primary-600)] bg-white shrink-0'
                : 'k-radio w-4 h-4 rounded-full border-2 border-[var(--color-neutral-300)] shrink-0';
            }
          });
          const opt = cardOptions.find((o) => o.jenis === selectedJenis);
          const minNeeded = opt ? opt.poin : 1000;
          const poinCukup = data.poin_aktif >= minNeeded;
          if (selectedCara === 'poin') {
            infoEl.innerHTML = `
              <div class="flex justify-between"><span class="text-[var(--color-neutral-500)]">Poin saat ini</span><span class="font-semibold font-mono-tabular">${formatPoin(data.poin_aktif)}</span></div>
              <div class="flex justify-between"><span class="text-[var(--color-neutral-500)]">${opt ? 'Poin dibutuhkan' : 'Minimal tukar kartu'}</span><span class="font-semibold font-mono-tabular">${formatPoin(minNeeded)}</span></div>
              ${!poinCukup ? `<div class="rounded-lg bg-amber-50 text-amber-800 px-2.5 py-1.5 text-[11px] font-medium">Poin belum cukup untuk ditukar kartu. Pilih Bayar tunai.</div>` : ''}
            `;
          } else {
            infoEl.innerHTML = `<div class="text-[var(--color-neutral-600)]">Pembayaran dilakukan di luar aplikasi. Poin tidak berkurang.</div>`;
          }
          submitBtn.disabled = !(Boolean(selectedJenis) && (selectedCara === 'tunai' || poinCukup));
        };

        requestAnimationFrame(() => syncSegmentedThumb(seg, '.segmented-thumb'));
        body.querySelectorAll<HTMLButtonElement>('[data-kcara]').forEach((btn) => {
          btn.addEventListener('click', () => {
            body.querySelectorAll('[data-kcara]').forEach((b) => b.classList.toggle('is-active', b === btn));
            syncSegmentedThumb(seg, '.segmented-thumb');
            selectedCara = btn.dataset.kcara as CaraKartuFisik;
            refreshState();
          });
        });
        body.querySelectorAll<HTMLButtonElement>('[data-kjenis]').forEach((btn) => {
          btn.addEventListener('click', () => {
            selectedJenis = btn.dataset.kjenis as JenisKartuFisik;
            refreshState();
          });
        });
        refreshState();
        body.querySelector('#o4-kcancel')?.addEventListener('click', close);

        submitBtn.addEventListener('click', async () => {
          if (!selectedJenis) return;
          try {
            await apiRequest(`/api/members/${encodeURIComponent(data.kode)}/kartu`, {
              method: 'POST',
              body: { jenis: selectedJenis, cara: selectedCara },
            });
            body.className = 'text-center space-y-4 py-2';
            body.innerHTML = `
              <div class="w-12 h-12 mx-auto rounded-full bg-[var(--color-primary-600)] text-white flex items-center justify-center">
                <svg viewBox="0 0 24 24" class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
              </div>
              <div>
                <h3 class="text-base font-bold text-[var(--color-neutral-900)]">Penerbitan dicatat</h3>
                <p class="text-xs text-[var(--color-neutral-500)] mt-1">Kirim file cetak ke pihak pencetak.</p>
              </div>
              <div class="space-y-2">
                <button id="o4-kdl" type="button" class="btn-pill btn-primary w-full text-xs font-semibold flex items-center justify-center gap-2">
                  <svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                  Unduh file cetak
                </button>
                <button id="o4-kdone" type="button" class="btn-pill btn-ghost w-full text-xs font-semibold">Selesai</button>
              </div>
            `;
            body.querySelector('#o4-kdl')?.addEventListener('click', () => {
              void downloadPrintableCardPng({
                kode: data.kode,
                nama: data.nama,
                qrPayload: data.qr,
                orientation: 'horizontal',
              });
            });
            body.querySelector('#o4-kdone')?.addEventListener('click', () => {
              close();
              void renderOwnerMemberDetail(app, data.kode);
            });
          } catch (err) {
            errEl.textContent = err instanceof Error ? err.message : 'Gagal menerbitkan kartu.';
            errEl.classList.remove('hidden');
          }
        });
      });
    });

    app.querySelector('#o4-dl-horiz')?.addEventListener('click', () => {
      void downloadPrintableCardPng({
        kode: data.kode,
        nama: data.nama,
        qrPayload: data.qr,
        orientation: 'horizontal',
      });
    });

    app.querySelector('#o4-delete-member')?.addEventListener('click', () => {
      openMobileBottomSheet(app, (body, close) => {
        body.className = 'space-y-4 pt-1';
        body.innerHTML = `
          <div>
            <h3 class="text-base font-bold text-[var(--color-neutral-900)]">Hapus Member ${escapeHtml(data.nama)}?</h3>
            <p class="text-xs text-[var(--color-neutral-600)] mt-1">Data member <span class="font-mono-tabular font-semibold">${escapeHtml(data.kode)}</span> beserta riwayat transaksinya akan dihapus permanen.</p>
          </div>
          <div class="space-y-2">
            <button id="o4-del-confirm" type="button" class="btn-pill bg-[var(--color-danger-600)] hover:bg-[var(--color-danger-700)] text-white w-full font-semibold">Ya, Hapus</button>
            <button id="o4-del-cancel" type="button" class="btn-pill btn-ghost w-full">Batal</button>
          </div>
        `;
        body.querySelector('#o4-del-cancel')?.addEventListener('click', close);
        body.querySelector('#o4-del-confirm')?.addEventListener('click', async () => {
          await apiRequest(`/api/members/${encodeURIComponent(data.kode)}`, { method: 'DELETE' });
          close();
          showMobileToast('Member dihapus');
          navigate('/admin/member', true);
        });
      });
    });

    wireCustomSelects(app, async (_id, status, container) => {
      const kartuId = container.getAttribute('data-kartu-id');
      if (!kartuId) return;
      await apiRequest(`/api/kartu/${encodeURIComponent(kartuId)}`, {
        method: 'PATCH',
        body: { status },
      });
      showMobileToast('Status kartu diperbarui');
      void renderOwnerMemberDetail(app, data.kode);
    });
  } catch (err) {
    if (err instanceof ApiClientError && err.status === 401) {
      navigate('/admin/masuk', true);
      return;
    }
    app.innerHTML = `<main class="p-6 text-center text-sm text-[var(--color-danger-600)]">Member tidak ditemukan.</main>`;
  }
}

/**
 * O5 Catat Transaksi & O6 Transaksi Berhasil
 */
export async function renderOwnerTransaksi(app: HTMLElement, kode: string): Promise<void> {
  try {
    const member = await apiRequest<MemberDetailResponse>(`/api/members/${encodeURIComponent(kode)}`);
    let metode: MetodePembayaran = 'cash';
    let pakaiPoin = false;
    let pakaiMaks = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let lastPreview: TransaksiPreviewResponse | null = null;

    app.innerHTML = `
      <main class="min-h-screen px-5 pt-8 pb-16 flex justify-center" style="${ownerPageBgStyle()}">
        <div class="w-full max-w-[390px] space-y-4">
          <header class="flex items-center justify-between">
            <button type="button" data-nav="/admin/member/${escapeHtml(member.kode)}" class="w-9 h-9 rounded-full hover:bg-[var(--color-neutral-100)] flex items-center justify-center text-[var(--color-neutral-700)] cursor-pointer" aria-label="Kembali">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg>
            </button>
            <h1 class="text-sm font-bold text-[var(--color-neutral-900)]">Catat Transaksi</h1>
            <span class="w-9"></span>
          </header>

          <div class="rounded-[var(--radius-lg)] bg-white border border-[var(--color-neutral-100)] px-3.5 py-3 flex items-center justify-between gap-3 shadow-xs">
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

          <form id="o5-form" class="card-surface p-5 space-y-4">
            <div>
              <label for="o5-harga" class="text-xs font-semibold text-[var(--color-neutral-700)] block mb-1.5">Harga jasa</label>
              <div class="flex items-center rounded-[var(--radius-md)] border border-[var(--color-neutral-200)] bg-white focus-within:border-[var(--color-primary-600)] focus-within:ring-2 focus-within:ring-[var(--color-primary-100)] transition-all overflow-hidden">
                <span class="pl-3.5 pr-2.5 py-2.5 text-xs font-semibold text-[var(--color-neutral-500)] border-r border-[var(--color-neutral-200)] select-none">Rp</span>
                <input id="o5-harga" type="number" step="500" min="500" placeholder="35000" class="w-full px-3 py-2.5 text-sm font-mono-tabular font-semibold text-[var(--color-neutral-900)] outline-none bg-transparent" required />
              </div>
            </div>

            <div>
              <label class="text-xs font-semibold text-[var(--color-neutral-700)] block mb-1.5">Metode pembayaran</label>
              <div class="segmented-control w-full" id="o5-metode-seg">
                <span id="o5-seg-thumb" class="segmented-thumb"></span>
                <button type="button" data-metode="cash" class="segmented-item flex-1 text-center is-active">Cash</button>
                <button type="button" data-metode="qris" class="segmented-item flex-1 text-center">QRIS</button>
              </div>
            </div>

            <div class="flex items-center justify-between py-0.5">
              <span class="text-xs font-semibold text-[var(--color-neutral-800)]">Pakai poin</span>
              <label class="relative inline-flex items-center cursor-pointer">
                <input id="o5-use-point" type="checkbox" class="peer absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10" ${member.poin_aktif === 0 ? 'disabled' : ''} />
                <div class="pointer-events-none w-11 h-6 bg-[var(--color-neutral-200)] rounded-full peer-checked:bg-[var(--color-primary-600)] peer-disabled:opacity-50 transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-5 after:w-5 after:shadow-xs after:transition-transform peer-checked:after:translate-x-5"></div>
              </label>
            </div>

            <div id="o5-point-box" class="hidden space-y-1.5">
              <label for="o5-poin" class="text-xs font-semibold text-[var(--color-neutral-700)] block">Jumlah poin</label>
              <div id="o5-poin-wrap" class="flex items-center rounded-[var(--radius-md)] border border-[var(--color-neutral-200)] bg-white focus-within:border-[var(--color-primary-600)] transition-colors overflow-hidden">
                <input id="o5-poin" type="number" min="0" max="${member.poin_aktif}" value="0" class="w-full px-3.5 py-2.5 text-sm font-mono-tabular font-semibold text-[var(--color-neutral-900)] outline-none bg-transparent" />
                <span class="pr-3.5 text-xs font-medium text-[var(--color-neutral-500)] select-none">poin</span>
              </div>
              <p id="o5-poin-help" class="text-[11px] text-[var(--color-neutral-500)]">Maksimal ${formatPoin(member.poin_aktif)}.</p>
              <button id="o5-maks-btn" type="button" class="text-xs font-semibold text-[var(--color-primary-600)] hover:underline cursor-pointer pt-0.5">Pakai maksimal</button>
            </div>

            <div id="o5-notice" class="hidden rounded-[var(--radius-md)] px-3.5 py-2.5 text-[11px] leading-relaxed items-start gap-2"></div>

            <div id="o5-preview" class="rounded-[var(--radius-lg)] border border-[var(--color-neutral-200)] p-4 space-y-2.5 text-xs">
              <div class="font-bold text-[var(--color-neutral-900)]">Ringkasan</div>
              <div class="flex items-center justify-between">
                <span class="text-[var(--color-neutral-500)]">Harga jasa</span>
                <span id="prev-harga" class="font-mono-tabular font-semibold text-[var(--color-neutral-900)]">Rp0</span>
              </div>
              <div id="prev-pot-row" class="hidden items-center justify-between">
                <span id="prev-pot-label" class="text-[var(--color-neutral-500)]">Potongan poin</span>
                <span id="prev-potongan" class="font-mono-tabular font-semibold text-[var(--color-success-700)]">Rp0</span>
              </div>
              <div class="border-t border-[var(--color-neutral-100)] pt-2.5 flex items-start justify-between">
                <span class="text-[var(--color-neutral-500)] pt-1">Total bayar</span>
                <div class="text-right space-y-1">
                  <div id="prev-total" class="text-xl font-bold font-mono-tabular text-[var(--color-neutral-900)]">Rp0</div>
                  <div id="prev-hemat-badge" class="hidden px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 border border-emerald-200 text-emerald-700"></div>
                </div>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-[var(--color-neutral-500)]">Poin didapat</span>
                <span id="prev-baru" class="font-mono-tabular font-semibold text-amber-700">+0 poin</span>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-[var(--color-neutral-500)]">Poin setelah transaksi</span>
                <span id="prev-setelah" class="font-mono-tabular font-semibold text-[var(--color-neutral-900)]">${formatPoin(member.poin_aktif)}</span>
              </div>
            </div>

            <p id="o5-error" class="hidden text-xs font-medium text-[var(--color-danger-600)]"></p>

            <div class="space-y-2 pt-1">
              <button id="o5-submit" type="submit" class="btn-pill btn-primary w-full font-semibold flex items-center justify-center gap-2">Simpan transaksi</button>
              <button type="button" data-nav="/admin/member/${escapeHtml(member.kode)}" class="w-full py-1.5 text-xs font-semibold text-[var(--color-primary-600)] hover:underline cursor-pointer">Batal</button>
            </div>
          </form>
        </div>
      </main>
    `;

    bindNavButtons(app);
    requestAnimationFrame(() => syncSegmentedThumb(app, '#o5-seg-thumb'));
    const hargaEl = app.querySelector<HTMLInputElement>('#o5-harga');
    const usePointEl = app.querySelector<HTMLInputElement>('#o5-use-point');
    const pointBox = app.querySelector<HTMLElement>('#o5-point-box');
    const poinEl = app.querySelector<HTMLInputElement>('#o5-poin');
    const poinWrap = app.querySelector<HTMLElement>('#o5-poin-wrap');
    const poinHelp = app.querySelector<HTMLElement>('#o5-poin-help');
    const noticeEl = app.querySelector<HTMLElement>('#o5-notice');
    const errEl = app.querySelector<HTMLElement>('#o5-error');
    const submitBtn = app.querySelector<HTMLButtonElement>('#o5-submit');

    const setInvalidSummary = (harga: number) => {
      app.querySelector('#prev-harga')!.textContent = harga > 0 ? formatRupiah(harga) : 'Rp0';
      const potRow = app.querySelector('#prev-pot-row');
      potRow?.classList.remove('hidden');
      potRow?.classList.add('flex');
      app.querySelector('#prev-pot-label')!.textContent = 'Potongan poin';
      app.querySelector('#prev-potongan')!.textContent = '—';
      app.querySelector('#prev-total')!.textContent = '—';
      const hematBadge = app.querySelector('#prev-hemat-badge');
      hematBadge?.classList.add('hidden');
      hematBadge?.classList.remove('inline-block');
      app.querySelector('#prev-baru')!.textContent = '—';
      app.querySelector('#prev-setelah')!.textContent = '—';
      if (submitBtn) submitBtn.disabled = true;
    };

    const runPreview = async () => {
      const harga = Number(hargaEl?.value ?? 0);
      const poinDiminta = pakaiPoin ? Number(poinEl?.value ?? 0) : 0;
      if (!harga || harga <= 0) {
        noticeEl?.classList.add('hidden');
        return;
      }

      if (pakaiPoin && poinDiminta > member.poin_aktif) {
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
            poin_diminta: poinDiminta,
            pakai_maks: pakaiPoin && pakaiMaks,
          },
        });
        lastPreview = prev;
        if (errEl) errEl.classList.add('hidden');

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

        app.querySelector('#prev-harga')!.textContent = formatRupiah(prev.harga_jasa);
        const potRow = app.querySelector('#prev-pot-row');
        const hematBadge = app.querySelector<HTMLElement>('#prev-hemat-badge');
        if (prev.potongan > 0) {
          potRow?.classList.remove('hidden');
          potRow?.classList.add('flex');
          app.querySelector('#prev-pot-label')!.textContent = `Potongan poin (${prev.poin_dipakai} poin)`;
          app.querySelector('#prev-potongan')!.textContent = `−${formatRupiah(prev.potongan)}`;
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

        app.querySelector('#prev-total')!.textContent = formatRupiah(prev.total_bayar);
        app.querySelector('#prev-baru')!.textContent = `+${prev.poin_baru} poin`;
        app.querySelector('#prev-setelah')!.textContent = formatPoin(prev.poin_setelah);
      } catch (err) {
        if (errEl) {
          errEl.textContent = err instanceof Error ? err.message : 'Input transaksi tidak valid.';
          errEl.classList.remove('hidden');
        }
      }
    };

    const schedulePreview = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void runPreview(), 250);
    };

    app.querySelectorAll<HTMLElement>('[data-metode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.getAttribute('data-metode');
        if (next === 'cash' || next === 'qris') {
          metode = next;
          app.querySelectorAll('[data-metode]').forEach((b) =>
            b.classList.toggle('is-active', b === btn)
          );
          syncSegmentedThumb(app, '#o5-seg-thumb');
          schedulePreview();
        }
      });
    });

    hargaEl?.addEventListener('input', schedulePreview);
    poinEl?.addEventListener('input', () => {
      pakaiMaks = false;
      schedulePreview();
    });

    usePointEl?.addEventListener('change', () => {
      pakaiPoin = Boolean(usePointEl.checked);
      pointBox?.classList.toggle('hidden', !pakaiPoin);
      if (!pakaiPoin) pakaiMaks = false;
      schedulePreview();
    });

    app.querySelector('#o5-maks-btn')?.addEventListener('click', () => {
      pakaiMaks = true;
      if (lastPreview && poinEl) {
        poinEl.value = String(lastPreview.poin_maks);
      }
      schedulePreview();
    });

    app.querySelector('#o5-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!hargaEl || !submitBtn || !errEl) return;
      submitBtn.disabled = true;
      submitBtn.innerHTML = `<span class="w-4 h-4 rounded-full border-2 border-white/40 border-t-white animate-spin"></span>`;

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

        // O6 Transaksi Berhasil
        app.innerHTML = `
          <main class="min-h-screen px-5 pt-12 pb-12 flex justify-center" style="${ownerPageBgStyle()}">
            <div class="w-full max-w-[390px] space-y-5">
              <div class="card-surface p-6 space-y-5">
                <div class="text-center space-y-2.5">
                  <div class="w-14 h-14 mx-auto rounded-full bg-[var(--color-primary-600)] text-white flex items-center justify-center shadow-md">
                    <svg viewBox="0 0 24 24" class="w-7 h-7" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
                  </div>
                  <h1 class="text-lg font-bold text-[var(--color-neutral-900)]">Transaksi tersimpan</h1>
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

                <div class="space-y-2">
                  <button type="button" data-nav="/admin/member/${escapeHtml(member.kode)}" class="btn-pill btn-primary w-full font-semibold">Selesai</button>
                  <button id="o6-again" type="button" class="btn-pill btn-ghost w-full text-xs font-semibold">Transaksi lagi</button>
                </div>
              </div>
            </div>
          </main>
        `;
        bindNavButtons(app);
        app.querySelector('#o6-again')?.addEventListener('click', () => void renderOwnerTransaksi(app, member.kode));
      } catch (err) {
        errEl.textContent = err instanceof Error ? err.message : 'Gagal menyimpan transaksi.';
        errEl.classList.remove('hidden');
        submitBtn.disabled = false;
        submitBtn.textContent = 'Simpan transaksi';
      }
    });
  } catch (err) {
    if (err instanceof ApiClientError && err.status === 401) {
      navigate('/admin/masuk', true);
      return;
    }
    app.innerHTML = `<main class="p-6 text-center text-sm text-[var(--color-danger-600)]">Member tidak ditemukan.</main>`;
  }
}

/**
 * O7 Daftar Member
 */
export async function renderOwnerMembersList(app: HTMLElement): Promise<void> {
  let q = '';
  let filter: 'semua' | 'perlu' = 'semua';

  const renderItemsHtml = (res: { items: MemberSummaryItem[]; total: number }): string => {
    if (res.items.length === 0) {
      return `
        <div class="py-12 text-center space-y-2.5">
          <div class="w-11 h-11 mx-auto rounded-full bg-[var(--color-primary-50)] text-[var(--color-primary-600)] flex items-center justify-center">
            <svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/><path d="m13.5 8.5-5 5M8.5 8.5l5 5"/></svg>
          </div>
          <p class="text-sm font-bold text-[var(--color-neutral-900)]">Member tidak ditemukan</p>
          <p class="text-xs text-[var(--color-neutral-500)]">Coba kata kunci lain.</p>
        </div>
      `;
    }

    return `
      <div class="card-surface divide-y divide-[var(--color-neutral-100)] overflow-hidden">
        ${res.items
          .map((m) => {
            const isAktif = m.status === 'aktif';
            const subText =
              m.hari_sejak_order !== null
                ? `${escapeHtml(m.kode)} · ${m.hari_sejak_order} hari lalu`
                : `${escapeHtml(m.kode)} · Belum order`;
            const statusBadge = !isAktif
              ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--color-neutral-100)] text-[var(--color-neutral-600)]"><span class="w-1.5 h-1.5 rounded-full bg-[var(--color-neutral-400)]"></span>Nonaktif</span>`
              : m.perlu_diingatkan
                ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--color-primary-50)] text-[var(--color-primary-700)]"><span class="w-1.5 h-1.5 rounded-full bg-[var(--color-primary-600)]"></span>Perlu diingatkan</span>`
                : `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--color-success-50)] text-[var(--color-success-700)]"><span class="w-1.5 h-1.5 rounded-full bg-[var(--color-success-600)]"></span>Aktif</span>`;

            return `
              <button type="button" data-nav="/admin/member/${escapeHtml(m.kode)}" class="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--color-neutral-50)]/70 transition-colors cursor-pointer">
                <div class="flex items-center gap-3 min-w-0">
                  <span class="w-9 h-9 rounded-full bg-[var(--color-primary-600)] text-white text-xs font-bold flex items-center justify-center shrink-0">
                    ${escapeHtml(m.nama.charAt(0).toUpperCase())}
                  </span>
                  <div class="min-w-0">
                    <div class="text-sm font-semibold text-[var(--color-neutral-900)] truncate">${escapeHtml(m.nama)}</div>
                    <div class="text-[11px] font-mono-tabular text-[var(--color-neutral-500)] truncate">${subText}</div>
                  </div>
                </div>
                <div class="text-right space-y-1 shrink-0">
                  <div class="text-xs font-mono-tabular font-semibold text-amber-700">${formatPoin(m.poin_aktif)}</div>
                  <div>${statusBadge}</div>
                </div>
              </button>
            `;
          })
          .join('')}
      </div>
      <p class="text-center text-[11px] text-[var(--color-neutral-500)] pt-2">Menampilkan ${res.items.length} dari ${res.total} member</p>
    `;
  };

  const load = async () => {
    const url = `/api/members?q=${encodeURIComponent(q)}&filter=${filter}`;
    const prevCached = getCached<{ items: MemberSummaryItem[]; total: number }>(url);
    try {
      const res = await apiRequest<{ items: MemberSummaryItem[]; total: number }>(url);
      const listEl = app.querySelector('#o7-list');
      if (!listEl) return;
      if (prevCached && JSON.stringify(prevCached) === JSON.stringify(res) && listEl.children.length > 0) {
        return;
      }
      listEl.innerHTML = renderItemsHtml(res);
      listEl.querySelectorAll<HTMLElement>('[data-nav]').forEach((el) => {
        el.addEventListener('click', () => {
          const target = el.getAttribute('data-nav');
          if (target) navigate(target);
        });
      });
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        navigate('/admin/masuk', true);
      }
    }
  };

  const initialCached = getCached<{ items: MemberSummaryItem[]; total: number }>(
    '/api/members?q=&filter=semua'
  );

  app.innerHTML = `
    <main class="min-h-screen px-5 pt-10 pb-28 flex justify-center" style="${ownerPageBgStyle()}">
      <div class="w-full max-w-[390px] space-y-4 page-enter">
        <header class="flex items-center justify-between">
          <h1 class="text-2xl font-bold tracking-tight">Member</h1>
          <button type="button" data-nav="/admin/member/baru" aria-label="Buat member baru" class="w-9 h-9 rounded-full bg-[var(--color-primary-600)] hover:bg-[var(--color-primary-700)] text-white flex items-center justify-center shadow-sm cursor-pointer transition-colors">
            <svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>
          </button>
        </header>

        <div class="relative">
          <svg class="w-4 h-4 text-[var(--color-neutral-400,#a1a1aa)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
          <input id="o7-search" type="search" placeholder="Cari nama atau kode member" class="w-full h-11 pl-10 pr-4 rounded-full bg-white border border-[var(--color-neutral-200)] text-sm shadow-xs outline-none focus:border-[var(--color-primary-500)] focus:ring-2 focus:ring-[var(--color-primary-100)]" />
        </div>

        <div class="segmented-control w-full">
          <span id="o7-seg-thumb" class="segmented-thumb"></span>
          <button type="button" data-filter="semua" class="segmented-item flex-1 is-active">Semua</button>
          <button type="button" data-filter="perlu" class="segmented-item flex-1">Perlu diingatkan</button>
        </div>

        <div id="o7-list">
          ${
            initialCached
              ? renderItemsHtml(initialCached)
              : `<div class="card-surface divide-y divide-[var(--color-neutral-100)] overflow-hidden animate-pulse">
            ${Array.from({ length: 6 })
              .map(
                () => `
                  <div class="px-4 py-3.5 flex items-center justify-between gap-3">
                    <div class="flex items-center gap-3">
                      <span class="w-9 h-9 rounded-full bg-[var(--color-neutral-100)]"></span>
                      <div class="space-y-1.5">
                        <div class="h-3.5 w-24 rounded bg-[var(--color-neutral-100)]"></div>
                        <div class="h-2.5 w-32 rounded bg-[var(--color-neutral-100)]"></div>
                      </div>
                    </div>
                    <div class="space-y-1.5 flex flex-col items-end">
                      <div class="h-3 w-12 rounded bg-[var(--color-neutral-100)]"></div>
                      <div class="h-4 w-16 rounded-full bg-[var(--color-neutral-100)]"></div>
                    </div>
                  </div>
                `
              )
              .join('')}
          </div>`
          }
        </div>
      </div>
      ${renderOwnerTabBar('member')}
    </main>
  `;
  bindNavButtons(app);
  requestAnimationFrame(() => syncSegmentedThumb(app, '#o7-seg-thumb'));

  let searchTimer: ReturnType<typeof setTimeout> | null = null;
  app.querySelector<HTMLInputElement>('#o7-search')?.addEventListener('input', (e) => {
    q = (e.target as HTMLInputElement).value;
    if (searchTimer) clearTimeout(searchTimer);
    searchTimer = setTimeout(() => void load(), 250);
  });

  app.querySelectorAll<HTMLElement>('[data-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const f = btn.getAttribute('data-filter');
      if (f === 'semua' || f === 'perlu') {
        filter = f;
        app.querySelectorAll('[data-filter]').forEach((b) =>
          b.classList.toggle('is-active', b === btn)
        );
        syncSegmentedThumb(app, '#o7-seg-thumb');
        void load();
      }
    });
  });

  await load();
}

/**
 * O8 Buat Member & O9 Kartu Dibuat
 */
export function renderOwnerMemberNew(app: HTMLElement): void {
  app.innerHTML = `
    <main class="min-h-screen px-5 pt-8 pb-28 flex justify-center" style="${ownerPageBgStyle()}">
      <div class="w-full max-w-[390px] space-y-5">
        <header class="flex items-center justify-between">
          <button type="button" data-nav="/admin/member" class="w-9 h-9 rounded-full hover:bg-[var(--color-neutral-100)] flex items-center justify-center text-[var(--color-neutral-700)] cursor-pointer" aria-label="Kembali">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg>
          </button>
          <h1 class="text-sm font-bold text-[var(--color-neutral-900)]">Buat Member</h1>
          <span class="w-9"></span>
        </header>

        <form id="o8-form" class="card-surface p-5 space-y-4" novalidate>
          <div class="space-y-1.5">
            <label for="o8-nama" class="text-xs font-semibold text-[var(--color-neutral-700)] block">Nama panggilan</label>
            <input id="o8-nama" type="text" maxlength="40" placeholder="Contoh: Rani" class="input-field" required />
            <p id="o8-hint" class="text-[11px] text-[var(--color-neutral-500)]">Cukup nama panggilan. Nomor telepon dan alamat tidak disimpan.</p>
            <p id="o8-err" class="hidden text-[11px] font-medium text-[var(--color-danger-600)]">Nama panggilan wajib diisi.</p>
          </div>
          <div class="rounded-[var(--radius-md)] bg-[var(--color-primary-50)] text-[var(--color-primary-800)] px-3.5 py-2.5 text-xs flex items-center gap-2.5">
            <svg viewBox="0 0 24 24" class="w-4 h-4 shrink-0 text-[var(--color-primary-600)]" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>
            <span>Kode member dibuat otomatis dengan format ZC-XXXXXX.</span>
          </div>
          <div class="space-y-2 pt-1">
            <button id="o8-submit" type="submit" class="btn-pill btn-primary w-full font-semibold" disabled>Buat member</button>
            <button type="button" data-nav="/admin/member" class="btn-pill btn-ghost w-full">Batal</button>
          </div>
        </form>
      </div>
    </main>
  `;
  bindNavButtons(app);

  const namaInput = app.querySelector<HTMLInputElement>('#o8-nama');
  const hintEl = app.querySelector<HTMLElement>('#o8-hint');
  const errEl = app.querySelector<HTMLElement>('#o8-err');
  const btn = app.querySelector<HTMLButtonElement>('#o8-submit');
  let touched = false;

  const syncValidation = (showEmptyError = false) => {
    const val = namaInput?.value.trim() ?? '';
    const isEmpty = val.length === 0;
    if (btn) btn.disabled = isEmpty;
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

  app.querySelector('#o8-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nama = namaInput?.value.trim() ?? '';
    if (!nama) {
      touched = true;
      syncValidation(true);
      return;
    }
    if (!btn || !errEl) return;

    btn.disabled = true;
    btn.textContent = 'Membuat...';
    try {
      const created = await apiRequest<{
        kode: string;
        nama: string;
        link_kartu: string;
        qr: string;
      }>('/api/members', {
        method: 'POST',
        body: { nama },
      });
      const fullLink = `${window.location.origin}${created.link_kartu}`;
      const displayLink = `${window.location.host}${created.link_kartu}`;
      const qrDataUrl = await QRCode.toDataURL(created.qr, { width: 220, margin: 1 });

      // O9 Kartu Dibuat
      app.innerHTML = `
        <main class="min-h-screen px-5 pt-10 pb-12 flex justify-center" style="${ownerPageBgStyle()}">
          <div class="w-full max-w-[390px] space-y-5">
            <div class="text-center space-y-2">
              <div class="w-13 h-13 mx-auto rounded-full bg-[var(--color-primary-600)] text-white flex items-center justify-center shadow-md">
                <svg viewBox="0 0 24 24" class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
              </div>
              <h1 class="text-lg font-bold text-[var(--color-neutral-900)]">Member dibuat</h1>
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
                <img src="${qrDataUrl}" alt="QR Member" class="w-20 h-20 rounded-[var(--radius-md)] bg-white p-1.5 shadow-md shrink-0" />
              </div>
            </div>

            <div class="card-surface p-4 space-y-1.5">
              <label class="text-xs font-semibold text-[var(--color-neutral-700)] block">Link kartu pelanggan</label>
              <div class="rounded-[var(--radius-md)] bg-[var(--color-neutral-50)] border border-[var(--color-neutral-100)] px-3 py-2.5 text-xs font-mono-tabular text-[var(--color-neutral-800)] break-all">
                ${escapeHtml(displayLink)}
              </div>
              <p class="text-[11px] text-[var(--color-neutral-500)] leading-relaxed">Pelanggan membuat PIN saat pertama kali membuka link ini.</p>
            </div>

            <div class="space-y-2.5">
              <button id="o9-share" type="button" class="btn-pill btn-primary w-full font-semibold flex items-center justify-center gap-2">
                <svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
                Bagikan link
              </button>
              <div class="grid grid-cols-2 gap-2.5">
                <button id="o9-copy" type="button" class="btn-pill btn-ghost text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap">
                  <svg viewBox="0 0 24 24" class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                  Salin link
                </button>
                <button id="o9-dl" type="button" class="btn-pill btn-ghost text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap">
                  <svg viewBox="0 0 24 24" class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                  Unduh gambar kartu
                </button>
              </div>
              <button type="button" data-nav="/admin/member/${escapeHtml(created.kode)}" class="w-full py-2 text-xs font-semibold text-[var(--color-primary-600)] hover:underline cursor-pointer">Selesai</button>
            </div>
          </div>
        </main>
      `;
      bindNavButtons(app);
      app.querySelector('#o9-copy')?.addEventListener('click', async () => {
        await navigator.clipboard.writeText(fullLink);
        showMobileToast('Link disalin');
      });
      app.querySelector('#o9-share')?.addEventListener('click', async () => {
        if (navigator.share) {
          try {
            await navigator.share({
              title: `Kartu Member ZapatoCare - ${created.nama}`,
              text: `Halo ${created.nama}, ini link kartu member ZapatoCare kamu:`,
              url: fullLink,
            });
            return;
          } catch {
            // fallback to clipboard
          }
        }
        await navigator.clipboard.writeText(fullLink);
        showMobileToast('Link disalin');
      });
      app.querySelector('#o9-dl')?.addEventListener('click', () => {
        void downloadPrintableCardPng({
          kode: created.kode,
          nama: created.nama,
          qrPayload: created.qr,
          orientation: 'horizontal',
        });
      });
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        navigate('/admin/masuk', true);
        return;
      }
      errEl.textContent = err instanceof Error ? err.message : 'Gagal membuat member.';
      errEl.classList.remove('hidden');
      hintEl?.classList.add('hidden');
      btn.disabled = false;
      btn.textContent = 'Buat member';
    }
  });
}

/**
 * O10 Pengingat
 */
export async function renderOwnerReminders(app: HTMLElement): Promise<void> {
  const savedTpl =
    localStorage.getItem('zapatocare_reminder_template') ||
    'Halo kak {nama}, sudah lebih dari 2 bulan sepatumu belum dirawat di ZapatoCare. Yuk kembali, poin member kakak masih aktif {poin} poin.';
  const formatMsg = (nama: string, poin: number) =>
    savedTpl.replace(/\{nama\}/g, nama).replace(/\{poin\}/g, String(poin));

  const renderBody = (res: PengingatResponse) => `
    <header class="space-y-0.5">
      <h1 class="text-2xl font-bold tracking-tight">Pengingat</h1>
      <p class="text-xs text-[var(--color-neutral-500)]">Member yang lebih dari ${res.batas_pengingat_hari} hari belum order.</p>
    </header>
    ${
      res.items.length === 0
        ? `<div class="py-16 text-center space-y-2.5">
            <div class="w-11 h-11 mx-auto rounded-full bg-[var(--color-primary-50)] text-[var(--color-primary-600)] flex items-center justify-center">
              <svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="m9 12 2 2 4-4"/></svg>
            </div>
            <p class="text-sm font-bold text-[var(--color-neutral-900)]">Semua member aktif</p>
            <p class="text-xs text-[var(--color-neutral-500)]">Tidak ada member yang perlu diingatkan.</p>
          </div>`
        : `<div class="space-y-3">
            ${res.items
              .map((m) => {
                const pesanText = formatMsg(m.nama, m.poin_aktif);
                return `
                  <div class="card-surface p-4 space-y-3">
                    <div class="flex items-center justify-between gap-3">
                      <div class="flex items-center gap-3 min-w-0">
                        <span class="w-9 h-9 rounded-full bg-[var(--color-primary-600)] text-white text-xs font-bold flex items-center justify-center shrink-0">
                          ${escapeHtml(m.nama.charAt(0).toUpperCase())}
                        </span>
                        <div class="min-w-0">
                          <div class="text-sm font-bold text-[var(--color-neutral-900)] truncate">${escapeHtml(m.nama)}</div>
                          <div class="text-[11px] text-[var(--color-neutral-500)]">Order terakhir ${m.order_terakhir ? formatTanggal(m.order_terakhir) : '—'}</div>
                        </div>
                      </div>
                      <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[var(--color-primary-50)] text-[var(--color-primary-700)] whitespace-nowrap shrink-0">
                        <span class="w-1.5 h-1.5 rounded-full bg-[var(--color-primary-600)]"></span>
                        ${m.hari_sejak_order ?? 0} hari
                      </span>
                    </div>
                    <p class="text-xs leading-relaxed text-[var(--color-neutral-700)] bg-[var(--color-neutral-50)] p-3 rounded-[var(--radius-md)]">${escapeHtml(pesanText)}</p>
                    <button type="button" data-copy="${escapeHtml(pesanText)}" class="btn-pill btn-primary w-full !min-h-[40px] text-xs font-semibold flex items-center justify-center gap-2">
                      <svg viewBox="0 0 24 24" class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                      <span>Salin pesan</span>
                    </button>
                  </div>
                `;
              })
              .join('')}
          </div>`
    }
  `;

  const wireCopy = (container: Element) => {
    container.querySelectorAll<HTMLButtonElement>('[data-copy]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const msg = btn.getAttribute('data-copy');
        if (!msg) return;
        await navigator.clipboard.writeText(msg);
        const origHtml = btn.innerHTML;
        btn.className =
          'btn-pill btn-ghost w-full !min-h-[40px] text-xs font-semibold flex items-center justify-center gap-2 text-[var(--color-neutral-800)]';
        btn.innerHTML = `<svg viewBox="0 0 24 24" class="w-3.5 h-3.5 text-emerald-600" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg><span>Tersalin</span>`;
        showMobileToast('Pesan disalin');
        setTimeout(() => {
          btn.className =
            'btn-pill btn-primary w-full !min-h-[40px] text-xs font-semibold flex items-center justify-center gap-2';
          btn.innerHTML = origHtml;
        }, 1800);
      });
    });
  };

  const cached = getCached<PengingatResponse>('/api/pengingat');
  app.innerHTML = `
    <main class="min-h-screen px-5 pt-10 pb-28 flex justify-center" style="${ownerPageBgStyle()}">
      <div id="o10-body" class="w-full max-w-[390px] space-y-4 page-enter">
        ${
          cached
            ? renderBody(cached)
            : `
              <header class="space-y-0.5">
                <h1 class="text-2xl font-bold tracking-tight">Pengingat</h1>
                <p class="text-xs text-[var(--color-neutral-500)]">Memuat daftar pengingat...</p>
              </header>
              <div class="space-y-3 animate-pulse">
                <div class="h-40 card-surface"></div>
                <div class="h-40 card-surface"></div>
              </div>
            `
        }
      </div>
      ${renderOwnerTabBar('pengingat')}
    </main>
  `;
  bindNavButtons(app);
  if (cached) wireCopy(app);

  try {
    const res = await apiRequest<PengingatResponse>('/api/pengingat');
    const bodyEl = app.querySelector('#o10-body');
    if (bodyEl && (!cached || JSON.stringify(cached) !== JSON.stringify(res))) {
      bodyEl.innerHTML = renderBody(res);
      wireCopy(bodyEl);
    }
  } catch (err) {
    if (err instanceof ApiClientError && err.status === 401) {
      navigate('/admin/masuk', true);
    }
  }
}

/**
 * O11 Pengaturan
 */
export async function renderOwnerSettings(app: HTMLElement): Promise<void> {
  const renderSettingsBody = (s: OwnerSettingsResponse) => `
          <h1 class="text-2xl font-bold tracking-tight">Pengaturan</h1>

          <form id="o11-settings-form" class="card-surface p-5 space-y-4">
            <div>
              <h2 class="text-sm font-bold text-[var(--color-neutral-900)]">Aturan poin</h2>
              <p class="text-[11px] text-[var(--color-neutral-500)] mt-0.5">Perubahan berlaku untuk transaksi berikutnya.</p>
            </div>

            <div class="space-y-3 text-xs">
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
                <div id="o11-batas-wrap" class="flex items-center rounded-[var(--radius-md)] border border-[var(--color-neutral-200)] bg-white focus-within:border-[var(--color-primary-600)] focus-within:ring-2 focus-within:ring-[var(--color-primary-100)] transition-all overflow-hidden">
                  <input id="o11-batas-input" name="batas_potongan_persen" type="number" min="1" value="${s.batas_potongan_persen}" class="w-full px-3.5 py-2.5 text-sm font-mono-tabular font-semibold text-[var(--color-neutral-900)] outline-none bg-transparent" required />
                  <span class="pr-3.5 font-medium text-[var(--color-neutral-500)] select-none">%</span>
                </div>
                <p id="o11-batas-err" class="hidden text-[11px] font-medium text-[var(--color-danger-600)] mt-1">Maksimal 100%.</p>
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

              <div class="pt-2 space-y-3">
                <div class="text-[11px] font-semibold tracking-wider text-[var(--color-neutral-400)] uppercase">KARTU FISIK</div>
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

            <p id="o11-msg" class="hidden text-xs font-medium"></p>
            <button id="o11-save-btn" type="submit" class="btn-pill btn-primary w-full font-semibold">Simpan pengaturan</button>
          </form>

          <section class="card-surface p-5 space-y-2">
            <h2 class="text-sm font-bold text-[var(--color-neutral-900)]">Keamanan</h2>
            <div class="divide-y divide-[var(--color-neutral-100)]">
              <button id="o11-open-pin-modal" type="button" class="w-full py-3 flex items-center justify-between gap-3 text-left cursor-pointer">
                <span class="flex items-center gap-3">
                  <span class="w-8 h-8 rounded-full bg-[var(--color-primary-50)] text-[var(--color-primary-600)] flex items-center justify-center shrink-0">
                    <svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.5" cy="15.5" r="4.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/></svg>
                  </span>
                  <span class="text-xs font-semibold text-[var(--color-neutral-900)]">Ubah PIN admin</span>
                </span>
                <svg viewBox="0 0 24 24" class="w-4 h-4 text-[var(--color-neutral-400)]" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
              </button>

              <button id="o11-logout" type="button" class="w-full py-3 flex items-center gap-3 text-left cursor-pointer">
                <span class="w-8 h-8 rounded-full bg-red-50 text-[var(--color-danger-600)] flex items-center justify-center shrink-0">
                  <svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
                </span>
                <span class="text-xs font-semibold text-[var(--color-danger-600)]">Keluar</span>
              </button>
            </div>
            <p class="text-[11px] text-[var(--color-neutral-400)] pt-1">ZapatoCare Member - Versi 1.0</p>
          </section>
  `;

  const wireSettings = () => {

    const batasInput = app.querySelector<HTMLInputElement>('#o11-batas-input');
    const batasWrap = app.querySelector<HTMLElement>('#o11-batas-wrap');
    const batasErr = app.querySelector<HTMLElement>('#o11-batas-err');
    const saveBtn = app.querySelector<HTMLButtonElement>('#o11-save-btn');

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

    app.querySelector<HTMLFormElement>('#o11-settings-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!validateBatas()) return;
      const form = e.currentTarget as HTMLFormElement;
      const fd = new FormData(form);
      const payload = Object.fromEntries(
        Array.from(fd.entries()).map(([k, v]) => [k, Number(v)])
      );
      const msgEl = app.querySelector<HTMLElement>('#o11-msg');
      try {
        await apiRequest('/api/settings', { method: 'PUT', body: payload });
        msgEl?.classList.add('hidden');
        showMobileToast('Pengaturan disimpan');
      } catch (err) {
        if (msgEl) {
          msgEl.textContent = err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.';
          msgEl.className = 'text-xs font-medium text-[var(--color-danger-600)]';
        }
      }
    });

    app.querySelector('#o11-open-pin-modal')?.addEventListener('click', () => {
      openMobileBottomSheet(app, (body, close) => {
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
              <p class="text-xs text-[var(--color-neutral-500)] mt-1">Verifikasi PIN admin saat ini sebelum membuat PIN baru.</p>
            </div>
            ${renderPinBoxesHtml('o11-pm-lama', 'PIN lama')}
            <p id="o11-pm1-err" class="${errorMsg ? '' : 'hidden'} text-xs font-medium text-[var(--color-danger-600)]">${escapeHtml(errorMsg ?? '')}</p>
            <div class="space-y-2 pt-1">
              <button id="o11-pm-next" type="button" class="btn-pill btn-primary w-full font-semibold" disabled>Lanjut</button>
              <button id="o11-pm-cancel" type="button" class="btn-pill btn-ghost w-full">Batal</button>
            </div>
          `;
          body.querySelector('#o11-pm-cancel')?.addEventListener('click', close);
          const nextBtn = body.querySelector<HTMLButtonElement>('#o11-pm-next')!;
          const err1El = body.querySelector<HTMLElement>('#o11-pm1-err')!;
          const oldInput = wirePinBoxes(body, 'o11-pm-lama', (val) => {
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
              await apiRequest('/api/owner/masuk', {
                method: 'POST',
                body: { pin: val },
              });
              pinLama = val;
              renderStep2();
            } catch (err) {
              const msg =
                err instanceof ApiClientError && err.status === 401
                  ? 'PIN admin lama salah.'
                  : err instanceof Error
                    ? err.message
                    : 'PIN admin lama salah.';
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
                ${renderPinBoxesHtml('o11-pm-baru', 'PIN baru')}
                <p id="o11-pm2-err1" class="hidden text-[11px] font-medium text-[var(--color-danger-600)] mt-1"></p>
              </div>
              <div>
                ${renderPinBoxesHtml('o11-pm-ulang', 'Ulangi PIN baru')}
                <p id="o11-pm2-err2" class="hidden text-[11px] font-medium text-[var(--color-danger-600)] mt-1">PIN tidak sama.</p>
              </div>
            </div>
            <div class="rounded-[var(--radius-md)] bg-[var(--color-primary-50)] text-[var(--color-primary-800)] px-3.5 py-2.5 text-[11px] flex items-center gap-2">
              <svg viewBox="0 0 24 24" class="w-4 h-4 shrink-0 text-[var(--color-primary-600)]" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>
              <span>Hindari tanggal lahir atau angka berurutan.</span>
            </div>
            <div class="space-y-2 pt-1">
              <button id="o11-pm-save" type="button" class="btn-pill btn-primary w-full font-semibold" disabled>Simpan PIN</button>
              <button id="o11-pm-cancel" type="button" class="btn-pill btn-ghost w-full">Batal</button>
            </div>
          `;
          body.querySelector('#o11-pm-cancel')?.addEventListener('click', close);
          const savePinBtn = body.querySelector<HTMLButtonElement>('#o11-pm-save')!;
          const err1 = body.querySelector<HTMLElement>('#o11-pm2-err1')!;
          const err2 = body.querySelector<HTMLElement>('#o11-pm2-err2')!;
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

          wirePinBoxes(body, 'o11-pm-baru', (val) => {
            v1 = val;
            validate();
          });
          wirePinBoxes(body, 'o11-pm-ulang', (val) => {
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
              close();
              showMobileToast('PIN diperbarui');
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
    });

    app.querySelector('#o11-logout')?.addEventListener('click', () => {
      openMobileBottomSheet(app, (body, close) => {
        body.className = 'space-y-4 pt-1';
        body.innerHTML = `
          <div>
            <h3 class="text-base font-bold text-[var(--color-neutral-900)]">Keluar dari akun?</h3>
            <p class="text-xs text-[var(--color-neutral-600)] mt-1">Kamu perlu memasukkan PIN admin lagi.</p>
          </div>
          <div class="space-y-2 pt-1">
            <button id="o11-lo-confirm" type="button" class="btn-pill bg-[var(--color-danger-600)] hover:bg-[var(--color-danger-700)] text-white w-full font-semibold">Keluar</button>
            <button id="o11-lo-cancel" type="button" class="btn-pill btn-ghost w-full">Batal</button>
          </div>
        `;
        body.querySelector('#o11-lo-cancel')?.addEventListener('click', close);
        body.querySelector('#o11-lo-confirm')?.addEventListener('click', async () => {
          await apiRequest('/api/owner/keluar', { method: 'POST' });
          close();
          navigate('/admin/masuk', true);
        });
      });
    });
  };

  const cached = getCached<OwnerSettingsResponse>('/api/settings');
  app.innerHTML = `
    <main class="min-h-screen px-5 pt-10 pb-28 flex justify-center" style="${ownerPageBgStyle()}">
      <div id="o11-body" class="w-full max-w-[390px] space-y-5 page-enter">
        ${
          cached
            ? renderSettingsBody(cached)
            : `
              <h1 class="text-2xl font-bold tracking-tight">Pengaturan</h1>
              <div class="space-y-4 animate-pulse">
                <div class="h-80 card-surface"></div>
                <div class="h-44 card-surface"></div>
              </div>
            `
        }
      </div>
      ${renderOwnerTabBar('pengaturan')}
    </main>
  `;
  bindNavButtons(app);
  if (cached) wireSettings();

  try {
    const fresh = await apiRequest<OwnerSettingsResponse>('/api/settings');
    const bodyEl = app.querySelector('#o11-body');
    if (!cached && bodyEl) {
      bodyEl.innerHTML = renderSettingsBody(fresh);
      wireSettings();
    }
  } catch (err) {
    if (err instanceof ApiClientError && err.status === 401) {
      navigate('/admin/masuk', true);
    }
  }
}
