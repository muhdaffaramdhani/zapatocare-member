# 01. Arsitektur Sistem, Struktur Proyek, Rute, dan Aturan Hitung

## 1. Keputusan Produk Final

| Aspek | Keputusan |
| --- | --- |
| Bentuk produk | Satu Web App responsif yang dapat dipasang sebagai PWA (*Add to Home Screen*). Tampilan mobile (`< 1024px`) untuk Pelanggan & Owner HP; tampilan desktop (`>= 1024px`) untuk Admin Dashboard. |
| Peran pengguna | **Pelanggan** (login `ZC-` + 6 karakter kode + PIN 6 digit) dan **Owner/Admin** (PIN owner yang sama di HP & desktop). |
| QR member | Berisi payload terenkripsi `AES-256-GCM` (`{kode}\|{qr_versi}`). Kamera bawaan HP hanya melihat teks acak. Hanya pemindai `O3` milik Owner yang sedang login yang dapat mendekripsi. Jika kartu hilang, `qr_versi` dinaikkan sehingga QR lama otomatis ditolak. |
| Perolehan poin | `1 poin` per `Rp1.000` dari **total bayar** (setelah potongan), dibulatkan ke bawah. |
| Nilai tukar poin | `1 poin = Rp50` (dapat diubah di Pengaturan). Tidak ada minimal pemakaian. |
| Batas potongan | Maksimal `50%` dari harga jasa pada setiap transaksi (dapat diubah di Pengaturan). |
| Metode pembayaran | `cash` atau `qris` (hanya dicatat; aplikasi tidak memproses pembayaran). |
| Pembulatan | **Cash:** poin disesuaikan ke bawah agar `total_bayar` kelipatan `Rp1.000`. **QRIS:** tanpa pembulatan. |
| Aturan lainnya | Masa berlaku poin `365 hari` per transaksi, pengurangan **FIFO** dari transaksi tertua yang masih aktif, pengingat `60 hari`, poin segera hangus `30 hari` (tetap). |
| Kartu fisik (add-on) | Dicetak pihak ketiga: `emoney_custom` (250 poin), `tag_lanyard` (100 poin), `paket` (300 poin), atau bayar tunai di luar aplikasi. Aplikasi mencatat status (`dipesan`, `diserahkan`, `hilang`) dan mengekspor file cetak PNG 300 dpi (`1082×708` horizontal, `708×1082` vertikal). |

---

## 2. Struktur Folder Target

```text
/
├─ index.html
├─ manifest.webmanifest
├─ sw.js                      # Service worker minimal agar PWA dapat dipasang (tanpa cache API)
├─ vercel.json                # Rewrite SPA ke index.html & routing /api/*
├─ package.json               # Dependencies: @supabase/supabase-js, bcryptjs, jose, qrcode
├─ /assets                    # Ikon PWA (192x192, 512x512 maskable), logo.png
├─ /src
│  ├─ tokens.css              # Design tokens (CSS custom properties dari Figma 01 Foundation)
│  ├─ components.css          # Komponen UI reusable (Button, InputText, InputPin, Card, MemberCard, dll.)
│  ├─ router.js               # Client-side router sesuai tabel rute
│  ├─ api.js                  # Wrapper fetch (credentials: 'same-origin')
│  ├─ format.js               # Format Rupiah ("Rp35.000"), tanggal ("5 Des 2026"), poin ("133 poin"), minus ("−")
│  ├─ hitung.js               # Pure logic aturan perhitungan transaksi (dipakai bersama klien & server)
│  └─ /pages                  # Modul tampilan per layar (C1–C5, O1–O11, D0–D7)
├─ /api                       # Vercel Serverless Functions (Node.js) — A-01 s/d A-22
└─ /supabase/schema.sql       # Skema tabel, RLS, dan fungsi SQL atomik
```

---

## 3. Peta Rute Aplikasi

| Rute | Layar | Akses |
| --- | --- | --- |
| `/masuk?kode=ZC-XXXXXX` | `C1` Masuk Pelanggan (dan `C2` Buat PIN jika `pin_hash` masih kosong) | Publik |
| `/kartu`, `/riwayat`, `/akun` | `C3` Kartu Member, `C4` Riwayat, `C5` Akun | Sesi Pelanggan |
| `/owner/masuk` | `O1` (HP) / `D0` (Desktop) | Publik |
| `/owner` | `O2` Beranda (HP) / `D1` Dashboard (Desktop) | Sesi Owner |
| `/owner/scan` | `O3` Pemindai QR (khusus mobile) | Sesi Owner |
| `/owner/member` | `O7` (HP) / `D2` (Desktop) Daftar Member | Sesi Owner |
| `/owner/member/baru` | `O8`–`O9` (HP) / `D7` Modal (Desktop) | Sesi Owner |
| `/owner/member/:kode` | `O4` (HP) / `D3` (Desktop) Detail Member + Terbitkan Kartu Fisik | Sesi Owner |
| `/owner/transaksi/:kode` | `O5`–`O6` (HP) / `D4` Side Sheet di atas `D3` (Desktop) | Sesi Owner |
| `/owner/pengingat` | `O10` (HP) / `D5` (Desktop) Daftar Pengingat | Sesi Owner |
| `/owner/pengaturan` | `O11` (HP) / `D6` (Desktop) Pengaturan | Sesi Owner |

> **Aturan Akses:** Sesi pelanggan dan sesi owner memakai dua cookie `HttpOnly` yang berbeda. Rute tanpa sesi yang sesuai otomatis dialihkan ke `/masuk` atau `/owner/masuk`.

---

## 4. Aturan Perhitungan Transaksi (`src/hitung.js`)

Notasi: `H` = harga jasa, `P` = poin aktif member, `q` = poin yang diminta.

1. `batas_rupiah = Math.floor(H * (batas_potongan_persen / 100))`
2. `p_maks = Math.min(P, Math.floor(batas_rupiah / nilai_tukar_poin))`
3. `p0 = pakai_maks ? p_maks : q`. Jika `p0 > p_maks`, tolak dengan galat `POIN_MELEBIHI_BATAS` (`"Maksimal {p_maks} poin."`).
4. **QRIS:** `p = p0`.  
   **Cash:** cari `p` terbesar `<= p0` sehingga `(H - nilai_tukar_poin * p) % 1000 === 0` (jika tidak ada, `p = 0`).
5. `potongan = nilai_tukar_poin * p`, lalu `total_bayar = H - potongan`.
6. `poin_baru = Math.floor(total_bayar / rupiah_per_poin)`.
7. `poin_setelah = P - p + poin_baru`.

### 6 Kasus Uji Wajib (`hitung.js` & `catat_transaksi`)

| No | H | P | Metode | q | p dipakai | Potongan | Total bayar | Poin baru | Poin setelah |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 35.000 | 133 | Cash | 75 | 60 | 3.000 | 32.000 | 32 | 105 |
| 2 | 35.000 | 133 | QRIS | 75 | 75 | 3.750 | 31.250 | 31 | 89 |
| 3 | 35.000 | 133 | Cash | maks | 120 | 6.000 | 29.000 | 29 | 42 |
| 4 | 35.000 | 133 | QRIS | maks | 133 | 6.650 | 28.350 | 28 | 28 |
| 5 | 20.000 | 500 | QRIS | maks | 200 | 10.000 | 10.000 | 10 | 310 |
| 6 | 35.000 | 133 | Cash | 0 | 0 | 0 | 35.000 | 35 | 168 |
