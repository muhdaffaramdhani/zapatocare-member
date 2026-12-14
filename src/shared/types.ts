export type MetodePembayaran = 'cash' | 'qris';
export type StatusMember = 'aktif' | 'nonaktif';
export type JenisKartuFisik = 'emoney_custom' | 'tag_lanyard' | 'paket';
export type CaraKartuFisik = 'poin' | 'tunai';
export type StatusKartuFisik = 'dipesan' | 'diserahkan' | 'hilang';

export interface SettingsData {
  rupiah_per_poin: number;
  nilai_tukar_poin: number;
  batas_potongan_persen: number;
  masa_berlaku_hari: number;
  batas_pengingat_hari: number;
  harga_emoney_poin: number;
  harga_tag_poin: number;
  harga_paket_poin: number;
}

export const DEFAULT_SETTINGS: SettingsData = {
  rupiah_per_poin: 1000,
  nilai_tukar_poin: 50,
  batas_potongan_persen: 50,
  masa_berlaku_hari: 365,
  batas_pengingat_hari: 60,
  harga_emoney_poin: 250,
  harga_tag_poin: 100,
  harga_paket_poin: 300,
};

export interface HitungTransaksiInput {
  hargaJasa: number;
  poinAktif: number;
  metode: MetodePembayaran;
  poinDiminta?: number;
  pakaiMaks?: boolean;
  settings?: Pick<
    SettingsData,
    'rupiah_per_poin' | 'nilai_tukar_poin' | 'batas_potongan_persen'
  >;
}

export interface HitungTransaksiOutput {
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

export interface ApiErrorPayload {
  kode: string;
  pesan: string;
  maks?: number;
}
