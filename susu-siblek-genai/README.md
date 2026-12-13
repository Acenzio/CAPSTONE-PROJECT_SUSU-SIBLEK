# Susu Siblek Gen AI & ML Service

Layanan kecerdasan buatan (Machine Learning & Generative AI) berbasis **FastAPI** untuk mendukung aplikasi kasir & admin UMKM **Susu Siblek** (`CAPSTONE-PROJECT_SUSU-SIBLEK`).

---

## 1. Permasalahan yang Diselesaikan
UMKM **Susu Siblek** mencatat penjualan harian (`susuCashQty`, `susuQrisQty`, `rotiCashQty`, `rotiQrisQty`), stok susu (`stokAwalSusu`, `sisaSusu`), karyawan bertugas, serta catatan operasional harian. Tanpa analisis otomatis, pemilik UMKM menghadapi dua masalah utama:
1. **Ketidaktepatan Stok Susu Harian:** Sulit memperkirakan berapa liter `stokAwalSusu` yang harus disiapkan setiap hari agar tidak terjadi *overstock* (`sisaSusu` terbuang/basi) maupun *stockout* saat akhir pekan/ramai.
2. **Monitoring Stok Botol Kemasan:** Pemilik UMKM membutuhkan peringatan dini bertingkat sebelum stok botol habis (peringatan tahap 1 di sisa **100 botol** dan tahap 2 di sisa **50 botol**) agar tidak kehabisan kemasan saat jam ramai.
3. **Evaluasi Bisnis & Ulasan Manual:** Pemilik UMKM membutuhkan ringkasan performa harian dan evaluasi sentimen ulasan pelanggan secara cepat tanpa harus membaca seluruh tabel laporan satu per satu.

**Solusi Tim Gen AI:**
- **Model Prediksi Kebutuhan Stok Susu (Regresi):** Memprediksi kebutuhan liter susu harian berdasarkan pola hari, akhir pekan, histori penjualan 7 hari, jumlah karyawan, dan catatan cuaca/event.
- **Fitur Generatif AI (Gemini API):** Menganalisis JSON laporan harian Susu Siblek untuk menghasilkan ringkasan performa, evaluasi efisiensi stok, 3 rekomendasi aksi bisnis, serta **pesan notifikasi restock stok botol bertingkat (level 100 & 50)** secara otomatis.
- **Model Tambahan — Klasifikasi Sentimen Ulasan (Side Quest):** Mengklasifikasikan ulasan pelanggan ke dalam kelas `positif` atau `negatif` dengan penanganan ketidakseimbangan kelas (*class imbalance*).

---

