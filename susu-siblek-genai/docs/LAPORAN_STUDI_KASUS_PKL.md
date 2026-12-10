# Laporan Studi Kasus Praktek Kerja Lapang (PKL) — UMKM Susu Siblek

Dokumen ini disiapkan sebagai bahan laporan mata kuliah **Praktek Kerja Lapang (`SI231140`)** untuk konversi program Studi Independen **Asah 2026**.

---

## 1. Profil Mitra & Konteks Lapangan
- **Nama Usaha:** UMKM Susu Siblek
- **Bidang Usaha:** Kuliner / Minuman segar (produk utama: Susu Siblek dan Roti)
- **Sistem Eksisting:** Aplikasi admin kasir desktop/web (**Susu Siblek Admin 1.5.1**) yang mencatat penjualan harian (`Cash` dan `QRIS`), `stokAwalSusu`, `sisaSusu`, data karyawan, serta catatan operasional.

## 2. Permasalahan yang Ditemukan di Lapangan
1. Penentuan `stokAwalSusu` harian masih dilakukan secara perkiraan manual, sehingga berisiko menyisakan susu berlebih (`sisaSusu`) saat hari sepi atau hujan.
2. Aplikasi kasir eksisting sebelumnya hanya memiliki input laporan penjualan harian dan belum memiliki pemantauan stok botol kemasan beserta peringatan dini bertingkat (sisa 100 dan 50 botol).
3. Pemilik UMKM belum memiliki alat bantu otomatis untuk merangkum tren penjualan harian dan mengevaluasi sentimen ulasan pelanggan secara cepat.

## 3. Solusi yang Diimplementasikan (Peran Gen AI Engineer)
1. **Model Prediksi Kebutuhan Stok Susu:** Membangun pipeline preprocessing dan membandingkan algoritma *Machine Learning* (`RidgeRegression`, `RandomForest`, `GradientBoosting`) serta *Deep Learning* (`MLPRegressor`) untuk merekomendasikan `stokAwalSusu` harian.
2. **Model Klasifikasi Sentimen Ulasan:** Melatih model klasifikasi ulasan `positif`/`negatif` dengan penanganan ketidakseimbangan kelas (`SMOTE`) menggunakan `LogisticRegression`, `MultinomialNB`, dan `MLPClassifier`.
3. **Asisten Bisnis Generatif AI:** Mengintegrasikan **Google Gemini API** untuk membaca laporan penjualan harian Susu Siblek dan menghasilkan ringkasan performa serta 3 rekomendasi aksi bagi pemilik usaha.
4. **Pemantauan & Notifikasi Bertingkat Stok Botol (100 & 50):** Menambahkan endpoint `POST /api/v1/ai/bottle-alert` yang menggabungkan prediksi laju pemakaian botol harian (ML) dengan pesan peringatan restock otomatis dari Gemini API secara idempoten (muncul sekali di level 100, lalu sekali lagi di level 50).
5. **Layanan REST API Terintegrasi:** Menyediakan layanan **FastAPI** (`GET /health`, `POST /api/v1/ai/predict-stock`, `POST /api/v1/ai/bottle-alert`, `POST /api/v1/ai/sentiment`, `POST /api/v1/ai/insights`) beserta klien integrasi JavaScript (`integration/susu_siblek_ai_client.js`) untuk tim Full-Stack.

## 4. Bukti Implementasi & Evaluasi
- **Kode Sumber Layanan AI:** `app/main.py`, `src/preprocessing.py`, `src/genai_service.py`, `train_models.py`
- **Hasil Evaluasi Model Aktual:** Tersimpan otomatis di `models/model_comparison_results.json` setelah menjalankan `python train_models.py`.
- **Hasil Pengujian API:** Seluruh 4 endpoint terverifikasi melalui `tests/test_api.py` dan dapat diuji interaktif di `/docs`.
