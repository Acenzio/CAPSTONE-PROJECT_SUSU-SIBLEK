import json
import os
from typing import Any, Dict, List

from dotenv import load_dotenv

load_dotenv()


def _fallback_insight(payload: Dict[str, Any]) -> Dict[str, Any]:
    """Fallback terstruktur jika GEMINI_API_KEY belum diisi saat pengujian lokal."""
    stok_awal = float(payload.get("stokAwalSusu", 0))
    sisa_susu = float(payload.get("sisaSusu", 0))
    total_revenue = float(payload.get("totalRevenue", 0))
    catatan = payload.get("catatan", "").strip()

    rasio_sisa = (sisa_susu / stok_awal * 100) if stok_awal > 0 else 0.0
    status_stok = (
        "Sisa susu tergolong tinggi (>20% dari stok awal), perlu penyesuaian stok besok."
        if rasio_sisa > 20
        else "Pengelolaan stok susu sudah cukup efisien."
    )

    rekomendasi = [
        "Sesuaikan stok awal susu besok berdasarkan tren 7 hari terakhir dan prediksi cuaca.",
        "Dorong pembayaran QRIS dengan promo bundling Susu Siblek + Roti di jam sepi.",
    ]
    if rasio_sisa > 20:
        rekomendasi.append(
            "Buat promo diskon sore (happy hour) untuk menghabiskan sisa susu sebelum tutup."
        )
    if catatan:
        rekomendasi.append(f"Tindak lanjuti catatan operasional: '{catatan}'.")

    return {
        "source": "rule_based_fallback",
        "ringkasan": (
            f"Total pendapatan tercatat Rp{total_revenue:,.0f} dengan sisa susu "
            f"{sisa_susu:.1f} liter dari stok awal {stok_awal:.1f} liter ({rasio_sisa:.1f}%)."
        ),
        "evaluasi_stok": status_stok,
        "rekomendasi": rekomendasi,
    }


def generate_business_insights(payload: Dict[str, Any]) -> Dict[str, Any]:
    """
    Main Quest #5: Fitur Generatif AI menggunakan Gemini API (google-genai)
    untuk menghasilkan analisis performa penjualan harian & saran UMKM Susu Siblek.
    """
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    model_name = os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip()

    if not api_key or api_key == "your_gemini_api_key_here":
        return _fallback_insight(payload)

    try:
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=api_key)
        prompt = f"""
Kamu adalah asisten bisnis AI untuk UMKM minuman "Susu Siblek".
Analisis data laporan penjualan harian berikut dan berikan respons JSON valid dengan kunci:
- "ringkasan": string (2 kalimat ringkasan performa penjualan & metode bayar Cash/QRIS)
- "evaluasi_stok": string (evaluasi efisiensi stokAwalSusu vs sisaSusu)
- "rekomendasi": array of 3 strings (aksi praktis untuk besok agar omzet naik & sisa susu minimal)

Data laporan:
{json.dumps(payload, ensure_ascii=False, indent=2)}
"""
        response = client.models.generate_content(
            model=model_name,
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                temperature=0.4,
            ),
        )
        parsed = json.loads(response.text)
        return {
            "source": f"gemini:{model_name}",
            "ringkasan": parsed.get("ringkasan", ""),
            "evaluasi_stok": parsed.get("evaluasi_stok", ""),
            "rekomendasi": parsed.get("rekomendasi", []),
        }
    except Exception as exc:
        fallback = _fallback_insight(payload)
        fallback["warning"] = f"Gemini API fallback aktif: {exc}"
        return fallback