## 2. Sumber Data, API, dan Library yang Digunakan
- **Dataset Primer / Struktur Data:** Skema laporan harian aplikasi **Susu Siblek Admin 1.5.1** (`src/lib/data.js`), disimulasikan pada `data/susu_siblek_sample.csv` (120 hari) dan `data/ulasan_pelanggan_sample.csv` (120 ulasan) sebelum diganti dengan dataset final dari tim **Data Science**.
- **API Proprietary (Generatif AI):** [Google Gemini API](https://ai.google.dev/) melalui SDK resmi `google-genai` (model default: `gemini-2.5-flash`).
- **Library Python:**
  - `fastapi`, `uvicorn`, `pydantic` — REST API & validasi skema JSON.
  - `pandas`, `numpy` — *data wrangling* dan *feature engineering*.
  - `scikit-learn` — pelatihan model regresi/klasifikasi, *TF-IDF*, dan *GridSearchCV*.
  - `imbalanced-learn` — penanganan *class imbalance* menggunakan `SMOTE`.
  - `joblib`, `python-dotenv`, `pytest`, `httpx` — serialisasi model, konfigurasi `.env`, dan pengujian API.

---

## 3. Tahapan Preprocessing Data (`src/preprocessing.py`)
1. **Pembersihan & Konversi Tipe:** Mengonversi `tanggal` ke format `datetime`, mengurutkan data secara kronologis, serta mengisi nilai kosong pada kolom numerik (`stokAwalSusu`, `sisaSusu`, `employeeCount`) dan teks (`catatan`).
2. **Pembuatan Target:** Menghitung `kebutuhan_susu_liter = max(0, stokAwalSusu - sisaSusu)` (dengan *fallback* konversi `total_susu_qty * 0.25` liter per gelas).
3. **Feature Engineering Bebas Data Leakage:** Mengekstrak `day_of_week`, `is_weekend`, `month`, `prev_susu_qty` (`shift(1)`), `rolling_7d_susu_qty` (`shift(1).rolling(7)`), serta flag teks `is_rain_note` dan `is_event_note`.
4. **Text Preprocessing (Ulasan):** Lowercasing, penghapusan tanda baca/karakter non-alfanumerik, dan normalisasi spasi sebelum masuk ke `TfidfVectorizer(ngram_range=(1, 2))`.

---

## 4. Perbandingan Model & Alasan Pemilihan (`train_models.py`)
Jalankan perintah berikut untuk melatih semua model pada dataset yang tersedia dan menghasilkan skor aktual di `models/model_comparison_results.json`:

```bash
python train_models.py
```

### A. Prediksi Kebutuhan Stok Susu (Regresi)
Semua model dievaluasi pada **20% data uji kronologis** menggunakan metrik yang sama (**MAE**, **RMSE**, **R²**):

| Model / Konfigurasi | MAE (liter) | RMSE (liter) | R² | Catatan |
| :--- | :---: | :---: | :---: | :--- |
| `RidgeRegression` (StandardScaler) | *(isi dari output `train_models.py`)* | *(isi)* | *(isi)* | Baseline linear |
| `RandomForest_Default` | *(isi)* | *(isi)* | *(isi)* | Ensemble tree default |
| `GradientBoosting` | *(isi)* | *(isi)* | *(isi)* | Boosting tree |
| `DeepLearning_MLPRegressor` | *(isi)* | *(isi)* | *(isi)* | Multi-Layer Perceptron `(64, 32, 16)` |
| `RandomForest_Tuned` (GridSearchCV) | *(isi)* | *(isi)* | *(isi)* | Hasil tuning hyperparameter |

**Alasan Pemilihan Model Terbaik:** Model dengan **MAE (liter) terkecil** pada *test set* dipilih otomatis dan disimpan sebagai `models/stock_model.joblib`, karena kesalahan dalam satuan liter langsung menentukan efisiensi biaya bahan baku UMKM.

### B. Klasifikasi Sentimen Ulasan Pelanggan (Side Quest)
1. **Penanganan Class Imbalance:** Dataset `ulasan_pelanggan_sample.csv` sengaja memiliki distribusi tidak seimbang (90 `positif` vs 30 `negatif`). Ketidakseimbangan ditangani pada *training set* menggunakan **SMOTE** (`imblearn.pipeline.Pipeline`) agar model tidak bias ke kelas mayoritas.
2. **Perbandingan Model Klasifikasi (Metrik: Macro F1-Score & Accuracy pada 20% Test Set):**

| Model + Penanganan Imbalance | Accuracy | F1-Score (Macro) | F1-Score (Weighted) |
| :--- | :---: | :---: | :---: |
| `LogisticRegression_SMOTE` | *(isi dari `model_comparison_results.json`)* | *(isi)* | *(isi)* |
| `MultinomialNB_SMOTE` | *(isi)* | *(isi)* | *(isi)* |
| `DeepLearning_MLPClassifier_SMOTE` | *(isi)* | *(isi)* | *(isi)* |

---

## 5. Cara Menjalankan & Endpoint REST API (`app/main.py`)

### Menjalankan Secara Lokal
```bash
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env       # Isi GEMINI_API_KEY
python train_models.py
uvicorn app.main:app --reload --port 8000
```

### Daftar Endpoint untuk Tim Full-Stack
- `GET /health` — Mengecek status layanan dan kesiapan model ML.
- `POST /api/v1/ai/predict-stock` — Memprediksi kebutuhan & rekomendasi `stokAwalSusu` (liter).
- `POST /api/v1/ai/sentiment` — Mengklasifikasikan sentimen ulasan pelanggan (`positif` / `negatif`).
- `POST /api/v1/ai/bottle-alert` — Memantau stok botol saat ini, memprediksi estimasi hari habis dengan ML, dan menghasilkan notifikasi bertingkat (ambang 100 & 50 botol) via Gemini API.
- `POST /api/v1/ai/insights` — Menghasilkan ringkasan bisnis & rekomendasi aksi harian dari Gemini API.

Dokumentasi interaktif Swagger tersedia otomatis di `http://localhost:8000/docs`.

---

## 6. Deployment Online (Render)
File `render.yaml` sudah disediakan. Hubungkan repositori ini ke [Render](https://render.com/) sebagai **Web Service**, lalu tambahkan *environment variable* `GEMINI_API_KEY` di dashboard Render.


## 7. Artefak Tambahan (RPL, Integrasi, & PKL)
- `docs/DOKUMEN_RPL.md` — SRS, Use Case Diagram, Flowchart, Sequence Diagram, dan Test Plan.
- `docs/LAPORAN_STUDI_KASUS_PKL.md` — Ringkasan studi kasus mitra UMKM Susu Siblek.
- `integration/susu_siblek_ai_client.js` — Klien JavaScript siap pakai untuk integrasi frontend/backend Susu Siblek.
