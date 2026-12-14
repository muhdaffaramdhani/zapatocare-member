# 04. Spesifikasi UI/UX, Design Tokens, dan Peta Layar

Acuan visual utama adalah file Figma **ZapatoCare-Member** (`NurLPDnLsjcMtOINoRtJ4m`, Versi 1.2 · 6 Desember 2026) yang terdiri dari 8 halaman: `00 Cover`, `01 Foundation`, `02 Components`, `03 Customer Mobile`, `04 Owner Mobile`, `05 Owner Desktop`, `06 Flow`, dan `07 Print`.

---

## 1. Design Tokens (`src/tokens.css`)

Nama Variable Figma dikonversi ke CSS custom property dengan format kebab-case:

- **Primary:** `--color-primary-50: #F2F7FC`, `--color-primary-100: #E5EEF9`, `--color-primary-200: #C7DDF3`, `--color-primary-500: #0066CC`, `--color-primary-600: #0057AD`, `--color-primary-700: #00478D`, `--color-primary-800: #00386F`
- **Neutral:** `--color-neutral-0: #FFFFFF`, `--color-neutral-25: #FAFBFC`, `--color-neutral-50: #F2F2F7`, `--color-neutral-100: #E5E5EA`, `--color-neutral-200: #D4D4D8`, `--color-neutral-500: #71717A`, `--color-neutral-600: #52525B`, `--color-neutral-900: #18181B`
- **Status & Poin:** `--color-amber-100: #FEF3C7`, `--color-amber-500: #F59E0B`, `--color-amber-700: #B45309`, `--color-success-100: #D1FAE5`, `--color-success-700: #047857`, `--color-danger-100: #FEE2E2`, `--color-danger-600: #DC2626`, `--color-warning-100: #FFEDD5`, `--color-warning-700: #C2410C`, `--color-info-600: #4F46E5`
- **Tipografi:** `Inter` untuk UI & judul; `JetBrains Mono` untuk kode member dan angka tabular (`Number/XL`, `Number/L`, `Mono/M`, `Mono/L`).
- **Radius & Spacing:** `--radius-md: 12px`, `--radius-lg: 16px`, `--radius-xl: 24px`, `--radius-2xl: 32px`, `--radius-full: 999px` (tombol, chip, dan segmented control berbentuk pil).
- **Gaya:** Mode terang saja, kedalaman halus (`Elevation/1`–`Elevation/4`), efek kaca (`Glass/Blur`) hanya pada `TabBar` mengambang dan `TopBar`, serta logo dari `assets/logo.png` (`LogoMark` & `LogoLockup`).

---

## 2. Peta Layar & Komponen Utama

### A. Layar Pelanggan Mobile (`390×844`)
- `C1 · Masuk Pelanggan`: input prefix `ZC-` + 6 karakter kode + `InputPin` 6 digit (beserta state Error, Loading, Terkunci).
- `C2 · Buat PIN`: khusus login pertama kali (`pin_hash === null`).
- `C3 · Kartu Member`: `MemberCard` (kode, nama, poin aktif, QR terenkripsi), ringkasan poin (`setara potongan`), 3 riwayat terbaru, plus variasi `Banner` Pengingat (`>60 hari`) dan `Banner` Segera Hangus (`<=30 hari`).
- `C4 · Riwayat`: `SegmentedControl` (`Semua` / `Pakai poin`), dikelompokkan per bulan.
- `C5 · Akun`: ubah PIN, panduan pasang PWA di layar utama (iOS/Android), dan konfirmasi keluar.

### B. Layar Owner Mobile (`390×844`)
- `O1 · Masuk Owner`: PIN owner.
- `O2 · Beranda`: kartu aksi cepat Scan QR, 2 `StatCard` hari ini, 3 member perlu diingatkan teratas, 3 aktivitas terbaru, `TabBarOwner` mengambang + FAB Scan.
- `O3 · Pemindai QR`: kamera `html5-qrcode` (back camera) + input manual prefix `ZC-` + state `Ditemukan`, `TidakDitemukan`, `QRTidakValid`, `Izin`.
- `O4 · Detail Member`: info member, tombol `Catat transaksi`, `Ubah info`, `Terbitkan kartu fisik` (modal pilih `Kartu E-money Custom` / `Tag Lanyard` / `Paket` via `Tukar poin` atau `Bayar tunai` + unduh file cetak), dan `Reset PIN`.
- `O5 · Catat Transaksi` & `O6 · Transaksi Berhasil`: input harga jasa, toggle `Cash`/`QRIS`, pakai poin dengan pratinjau `A-16` (debounce 300 ms), struk hasil transaksi.
- `O7` Daftar Member, `O8`–`O9` Buat Member & Kartu Dibuat, `O10` Pengingat (tombol `Salin pesan`), `O11` Pengaturan (8 inputaturan poin & harga kartu fisik + ubah PIN owner).

### C. Layar Admin Desktop (`1440×900`, `>= 1024px`)
- `D0 · Masuk Admin`: split 2 panel (kiri panel merek biru, kanan form PIN).
- `D1 · Dashboard`: `Sidebar` (264px) + `TopBar` (72px), 4 `StatCard`, grafik batang transaksi per minggu, 3 pengingat, dan 4 aktivitas terbaru.
- `D2 · Daftar Member` (`DataTable`), `D3 · Detail Member` (2 kolom + modal terbitkan kartu fisik), `D4 · Catat Transaksi` (`SideSheet` 480px di kanan `D3`), `D5 · Pengingat`, `D6 · Pengaturan`, `D7 · Buat Member` (`ModalDesktop` 560px).

### D. File Cetak Kartu (`P1`)
- Ekspor PNG 300 dpi tanpa garis panduan: **Kartu Horizontal** (`1082×708` px) dan **Tag Lanyard Vertikal** (`708×1082` px) berisi QR terenkripsi yang terbaca pemindai `O3`.

---

## 3. Data Dummy Standar (Uji & Demo)
- **8 Member Uji:** Rani (`ZC-8F3K2Q`, Aktif, 133 poin), Dimas (`ZC-4M9T7B`, Aktif, 46 poin), Salsa (`ZC-2X6P8D`, Aktif, 310 poin, 64 hari), Kevin (`ZC-9H5N3C`, Aktif, 205 poin), Nabila (`ZC-7R2W4F`, Aktif, 64 poin, 61 hari), Bagas (`ZC-3L8V6J`, Aktif, 12 poin, 76 hari), Tiara (`ZC-5D1Q9K`, Aktif, 88 poin), Fikri (`ZC-6B4Z2M`, Nonaktif, 33 poin).
- **Format Pesan Pengingat:** `Halo kak {nama}, sudah lebih dari 2 bulan sepatumu belum dirawat di Zapatocare. Yuk kembali, poin member kakak masih aktif {poin} poin.`