def _fallback_bottle_alert(payload: Dict[str, Any]) -> Dict[str, Any]:
    """Fallback terstruktur untuk notifikasi stok botol jika GEMINI_API_KEY belum diisi."""
    stok = int(payload.get("stok_botol_saat_ini", 0))
    level = payload.get("alert_level", "AMAN")
    est_harian = float(payload.get("estimasi_pemakaian_botol_harian", 30.0))
    est_hari_habis = float(payload.get("estimasi_hari_habis", 0.0))
    rekomendasi_restock = max(100, int(round(est_harian * 7 / 10.0) * 10))

    if level == "KRITIS_50":
        judul = f"KRITIS: Stok Botol Sisa {stok} pcs!"
        pesan = (
            f"Stok botol Susu Siblek sudah berada di level kritis ({stok} pcs) dan "
            f"diperkirakan habis dalam {est_hari_habis:.1f} hari. Segera lakukan restock hari ini."
        )
        saran = [
            f"Segera pesan minimal {rekomendasi_restock} botol untuk kebutuhan 7 hari ke depan.",
            "Prioritaskan pengecekan fisik botol sebelum jam operasional besok dimulai.",
        ]
    elif level == "WASPADA_100":
        judul = f"Waspada: Stok Botol Tersisa {stok} pcs"
        pesan = (
            f"Stok botol Susu Siblek telah menyentuh ambang batas waspada ({stok} pcs), "
            f"estimasi habis dalam {est_hari_habis:.1f} hari. Jadwalkan pembelian sebelum menyentuh 50 botol."
        )
        saran = [
            f"Siapkan rencana restock sekitar {rekomendasi_restock} botol dari supplier.",
            "Pantau lonjakan penjualan akhir pekan yang dapat mempercepat pemakaian botol.",
        ]
    else:
        judul = f"Stok Botol Aman ({stok} pcs)"
        pesan = (
            f"Stok botol saat ini ({stok} pcs) masih aman untuk sekitar "
            f"{est_hari_habis:.1f} hari ke depan."
        )
        saran = [
            "Lanjutkan pencatatan pemakaian botol harian secara rutin.",
            "Lakukan restock saat stok mendekati ambang 100 botol.",
        ]

    return {
        "source": "rule_based_fallback",
        "judul_notifikasi": judul,
        "pesan_notifikasi": pesan,
        "rekomendasi_restock_botol": rekomendasi_restock,
        "saran_aksi": saran,
    }


def generate_bottle_alert_message(payload: Dict[str, Any]) -> Dict[str, Any]:
    """
    Menghasilkan pesan notifikasi stok botol bertingkat (level 100 & 50)
    menggunakan Gemini API saat ambang batas tercapai.
    """
    level = payload.get("alert_level", "AMAN")
    if level == "AMAN":
        return _fallback_bottle_alert(payload)

    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    model_name = os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip()

    if not api_key or api_key == "your_gemini_api_key_here":
        return _fallback_bottle_alert(payload)

    try:
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=api_key)
        prompt = f"""
Kamu adalah asisten AI operasional untuk UMKM minuman "Susu Siblek".
Stok botol kemasan saat ini memicu peringatan level "{level}".
Buat respons JSON valid dengan kunci:
- "judul_notifikasi": string singkat maksimal 60 karakter
- "pesan_notifikasi": string (1-2 kalimat peringatan jelas untuk pemilik UMKM)
- "rekomendasi_restock_botol": integer (jumlah botol disarankan untuk dipesan)
- "saran_aksi": array of 2 strings (langkah praktis segera)

Data kondisi stok:
{json.dumps(payload, ensure_ascii=False, indent=2)}
"""
        response = client.models.generate_content(
            model=model_name,
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                temperature=0.3,
            ),
        )
        parsed = json.loads(response.text)
        return {
            "source": f"gemini:{model_name}",
            "judul_notifikasi": parsed.get("judul_notifikasi", ""),
            "pesan_notifikasi": parsed.get("pesan_notifikasi", ""),
            "rekomendasi_restock_botol": int(parsed.get("rekomendasi_restock_botol", 200)),
            "saran_aksi": parsed.get("saran_aksi", []),
        }
    except Exception as exc:
        fallback = _fallback_bottle_alert(payload)
        fallback["warning"] = f"Gemini API fallback aktif: {exc}"
        return fallback
