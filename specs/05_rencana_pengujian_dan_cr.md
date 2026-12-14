# 05. Rencana Pengujian, Keterbatasan, dan Change Request

## 1. Daftar Kasus Uji (`T-01` s/d `T-31`)

- **`T-01` s/d `T-06`:** 6 kasus uji perhitungan transaksi (Cash/QRIS, batas 50%, pembulatan Cash Rp1.000, dan tanpa poin) pada `01_arsitektur_dan_rute.md`.
- **`T-07`:** FIFO pemakaian 60 poin pada Rani (sisa 8, 70, 55 → menjadi 0, 18, 55 + transaksi baru 32 = 105 poin aktif).
- **`T-08`:** Member `nonaktif` (Fikri) ditolak bertransaksi (`MEMBER_NONAKTIF`).
- **`T-09` & `T-10`:** Poin melebihi batas (`POIN_MELEBIHI_BATAS`) & harga jasa tidak kelipatan 500 (`HARGA_TIDAK_VALID`).
- **`T-11`:** Konkurensi dua permintaan simpan bersamaan diproses berurutan (`FOR UPDATE`) tanpa poin ganda/negatif.
- **`T-12`:** Poin kedaluwarsa (`tanggal_hangus < hari_ini`) tidak dihitung & tidak dapat dipakai.
- **`T-13` s/d `T-15`:** Lockout 5 menit setelah 5× PIN salah, alur `C2` Buat PIN pertama kali, dan reset PIN oleh Owner (`A-15`).
- **`T-16`:** Isolasi otorisasi (pelanggan mengakses `/owner` atau data member lain ditolak `401`/`403`).
- **`T-17`:** Perubahan pengaturan berlaku hanya untuk transaksi baru; riwayat lama tetap.
- **`T-18` & `T-25`:** Pemindaian QR di `O3` (Chrome Android & Safari iOS) serta ekspor PNG cetak (`1082×708` & `708×1082`).
- **`T-19`:** Konsistensi angka KPI & grafik Dashboard terhadap query database langsung.
- **`T-20` s/d `T-24`:** Penerbitan kartu fisik (tukar poin FIFO, poin kurang ditolak, bayar tunai, member nonaktif ditolak, konkurensi).
- **`T-26` s/d `T-31`:** Enkripsi QR (scan oleh owner berhasil, tanpa sesi owner ditolak `401`/`403`, payload rusak ditolak `404`, kartu hilang menaikkan `qr_versi` sehingga QR lama ditolak, kamera bawaan HP hanya melihat teks acak, login pelanggan 6 karakter + PIN berhasil).

---

## 2. Keterbatasan Sistem (Untuk Bab VI Laporan)
1. Pembatalan atau koreksi transaksi yang salah input belum tersedia pada versi ini.
2. Aplikasi tidak memproses pembayaran (Cash/QRIS hanya dicatat sebagai metode) dan tidak mengirim pesan otomatis (pengingat disalin manual karena nomor telepon tidak disimpan).
3. Mode offline tidak tersedia karena saldo poin harus selalu sinkron dengan server.
4. Kartu fisik dicetak pihak ketiga; saldo/chip e-money bank tidak terhubung ke aplikasi. `QR_KEY` tidak boleh diubah setelah kartu dicetak.

---

## 3. Catatan Perubahan Ruang Lingkup (`CR-01` s/d `CR-06`)

Harus dicatat di **Log Perubahan** dan **Laporan Akhir** sebagai perbandingan terhadap Charter, Scope Statement, FRD, ERD, dan Analisis API versi awal:

| ID | Perubahan | Dokumen Terdampak |
| --- | --- | --- |
| `CR-01` | Login pelanggan (`ZC-` + 6 karakter kode + PIN 6 digit) menggantikan akses kartu publik tanpa login | Charter, Scope Statement, FRD `NFR-03`, Analisis API |
| `CR-02` | Poin dapat dipakai sebagai potongan (`1 poin = Rp50`, maks `50%`), metode `Cash`/`QRIS`, pembulatan Cash | FRD, ERD, Analisis API, RAB |
| `CR-03` | Penambahan Dashboard Admin Desktop (`D1`) dari data yang sudah ada | Scope Statement, FRD, Analisis API |
| `CR-04` | Perubahan tenggat pengumpulan UAS menjadi **Selasa, 15 Desember 2026 pukul 23.59 WIB** dan ditiadakannya presentasi akhir (22 Des 2026) | Jadwal, Network Diagram, CPM, Log Progres |
| `CR-05` | Penambahan fitur Kartu Fisik add-on (E-money Custom, Tag Lanyard, Paket) dan penukaran poinnya | Scope Statement, FRD, ERD, Analisis API, RAB |
| `CR-06` | QR berisi kode member terenkripsi (`AES-256-GCM` + `qr_versi`) dan hanya dipindai Owner yang login lewat `O3` | FRD, ERD, Analisis API |
