# Zapatocare Member

Platform member digital berbasis QR terenkripsi untuk **Zapatocare** (Sneaker & Shoe Laundry). Dibangun sebagai satu Web App PWA responsif untuk Pelanggan (mobile), Owner/Kasir (mobile + pemindai QR), dan Admin Dashboard (desktop `>= 1024px`).

## Fitur Utama
- **Kartu Member Digital & QR Terenkripsi (`AES-256-GCM`):** Kode member `ZC-XXXXXX` + PIN 6 digit (bcrypt), saldo poin aktif, riwayat transaksi per bulan, dan panduan pasang PWA.
- **Pemindai QR Owner & Catat Transaksi:** Kamera belakang (`html5-qrcode`) + input manual, perhitungan potongan poin Cash/QRIS atomik (pembulatan Cash Rp1.000, batas maksimal 50%, pengurangan FIFO).
- **Dashboard Admin Desktop:** Ringkasan KPI bulan berjalan, grafik mingguan, tabel member, side sheet transaksi, pengingat member pasif (`> 60 hari`), manajemen kartu fisik, dan ekspor PNG 300 dpi (`1082×708` & `708×1082`).

## Tumpukan Teknologi
- **Frontend:** Vite, TypeScript (`strict`), Tailwind CSS v4, `qrcode`, `html5-qrcode`
- **Backend:** Vercel Serverless Functions (`api/router.ts` → `api/_handlers/*`)
- **Database:** Supabase PostgreSQL (`supabase/schema.sql` + fungsi atomik `catat_transaksi` & `terbitkan_kartu`)

## Pengembangan Lokal
1. Salin `.env.example` menjadi `.env.local` dan isi seluruh variabel:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `JWT_SECRET_CUSTOMER`
   - `JWT_SECRET_OWNER`
   - `QR_KEY` (64 karakter hex / 32 byte)
   - `OWNER_PIN_INITIAL` (6 digit)
   - `DIRECT_URL` (opsional, untuk menjalankan migrasi SQL dari terminal)
2. Pasang dependensi dan jalankan server lokal:
   ```bash
   npm install
   npx tsx scripts/apply_schema.ts
   npx tsx scripts/seed_owner.ts
   npm run dev
   ```

## Deploy Produksi (Vercel + Supabase)
1. Pastikan seluruh variabel di `.env.example` (selain `DIRECT_URL`) sudah disetel di **Vercel → Project Settings → Environment Variables** untuk *Production* & *Preview*.
2. Push ke branch `main` (Vercel otomatis membangun `npm run build` dan mendaftarkan 1 Serverless Function di `api/router.ts`).
3. Verifikasi HTTPS, instalasi PWA (*Add to Home Screen*), dan pemindaian QR pada `/owner/scan` di Chrome Android / Safari iOS.
