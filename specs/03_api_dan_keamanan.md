# 03. Spesifikasi REST API dan Keamanan

## 1. Format Respons & Error

Semua respons berformat JSON. Format error standar:
```json
{
  "kode": "POIN_MELEBIHI_BATAS",
  "pesan": "Maksimal 133 poin.",
  "maks": 133
}
```
Kode status HTTP yang digunakan: `200`, `201`, `400`, `401`, `403`, `404`, `409`, `422`, `429`, `500`.

---

## 2. Daftar 22 Endpoint (`A-01` s/d `A-22`)

| No | Metode & Jalur | Akses | Fungsi |
| --- | --- | --- | --- |
| `A-01` | `POST /api/pelanggan/masuk` | Publik | Body `{kode, pin}`. Cek kunci brute-force, verifikasi hash PIN, set cookie sesi pelanggan. Jika `pin_hash` null, kembalikan `{perlu_buat_pin: true}`. |
| `A-02` | `POST /api/pelanggan/buat-pin` | Publik | Body `{kode, pin, pin_ulang}`. Hanya berlaku bila `pin_hash` masih kosong. Simpan hash & langsung buka sesi. |
| `A-03` | `POST /api/pelanggan/ubah-pin` | Pelanggan | Body `{pin_lama, pin_baru}`. |
| `A-04` | `POST /api/pelanggan/keluar` | Pelanggan | Menghapus cookie sesi pelanggan. |
| `A-05` | `GET /api/pelanggan/kartu` | Pelanggan | Nama, kode, status, poin aktif, setara potongan, order terakhir, hari sejak order, poin segera hangus, 3 riwayat terbaru, dan `qr` terenkripsi. |
| `A-06` | `GET /api/pelanggan/riwayat?jenis=semua\|pakai` | Pelanggan | Riwayat dikelompokkan per bulan. |
| `A-07` | `POST /api/owner/masuk` | Publik | Body `{pin}`. Verifikasi PIN owner & set cookie sesi owner. |
| `A-08` | `POST /api/owner/keluar`, `POST /api/owner/ubah-pin` | Owner | Keluar dan ubah PIN owner. |
| `A-09` | `GET /api/owner/beranda` | Owner | Tanggal hari ini, transaksi & omzet hari ini, 3 pengingat teratas, 3 aktivitas terbaru. |
| `A-10` | `GET /api/owner/dashboard` | Owner | KPI bulan berjalan, grafik transaksi per minggu, daftar pengingat, aktivitas terbaru. |
| `A-11` | `GET /api/members?q=&filter=semua\|perlu&halaman=` | Owner | Daftar member beserta poin aktif, order terakhir, dan hari sejak order. |
| `A-12` | `POST /api/members` | Owner | Body `{nama}`. Buat kode acak `ZC-XXXXXX`, kembalikan kode, link kartu, dan `qr` terenkripsi. |
| `A-13` | `GET /api/members/:kode` | Owner | Detail member, info kartu fisik, seluruh riwayat, dan `qr` terenkripsi. |
| `A-14` | `PATCH /api/members/:kode` | Owner | Ubah `nama` atau `status` (`aktif` / `nonaktif`). |
| `A-15` | `POST /api/members/:kode/reset-pin` | Owner | Mengosongkan `pin_hash`, `pin_gagal`, dan `pin_terkunci_sampai`. |
| `A-16` | `POST /api/transaksi/hitung` | Owner | Body `{kode, harga, metode, poin_diminta, pakai_maks}`. Pratinjau tanpa menulis ke DB (memakai `src/hitung.js`). |
| `A-17` | `POST /api/transaksi` | Owner | Body sama dengan `A-16`. Memanggil fungsi SQL `catat_transaksi` dan mengembalikan data struk (`O6`). |
| `A-18` | `GET /api/pengingat` | Owner | Daftar member perlu diingatkan (`> batas_pengingat_hari`) beserta pesan siap salin. |
| `A-19` | `GET /api/settings`, `PUT /api/settings` | Owner | Membaca dan mengubah 8 pengaturan (5 aturan poin + 3 harga kartu fisik). |
| `A-20` | `POST /api/members/:kode/kartu` | Owner | Body `{jenis, cara}`. Memanggil `terbitkan_kartu`, mengembalikan detail penerbitan, sisa poin, dan `qr`. |
| `A-21` | `PATCH /api/kartu/:id` | Owner | Body `{status}` (`dipesan`, `diserahkan`, `hilang`). Jika `hilang`, naikkan `qr_versi` member agar QR lama ditolak. |
| `A-22` | `POST /api/owner/scan` | Owner | Body `{payload}`. Dekripsi AES-256-GCM, cek `{kode}\|{versi}` terhadap `qr_versi` di DB. Jika tidak valid/kedaluwarsa: `404 QR_TIDAK_VALID`. |

---

## 3. Aturan Keamanan Wajib

1. **Hash PIN:** Gunakan `bcryptjs` (cost 10). PIN tidak pernah dicatat di log atau disimpan di `localStorage`/`sessionStorage`.
2. **Sesi Cookie:** Token JWT/bertanda tangan (`jose` / `jsonwebtoken`) disimpan pada cookie `HttpOnly; Secure; SameSite=Strict` (Pelanggan: 24 jam, Owner: 8 jam).
3. **Brute-Force Lockout:** 5 kali PIN salah berturut-turut mengunci akun selama 5 menit (`pin_terkunci_sampai`). Pesan error untuk kode salah dan PIN salah harus seragam.
4. **Enkripsi QR (`QR_KEY`):** Menggunakan `AES-256-GCM` (modul bawaan Node `crypto`) dengan IV acak per payload. Isi plaintext: `{kode}|{qr_versi}`. Kunci disimpan di environment variable `QR_KEY` dan tidak boleh diganti setelah kartu dicetak.
5. **Variabel Lingkungan (`.env` / Vercel):**
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `JWT_SECRET_CUSTOMER`
   - `JWT_SECRET_OWNER`
   - `QR_KEY` (32-byte hex/base64)
