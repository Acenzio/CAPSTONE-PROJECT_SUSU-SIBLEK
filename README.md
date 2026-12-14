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

## Autentikasi Supabase

Login aplikasi menggunakan **Supabase Auth**. Aplikasi tidak lagi memakai `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, atau endpoint OAuth Google buatan sendiri. Tombol Google pada halaman login memulai autentikasi melalui Supabase.

> Catatan: bila metode masuk yang dipilih adalah Google, Google Client ID dan Client Secret tetap diperlukan oleh Google OAuth, tetapi disimpan di **Supabase Dashboard → Authentication → Providers → Google**, bukan di `.env` aplikasi atau Environment Variables Vercel. Nilai tersebut tidak perlu dimasukkan ke kode front-end.

### 1. Siapkan variabel lingkungan

Salin `.env.example` menjadi `.env`, lalu isi:

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_your_publishable_key
```

Gunakan anon key atau publishable key dari Supabase. Jangan pernah menggunakan `service_role` key di aplikasi front-end.

### 2. Aktifkan Google Provider di Supabase

1. Buka Supabase Dashboard → **Authentication → Providers → Google**.
2. Aktifkan Google provider.
3. Masukkan Google Client ID dan Client Secret di halaman provider tersebut.
4. Salin callback URL yang ditampilkan Supabase.
5. Di Google Cloud Console, buat OAuth Client bertipe **Web application**. Tambahkan domain website Vercel dan `http://127.0.0.1:5173` ke **Authorized JavaScript origins**.
6. Masukkan callback URL Supabase ke **Authorized redirect URIs** pada OAuth Client.
7. Simpan konfigurasi provider.

Jika provider belum diaktifkan, Supabase akan menolak proses login dengan pesan `Unsupported provider: provider is not enabled`.

### 3. Atur URL callback Supabase

Buka Supabase Dashboard → **Authentication → URL Configuration**.

- **Site URL**: isi alamat utama website Vercel, misalnya `https://nama-project.vercel.app`.
- **Redirect URLs**: tambahkan alamat website Vercel yang sebenarnya, `http://127.0.0.1:5173/**` untuk pengembangan lokal, dan `http://127.0.0.1:*/auth/callback` untuk callback aplikasi Windows.
- Jika menggunakan Vercel Preview Deployment, tambahkan pola preview URL Vercel sesuai nama akun/team Vercel.

Gunakan URL produksi yang tepat, bukan contoh URL di atas.

### 4. Konfigurasi Vercel

Pada Vercel → Project → **Settings → Environment Variables**, tambahkan:

- `VITE_SUPABASE_URL` = Project URL dari Supabase.
- `VITE_SUPABASE_ANON_KEY` = anon key atau publishable key dari Supabase.

Tambahkan untuk environment Production dan Preview sesuai kebutuhan, kemudian lakukan redeploy. Jangan tambahkan Google Client Secret atau `service_role` key ke Vercel front-end. Setelah menambahkan variabel baru atau mengubah nilainya, lakukan redeploy agar Vite membacanya saat build.

### 5. Jalankan aplikasi

1. Ekstrak ZIP dan buka folder project di terminal.
2. Jalankan `npm install` agar paket Supabase ditambahkan dan `package-lock.json` diperbarui.
3. Jalankan `npm run dev`.
4. Untuk membuat build web jalankan `npm run build`.

Aplikasi desktop menggunakan browser sistem untuk Google OAuth. Setelah login selesai, callback lokal mengembalikan kode autentikasi ke aplikasi dan Supabase membuat sesi di aplikasi.

## Data aplikasi

Data lokal desktop disimpan oleh Electron pada berkas `susu-siblek-data.json` di folder data aplikasi pengguna.

Catatan integrasi: format laporan menyertakan `productSales`, `employeeIds`, dan `employeeNames`. Agar rincian produk tambahan ikut tersinkron dan tampil di aplikasi Android, backend/API Android perlu mendukung properti tersebut. Data lokal di aplikasi Windows tetap tersimpan.
