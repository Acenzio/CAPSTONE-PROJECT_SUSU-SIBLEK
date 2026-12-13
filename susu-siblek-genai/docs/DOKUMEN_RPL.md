# Dokumentasi Rekayasa Perangkat Lunak (RPL) — Susu Siblek Gen AI Service

Dokumen ini disusun sebagai artefak rekayasa perangkat lunak untuk mata kuliah **Rekayasa Perangkat Lunak (`SI231116`)** pada layanan **Susu Siblek Gen AI & ML Service**.

---

## 1. Spesifikasi Kebutuhan Perangkat Lunak (SRS Ringkas)

### A. Kebutuhan Fungsional
- **FR-01 (Health Check):** Sistem menyediakan endpoint `GET /health` untuk memverifikasi status server dan ketersediaan model ML yang telah dimuat.
- **FR-02 (Prediksi Kebutuhan Stok):** Sistem menerima parameter tanggal, jumlah karyawan, histori penjualan 7 hari, dan catatan operasional melalui `POST /api/v1/ai/predict-stock`, lalu mengembalikan prediksi kebutuhan susu (liter) dan rekomendasi stok awal.
- **FR-03 (Analisis Sentimen Ulasan):** Sistem menerima teks ulasan pelanggan melalui `POST /api/v1/ai/sentiment` dan mengembalikan label klasifikasi (`positif` atau `negatif`) beserta skor kepercayaan (*confidence*).
- **FR-04 (Insight Bisnis Generatif AI):** Sistem menerima payload laporan harian Susu Siblek melalui `POST /api/v1/ai/insights`, memanggil Gemini API, dan mengembalikan ringkasan performa, evaluasi stok, serta 3 rekomendasi aksi.
- **FR-05 (Notifikasi Bertingkat Stok Botol):** Sistem menerima `stok_botol_saat_ini` dan `last_alert_level` melalui `POST /api/v1/ai/bottle-alert`, menentukan level status (`AMAN`, `WASPADA_100`, `KRITIS_50`), memastikan notifikasi bersifat idempoten (`should_notify`), memprediksi estimasi hari habis dengan model ML, serta menyusun pesan peringatan restock via Gemini API.

### B. Kebutuhan Non-Fungsional
- **NFR-01 (Modularitas):** Pemisahan tegas antara layer API (`app/main.py`), preprocessing (`src/preprocessing.py`), layanan LLM (`src/genai_service.py`), dan pelatihan model (`train_models.py`).
- **NFR-02 (Ketahanan / Fault Tolerance):** Sistem tetap dapat memberikan respons terstruktur (*fallback*) apabila model `.joblib` belum dilatih atau koneksi Gemini API gagal.
- **NFR-03 (Interoperabilitas):** Mendukung komunikasi lintas origin (CORS) dan kontrak JSON tervalidasi `Pydantic` dengan dokumentasi OpenAPI (`/docs`).

---

## 2. Use Case Diagram

```mermaid
flowchart LR
    Owner["Pemilik UMKM / Admin Susu Siblek"]
    App["Aplikasi Susu Siblek (Full-Stack)"]
    Gemini["Google Gemini API"]

    subgraph System["Susu Siblek Gen AI Service (FastAPI)"]
        UC1(("Cek Status Layanan"))
        UC2(("Prediksi Stok Susu Harian"))
        UC3(("Analisis Sentimen Ulasan"))
        UC4(("Generate Insight Bisnis Harian"))
        UC5(("Pantau & Notifikasi Stok Botol (100 & 50)"))
    end

    Owner --> App
    App --> UC1
    App --> UC2
    App --> UC3
    App --> UC4
    App --> UC5
    UC4 --> Gemini
    UC5 --> Gemini
```

---

## 3. Flowchart Alur Kerja Sistem

```mermaid
flowchart TD
    A["Mulai: Request Masuk ke FastAPI"] --> B{"Validasi Pydantic"}
    B -- "Tidak Valid" --> C["Return 422 Validation Error"]
    B -- "Valid" --> D{"Pilih Endpoint"}
    D -- "/predict-stock" --> E["Ekstraksi Fitur Kalender & Catatan"]
    E --> F["Prediksi dengan Model ML / Deep Learning"]
    F --> G["Return Rekomendasi Stok (Liter)"]
    D -- "/sentiment" --> H["Text Cleaning & TF-IDF"]
    H --> I["Klasifikasi Sentimen + Confidence"]
    D -- "/bottle-alert" --> M["Evaluasi Threshold 100 & 50 + Prediksi Hari Habis"]
    M --> J
    D -- "/insights" --> J["Kirim Prompt Terstruktur ke Gemini API"]
    J -- "Sukses" --> K["Return JSON Ringkasan & Rekomendasi"]
    J -- "Error / No Key" --> L["Aktifkan Rule-Based Fallback"]
    L --> K
```

---

## 4. Sequence Diagram (Generate Insight & Prediksi Stok)

```mermaid
sequenceDiagram
    actor Admin as Admin Susu Siblek
    participant Client as Frontend / Backend Susu Siblek
    participant API as FastAPI (app/main.py)
    participant ML as Model ML/DL (.joblib)
    participant LLM as Gemini API (genai_service.py)

    Admin->>Client: Input laporan harian & klik Analisis AI
    Client->>API: POST /api/v1/ai/predict-stock
    API->>ML: Predict kebutuhan liter susu
    ML-->>API: Hasil prediksi + buffer 10%
    API-->>Client: 200 OK (rekomendasi_stok_awal_liter)

    Client->>API: POST /api/v1/ai/insights
    API->>LLM: generate_content(payload laporan)
    LLM-->>API: JSON (ringkasan, evaluasi_stok, rekomendasi)
    API-->>Client: 200 OK (insight bisnis)
    Client-->>Admin: Tampilkan rekomendasi stok & insight
```

---

## 5. Rencana Pengujian (*Test Plan*)

Pengujian otomatis diimplementasikan pada `tests/test_api.py` menggunakan `FastAPI TestClient`:

| ID Uji | Endpoint | Skenario Uji | Hasil yang Diharapkan |
| :--- | :--- | :--- | :--- |
| `TC-01` | `GET /health` | Memeriksa kesiapan server dan status model | Status `200 OK`, `"status": "ok"` |
| `TC-02` | `POST /api/v1/ai/predict-stock` | Mengirim data tanggal weekend + histori penjualan | Status `200 OK`, `rekomendasi_stok_awal_liter > 0` |
| `TC-03` | `POST /api/v1/ai/sentiment` | Mengirim teks ulasan positif | Status `200 OK`, `sentimen` bernilai `positif` atau `negatif` |
| `TC-04` | `POST /api/v1/ai/insights` | Mengirim payload laporan harian lengkap | Status `200 OK`, mengandung `ringkasan` & `rekomendasi` |
| `TC-05` | `POST /api/v1/ai/bottle-alert` | Mengirim `stok_botol_saat_ini = 180` | Status `200 OK`, `alert_level = AMAN`, `should_notify = false` |
| `TC-06` | `POST /api/v1/ai/bottle-alert` | Mengirim stok `95` lalu `85` dengan `last_alert_level` | Pertama `WASPADA_100` (`should_notify = true`), kedua `should_notify = false` |
| `TC-07` | `POST /api/v1/ai/bottle-alert` | Mengirim stok `45` dengan `last_alert_level = WASPADA_100` | `KRITIS_50`, `should_notify = true`, `next_last_alert_level = KRITIS_50` |
