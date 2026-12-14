# Spesifikasi Perancangan — Platform Member Digital Zapatocare

**Versi:** 1.3 (Adaptasi untuk Antigravity IDE)  
**Tanggal:** 14 Desember 2026  
**Acuan Utama:** Dokumen Acuan Gabungan v1.2 (6 Des 2026), Figma `ZapatoCare-Member` (`NurLPDnLsjcMtOINoRtJ4m`), serta dokumen manajemen proyek Kelompok 5 di `docs/`.

---

## Daftar Dokumen Perancangan

| Berkas | Isi |
| --- | --- |
| [01_arsitektur_dan_rute.md](01_arsitektur_dan_rute.md) | Keputusan produk, arsitektur Web App PWA responsif, struktur folder proyek, peta rute, dan aturan perhitungan transaksi. |
| [02_database_dan_fungsi.md](02_database_dan_fungsi.md) | Skema PostgreSQL Supabase (`schema.sql`), RLS, turunan data, serta fungsi atomik `catat_transaksi` dan `terbitkan_kartu`. |
| [03_api_dan_keamanan.md](03_api_dan_keamanan.md) | Kontrak lengkap 22 endpoint REST API (`A-01`–`A-22`), autentikasi cookie HttpOnly, hashing PIN bcrypt, dan enkripsi QR AES-256-GCM. |
| [04_ui_tokens_dan_komponen.md](04_ui_tokens_dan_komponen.md) | Design tokens (`tokens.css` dari Figma `01 Foundation`), daftar komponen, peta layar (`C1–C5`, `O1–O11`, `D0–D7`, `P1`), dan data dummy standar. |
| [05_rencana_pengujian_dan_cr.md](05_rencana_pengujian_dan_cr.md) | 31 skenario uji (`T-01`–`T-31`), keterbatasan sistem, dan catatan perubahan ruang lingkup (`CR-01`–`CR-06`) untuk Log Perubahan & Laporan Akhir. |

---

## Ringkasan Keputusan Teknis
- **Bentuk Produk:** Satu **Web App PWA responsif** (Mobile-First untuk Pelanggan & Owner HP; Desktop Admin Dashboard untuk layar `>= 1024px`).
- **Tumpukan Teknologi:** HTML, CSS, JavaScript (SPA tanpa build step berat) + Vercel Serverless Functions (`/api/*.js`) + Supabase PostgreSQL.
- **Keamanan & Privasi:**
  - Pelanggan login menggunakan **6 karakter kode member** (prefix `ZC-`) + **PIN 6 digit** (bcrypt).
  - Owner/Admin login menggunakan **PIN Owner** (cookie `HttpOnly`, terpisah dari sesi pelanggan).
  - Isi QR adalah **payload terenkripsi AES-256-GCM** (`{kode}|{qr_versi}`) yang hanya dapat didekripsi oleh Owner yang login melalui pemindai `O3`.
  - Nomor telepon dan alamat pelanggan tidak disimpan.
