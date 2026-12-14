# ZapatoCare Member

Platform keanggotaan digital berbasis QR dan poin untuk **ZapatoCare** (Sneaker & Shoe Laundry). Aplikasi ini dirancang sebagai Progressive Web App (PWA) responsif dengan dua aplikasi instalasi terpisah (**ZC Member** untuk pelanggan dan **ZC Admin** untuk kasir/pengelola) yang berjalan di atas satu basis kode, satu backend API serverless, dan satu database PostgreSQL.

---

## Pratinjau Antarmuka

### 1. Portal Pelanggan (`ZC Member` — Mobile)

| Masuk Pelanggan | Buat PIN Awal | Kartu Member & QR |
| :---: | :---: | :---: |
| <img src="tests/screenshots/01-c1-masuk-pelanggan.png" alt="Masuk Pelanggan" width="170" height="368" /> | <img src="tests/screenshots/02-c2-buat-pin.png" alt="Buat PIN" width="170" height="368" /> | <img src="tests/screenshots/03-c3-kartu-member.png" alt="Kartu Member" width="170" height="368" /> |

| Riwayat Poin | Akun & Panduan PWA |
| :---: | :---: |
| <img src="tests/screenshots/04-c4-riwayat.png" alt="Riwayat Poin" width="170" height="368" /> | <img src="tests/screenshots/05-c5-akun.png" alt="Akun Member" width="170" height="368" /> |

### 2. Portal Admin Mobile (`ZC Admin` — Mobile)

| Masuk Admin | Beranda Kasir | Daftar Member | Detail Member |
| :---: | :---: | :---: | :---: |
| <img src="tests/screenshots/06-o1-masuk-owner.png" alt="Masuk Admin Mobile" width="170" height="368" /> | <img src="tests/screenshots/07-o2-beranda.png" alt="Beranda Admin Mobile" width="170" height="368" /> | <img src="tests/screenshots/08-o7-daftar-member.png" alt="Daftar Member Mobile" width="170" height="368" /> | <img src="tests/screenshots/09-o4-detail-member.png" alt="Detail Member Mobile" width="170" height="368" /> |

| Catat Transaksi | Pengingat Member | Pengaturan & Ubah PIN |
| :---: | :---: | :---: |
| <img src="tests/screenshots/10-o5-catat-transaksi.png" alt="Catat Transaksi Mobile" width="170" height="368" /> | <img src="tests/screenshots/11-o10-pengingat.png" alt="Pengingat Mobile" width="170" height="368" /> | <img src="tests/screenshots/12-o11-pengaturan.png" alt="Pengaturan Mobile" width="170" height="368" /> |

### 3. Dashboard Admin Desktop (`>= 1024px`)

| Masuk Admin | Dashboard KPI & Grafik |
| :---: | :---: |
| <img src="tests/screenshots/13-d0-masuk-admin.png" alt="Masuk Admin Desktop" width="380" height="238" /> | <img src="tests/screenshots/14-d1-dashboard.png" alt="Dashboard Admin" width="380" height="238" /> |

| Daftar Member | Detail Member & Grafik Poin |
| :---: | :---: |
| <img src="tests/screenshots/15-d2-daftar-member.png" alt="Daftar Member Desktop" width="380" height="238" /> | <img src="tests/screenshots/16-d3-detail-member.png" alt="Detail Member Desktop" width="380" height="238" /> |

| Side Sheet Catat Transaksi | Pengingat Member Pasif |
| :---: | :---: |
| <img src="tests/screenshots/17-d4-sidesheet-transaksi.png" alt="Side Sheet Catat Transaksi" width="380" height="238" /> | <img src="tests/screenshots/18-d5-pengingat.png" alt="Pengingat Admin Desktop" width="380" height="238" /> |

| Pengaturan Sistem |
| :---: |
| <img src="tests/screenshots/19-d6-pengaturan.png" alt="Pengaturan Admin Desktop" width="380" height="238" /> |

---

## Fitur & Kapabilitas

### Portal Pelanggan (`/masuk`, `/kartu`, `/riwayat`, `/akun`)
- **Autentikasi Kode Member & PIN:** Kode member acak berformat `ZC-XXXXXX` dan PIN 6 digit (hash `bcryptjs`) dengan alur pembuatan PIN awal pada login pertama serta opsi *Lupa PIN*.
- **Kartu Member Digital & QR:** Menampilkan saldo poin aktif, kode QR terenkripsi (`AES-256-GCM`) yang dapat di-flip untuk melihat riwayat poin, serta tautan login terenkripsi agar kode member tidak terekspos secara langsung di URL.
- **Riwayat & Akun:** Riwayat perolehan/penukaran poin per bulan, ubah PIN, dan panduan instalasi PWA di Android/iOS.

### Portal Admin Mobile & Desktop (`/admin`)
- **Dashboard & Analitik:** Ringkasan KPI bulan berjalan (transaksi, omzet, poin diterbitkan/ditukar, member aktif) dan grafik mingguan.
- **Pemindai QR & Pencatatan Transaksi:** Pemindaian QR via kamera belakang (`html5-qrcode`) atau pencarian kode/nama member. Mendukung pembayaran **Cash** dan **QRIS** dengan kalkulasi potongan poin atomik (batas maksimal 50%, pembulatan Cash ke kelipatan Rp1.000).
- **Manajemen Member & Kartu Fisik:** Tambah member baru, aktif/nonaktifkan atau hapus member, reset PIN, serta penerbitan kartu fisik (tukar poin atau bayar tunai) lengkap dengan ekspor PNG 300 dpi (`1082×708` px).
- **Pengingat Member Pasif:** Daftar otomatis member yang belum bertransaksi melebihi ambang hari (default `> 60 hari`) dengan template pesan siap salin.
- **Pengaturan Sistem:** Konfigurasi rasio perolehan poin, nilai tukar poin, batas potongan, masa berlaku poin, batas pengingat, harga kartu fisik, serta ubah PIN admin 2 tahap.

