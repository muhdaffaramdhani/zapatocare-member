import type {
  CaraKartuFisik,
  JenisKartuFisik,
  MetodePembayaran,
  SettingsData,
  StatusKartuFisik,
  StatusMember,
} from '../shared/types.js';

export interface MemberSummaryItem {
  id: string;
  kode: string;
  nama: string;
  status: StatusMember;
  qr_versi: number;
  dibuat_pada: string;
  poin_aktif: number;
  setara_potongan: number;
  poin_segera_hangus: number;
  order_terakhir: string | null;
  hari_sejak_order: number | null;
  perlu_diingatkan: boolean;
}

export interface OwnerBerandaResponse {
  tanggal_hari_ini: string;
  tanggal_label: string;
  transaksi_hari_ini: number;
  omzet_hari_ini: number;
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

export interface MemberDetailResponse extends MemberSummaryItem {
  punya_pin: boolean;
  qr: string;
  kartu_fisik: Array<{
    id: string;
    jenis: JenisKartuFisik;
    cara: CaraKartuFisik;
    poin_dipakai: number;
    status: StatusKartuFisik;
    dicatat_pada: string;
  }>;
  riwayat: Array<{
    id: string;
    tanggal: string;
    harga_jasa: number;
    potongan_rupiah: number;
    nominal: number;
    metode: MetodePembayaran;
    poin_didapat: number;
    sisa_poin: number;
    tanggal_hangus: string;
  }>;
}

export interface TransaksiPreviewResponse {
  kode: string;
  poin_aktif: number;
  harga_jasa: number;
  metode: MetodePembayaran;
  poin_maks: number;
  poin_diminta: number;
  poin_dipakai: number;
  potongan: number;
  total_bayar: number;
  poin_baru: number;
  poin_setelah: number;
  disesuaikan: boolean;
}

export interface TransaksiReceiptResponse {
  kode: string;
  transaksi_id: string;
  harga_jasa: number;
  metode: MetodePembayaran;
  poin_dipakai: number;
  potongan: number;
  total_bayar: number;
  poin_didapat: number;
  poin_setelah: number;
  disesuaikan: boolean;
}

export interface PengingatResponse {
  batas_pengingat_hari: number;
  total: number;
  items: Array<MemberSummaryItem & { pesan: string }>;
}

export type OwnerSettingsResponse = SettingsData;

export function ownerPageBgStyle(): string {
  return 'background: radial-gradient(circle at 18% 0%, rgba(229, 238, 249, 0.75) 0%, rgba(250, 251, 252, 0) 48%), var(--color-neutral-25);';
}

export function renderOwnerTabBar(
  active: 'beranda' | 'member' | 'pengingat' | 'pengaturan'
): string {
  const items: Array<{
    id: 'beranda' | 'member' | 'pengingat' | 'pengaturan';
    label: string;
    path: string;
    icon: string;
  }> = [
    {
      id: 'beranda',
      label: 'Beranda',
      path: '/admin',
      icon: `<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>`,
    },
    {
      id: 'member',
      label: 'Member',
      path: '/admin/member',
      icon: `<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2 20c1.2-3.5 12.8-3.5 14 0"/><circle cx="17" cy="9" r="2.5"/><path d="M16 20c.8-2.2 4.8-2.2 6 0"/></svg>`,
    },
    {
      id: 'pengingat',
      label: 'Pengingat',
      path: '/admin/pengingat',
      icon: `<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="M18 8a6 6 0 1 0-12 0c0 7-3 7-3 7h18s-3 0-3-7"/><path d="M10 19a2 2 0 0 0 4 0"/></svg>`,
    },
    {
      id: 'pengaturan',
      label: 'Pengaturan',
      path: '/admin/pengaturan',
      icon: `<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
    },
  ];

  return `
    <nav aria-label="Navigasi Admin" class="fixed bottom-5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3">
      <div id="owner-tabbar" data-active-tab="${active}" class="relative bg-white/95 backdrop-blur-md border border-[var(--color-neutral-200)] rounded-full p-1.5 shadow-[0_12px_32px_-8px_rgba(24,24,27,0.16)] inline-flex items-center gap-1">
        <span data-tab-thumb class="absolute top-1.5 bottom-1.5 left-0 rounded-full bg-[var(--color-primary-600)] shadow-sm transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] pointer-events-none"></span>
        ${items
          .map((item) => {
            const isActive = item.id === active;
            return `
              <button
                type="button"
                data-nav="${item.path}"
                data-tab-id="${item.id}"
                aria-label="${item.label}"
                class="relative z-10 w-[52px] h-11 rounded-full flex items-center justify-center transition-colors duration-200 cursor-pointer ${
                  isActive
                    ? 'text-white'
                    : 'text-[var(--color-neutral-600)] hover:text-[var(--color-neutral-900)]'
                }"
              >
                ${item.icon}
              </button>
            `;
          })
          .join('')}
      </div>
      <button
        type="button"
        data-nav="/admin/scan"
        aria-label="Pindai QR"
        class="w-14 h-14 rounded-full bg-[var(--color-primary-600)] hover:bg-[var(--color-primary-700)] text-white shadow-[0_10px_24px_-6px_rgba(0,102,204,0.55)] flex items-center justify-center shrink-0 cursor-pointer transition-transform active:scale-95"
      >
        <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24">
          <path d="M4 7V5a1 1 0 0 1 1-1h2M20 7V5a1 1 0 0 0-1-1h-2M4 17v2a1 1 0 0 0 1 1h2M20 17v2a1 1 0 0 1-1 1h-2"/>
          <path d="M8 12h8"/>
        </svg>
      </button>
    </nav>
  `;
}

export function labelJenisKartu(jenis: JenisKartuFisik): string {
  switch (jenis) {
    case 'emoney_custom':
      return 'Kartu E-money Custom';
    case 'tag_lanyard':
      return 'Tag Lanyard';
    case 'paket':
      return 'Paket E-money + Tag';
  }
}
