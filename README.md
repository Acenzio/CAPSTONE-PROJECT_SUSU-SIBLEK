# Susu Siblek Admin 1.5.1

## Perubahan pada versi 1.5.1
- Karyawan tidak otomatis dipilih saat membuka formulir laporan baru; pilih karyawan yang benar-benar bertugas secara manual.
- Input jumlah produk menggunakan angka bulat dengan langkah 1, bukan 0,1.
- Bagian input penjualan susu RSU dihapus dari formulir laporan. Data RSU lama tetap dipertahankan pada laporan historis agar total sebelumnya tidak berubah.
- Penambahan produk dipindahkan ke Pengaturan → Produk dan harga.
- Produk dapat ditambah, diubah, diarsipkan, dan dihapus dari Pengaturan.
- Penghapusan produk dari daftar tidak menghapus rincian produk yang sudah tersimpan pada laporan lama.
- Daftar produk kosong tetap disimpan sebagai pilihan yang disengaja, tidak otomatis dikembalikan ke produk bawaan saat aplikasi dibuka kembali.

## Fitur yang tetap tersedia
- Laporan lebih dari satu untuk tanggal yang sama.
- Pemilihan tanggal melalui kalender.
- Pencatatan penjualan Cash dan QRIS untuk setiap produk.
- Harga produk disimpan sebagai snapshot pada setiap laporan.
- Pengelolaan karyawan dari Pengaturan: tambah, ubah nama, dan hapus dengan konfirmasi. Nama pada laporan lama tetap tersimpan sebagai riwayat.
- Grafik penjualan dan rincian pendapatan per produk.
- Ekspor CSV dan sinkronisasi laporan.

## Menjalankan aplikasi
1. Ekstrak ZIP.
2. Buka folder project di terminal.
3. Jalankan `npm install`.
4. Jalankan `npm run dev`.
5. Untuk membuat build web gunakan `npm run build`.

Data lokal desktop disimpan oleh Electron pada berkas `susu-siblek-data.json` di folder data aplikasi pengguna.

Catatan integrasi: format laporan menyertakan `productSales`, `employeeIds`, dan `employeeNames`. Agar rincian produk tambahan ikut tersinkron dan tampil di aplikasi Android, backend/API Android perlu mendukung properti tersebut. Data lokal di aplikasi Windows tetap tersimpan.

## Login dengan Google
Aplikasi desktop meminta login Google sebelum dashboard terbuka. Dengan `ALLOWED_EMAILS=*` semua akun Google boleh masuk; isi daftar email (dipisah koma) untuk membatasi akses.

1. Buka Google Cloud Console → buat project → **APIs & Services → OAuth consent screen** (isi nama aplikasi; tambahkan email kamu di *Test users* selama status Testing).
2. **Credentials → Create credentials → OAuth client ID**, tipe **Desktop app**.
3. Salin `.env.example` menjadi `.env`, lalu isi `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, dan `ALLOWED_EMAILS`.
4. Jalankan `npm run dev`. Tombol "Masuk dengan Google" akan membuka browser; setelah memilih akun, aplikasi otomatis terbuka.

Sesi login disimpan di perangkat dan tetap aktif saat aplikasi ditutup atau Windows dimulai ulang. Jika tersedia, sesi disimpan terenkripsi menggunakan Electron `safeStorage`; pengguna hanya perlu login kembali setelah menekan tombol **Keluar** atau jika email dihapus dari `ALLOWED_EMAILS`. Tombol **Keluar** ada di menu profil (kiri bawah).
Untuk build terpasang (installer), taruh `.env` di folder `resources` aplikasi atau di folder data pengguna aplikasi.