### Pemisahan Aplikasi PWA (`ZC Member` & `ZC Admin`)
- **`ZC Member`** ([public/manifest.webmanifest](public/manifest.webmanifest), [index.html](index.html)): `start_url: "/masuk"`, `id: "/masuk"`.
- **`ZC Admin`** ([public/admin-manifest.webmanifest](public/admin-manifest.webmanifest), [admin.html](admin.html)): `start_url: "/admin"`, `scope: "/admin"`, `id: "/admin"`.
- Konfigurasi rewrite pada [vercel.json](vercel.json) dan [vite.config.ts](vite.config.ts) memastikan kedua aplikasi dapat dipasang terpisah pada satu perangkat yang sama.

---

## Tumpukan Teknologi

| Lapisan | Teknologi |
| :--- | :--- |
| **Frontend** | Vite 6, TypeScript (`strict`), Tailwind CSS v4, `qrcode`, `html5-qrcode` |
| **Backend** | Vercel Serverless Functions (single router [api/router.ts](api/router.ts) → `api/_handlers/*`) |
| **Database** | Supabase PostgreSQL ([supabase/schema.sql](supabase/schema.sql) dengan RPC atomik `catat_transaksi` & `terbitkan_kartu`) |
| **Keamanan** | JWT (`jose`) via `HttpOnly` cookie terpisah untuk pelanggan & admin, `bcryptjs`, enkripsi `AES-256-GCM` |
| **Pengujian** | `tsx` unit/integration tests + Playwright E2E ([tests/e2e.test.ts](tests/e2e.test.ts)) |

---

## Struktur Direktori

```text
zapatocare-member/
├── api/
│   ├── router.ts               # Entry point tunggal Vercel Serverless Function (/api/*)
│   ├── _handlers/              # Handler endpoint auth, member, transaksi, kartu, pengaturan
│   └── _lib/                   # Utilitas DB, JWT, kripto AES-256-GCM, kalkulasi poin
├── public/
│   ├── assets/                 # Logo, ikon PWA, dan latar kartu member
│   ├── manifest.webmanifest    # Manifest PWA untuk ZC Member
│   ├── admin-manifest.webmanifest # Manifest PWA untuk ZC Admin
│   └── sw.js                   # Service Worker minimal
├── scripts/
│   ├── apply_schema.ts         # Migrasi skema SQL ke PostgreSQL
│   └── seed_owner.ts           # Inisialisasi PIN admin & data awal
├── src/
│   ├── components/             # Komponen UI bersama (kartu, modal, toast, ikon)
│   ├── pages/                  # Halaman pelanggan, admin mobile, dan admin desktop
│   └── lib/                    # Router client, API client, renderer PNG 300 dpi
├── supabase/
│   └── schema.sql              # Skema tabel, indeks, dan stored procedure PostgreSQL
├── tests/
│   ├── *.test.ts               # Pengujian unit, integrasi API, keamanan, dan E2E Playwright
│   └── screenshots/            # Dokumentasi visual hasil pengujian E2E
├── admin.html                  # Entry HTML khusus PWA ZC Admin
├── index.html                  # Entry HTML PWA ZC Member
├── vercel.json                 # Rewrite API dan pemisahan HTML PWA
└── vite.config.ts              # Konfigurasi Vite multi-page & dev API middleware
```

---

## Pengembangan Lokal

### 1. Konfigurasi Environment
Salin `.env.example` menjadi `.env.local`, lalu isi seluruh variabel berikut:

```env
SUPABASE_URL=https://your-project-id.supabase.co
SUPABASE_SERVICE_ROLE_KEY=...
JWT_SECRET_CUSTOMER=...
JWT_SECRET_OWNER=...
QR_KEY=...                  # 64 karakter hex (32 byte AES-256-GCM)
OWNER_PIN_INITIAL=202605    # PIN awal admin (6 digit)
DIRECT_URL=...              # Opsional, koneksi PostgreSQL langsung untuk skrip migrasi
```

### 2. Instalasi & Menjalankan Server

```bash
npm install
npx tsx scripts/apply_schema.ts
npx tsx scripts/seed_owner.ts
npm run dev
```

### 3. Verifikasi & Pengujian

```bash
npm run typecheck           # Pemeriksaan tipe TypeScript
npm run build               # Build produksi (dist/index.html & dist/admin.html)
npx tsx tests/e2e.test.ts   # Pengujian E2E Playwright + pembaruan tests/screenshots/
```

---

## Deploy Produksi (Vercel + Supabase)

1. Atur seluruh variabel pada `.env.example` (kecuali `DIRECT_URL`) di **Vercel → Project Settings → Environment Variables** untuk *Production* dan *Preview*.
2. Push ke branch `main`. Vercel otomatis menjalankan `npm run build` dan mendaftarkan 1 Serverless Function pada [api/router.ts](api/router.ts).
3. Verifikasi akses HTTPS dan instalasi masing-masing PWA:
   - **ZC Member:** buka `/masuk` lalu pilih *Add to Home Screen* / *Install app*.
   - **ZC Admin:** buka `/admin` lalu pilih *Add to Home Screen* / *Install app*.
