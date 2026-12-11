from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional

import numpy as np
import pandas as pd
from fastapi import FastAPI
from fastapi.responses import RedirectResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from src.genai_service import generate_bottle_alert_message, generate_business_insights
from src.preprocessing import SALES_FEATURE_COLUMNS, clean_text

BASE_DIR = Path(__file__).resolve().parent.parent
MODELS_DIR = BASE_DIR / "models"

app = FastAPI(
    title="Susu Siblek Gen AI & ML Service",
    description="REST API untuk prediksi kebutuhan stok susu, analisis sentimen ulasan, dan insight bisnis berbasis Gemini API.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _load_joblib_if_exists(filename: str):
    path = MODELS_DIR / filename
    if path.exists():
        import joblib
        return joblib.load(path)
    return None


stock_model = _load_joblib_if_exists("stock_model.joblib")
sentiment_model = _load_joblib_if_exists("sentiment_model.joblib")


class StockPredictionRequest(BaseModel):
    tanggal: str = Field(..., example="2026-12-08")
    employee_count: int = Field(2, ge=1, le=20)
    prev_susu_qty: float = Field(32.0, ge=0)
    rolling_7d_susu_qty: float = Field(34.0, ge=0)
    prev_roti_qty: float = Field(16.0, ge=0)
    catatan: str = Field("", example="Cuaca cerah akhir pekan")


class SentimentRequest(BaseModel):
    ulasan: str = Field(..., min_length=2, example="Susunya segar banget dan pelayanannya ramah")


class ProductSaleItem(BaseModel):
    productName: str
    cashQty: int = 0
    qrisQty: int = 0
    price: float = 0


class InsightRequest(BaseModel):
    tanggal: str = Field(..., example="2026-12-07")
    stokAwalSusu: float = Field(12.0, ge=0)
    sisaSusu: float = Field(2.5, ge=0)
    totalRevenue: float = Field(450000, ge=0)
    employeeNames: List[str] = Field(default_factory=list)
    productSales: List[ProductSaleItem] = Field(default_factory=list)
    catatan: str = ""


@app.get("/", include_in_schema=False)
def root():
    return RedirectResponse(url="/docs")


@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "service": "susu-siblek-genai",
        "stock_model_loaded": stock_model is not None,
        "sentiment_model_loaded": sentiment_model is not None,
    }


@app.post("/api/v1/ai/predict-stock")
def predict_stock(req: StockPredictionRequest):
    dt = datetime.fromisoformat(req.tanggal)
    day_of_week = dt.weekday()
    is_weekend = 1 if day_of_week >= 5 else 0
    note_clean = clean_text(req.catatan)
    is_rain = 1 if ("hujan" in note_clean or "deras" in note_clean) else 0
    is_event = 1 if ("event" in note_clean or "ramai" in note_clean or "kampus" in note_clean) else 0

    features = pd.DataFrame([{
        "day_of_week": day_of_week,
        "is_weekend": is_weekend,
        "month": dt.month,
        "employee_count": req.employee_count,
        "prev_susu_qty": req.prev_susu_qty,
        "rolling_7d_susu_qty": req.rolling_7d_susu_qty,
        "prev_roti_qty": req.prev_roti_qty,
        "is_rain_note": is_rain,
        "is_event_note": is_event,
    }])[SALES_FEATURE_COLUMNS]

    if stock_model is not None:
        pred_liter = float(stock_model.predict(features)[0])
        mode = "ml_model"
    else:
        # Baseline estimasi jika model belum di-training
        base_gelas = 0.6 * req.rolling_7d_susu_qty + 0.4 * req.prev_susu_qty
        if is_weekend:
            base_gelas *= 1.15
        if is_rain:
            base_gelas *= 0.85
        pred_liter = float(base_gelas * 0.25)
        mode = "baseline_heuristic"

    # Tambahkan buffer keamanan 10% agar tidak kehabisan saat jam ramai
    recommended_stok = round(max(1.0, pred_liter * 1.1), 1)
    return {
        "tanggal": req.tanggal,
        "prediksi_kebutuhan_liter": round(pred_liter, 2),
        "rekomendasi_stok_awal_liter": recommended_stok,
        "estimasi_gelas": int(round(pred_liter / 0.25)),
        "model_mode": mode,
    }


@app.post("/api/v1/ai/sentiment")
def predict_sentiment(req: SentimentRequest):
    cleaned = clean_text(req.ulasan)
    if sentiment_model is not None:
        pred = int(sentiment_model.predict([cleaned])[0])
        probs = sentiment_model.predict_proba([cleaned])[0]
        confidence = float(np.max(probs))
        label = "positif" if pred == 1 else "negatif"
        mode = "ml_model"
    else:
        neg_words = {"encer", "lama", "bocor", "keras", "habis", "kurang", "basi"}
        tokens = set(cleaned.split())
        is_neg = len(tokens & neg_words) > 0
        label = "negatif" if is_neg else "positif"
        confidence = 0.75
        mode = "lexicon_fallback"

    return {
        "ulasan": req.ulasan,
        "sentimen": label,
        "confidence": round(confidence, 4),
        "model_mode": mode,
    }


@app.post("/api/v1/ai/insights")
def generate_insights(req: InsightRequest):
    result = generate_business_insights((req.model_dump() if hasattr(req, "model_dump") else req.dict()))
    return {
        "tanggal": req.tanggal,
        **result,
    }


class BottleAlertRequest(BaseModel):
    tanggal: str = Field(..., example="2026-12-10")
    stok_botol_saat_ini: int = Field(..., ge=0, example=95)
    last_alert_level: Optional[str] = Field(
        None,
        description="Status level notifikasi terakhir yang sudah dikirim: null, WASPADA_100, atau KRITIS_50",
        example=None,
    )
    threshold_waspada: int = Field(100, ge=1)
    threshold_kritis: int = Field(50, ge=1)
    employee_count: int = Field(2, ge=1, le=20)
    prev_susu_qty: float = Field(32.0, ge=0)
    rolling_7d_susu_qty: float = Field(34.0, ge=0)
    prev_roti_qty: float = Field(16.0, ge=0)
    catatan: str = Field("", example="Menjelang akhir pekan")


@app.post("/api/v1/ai/bottle-alert")
def bottle_stock_alert(req: BottleAlertRequest):
    dt = datetime.fromisoformat(req.tanggal)
    day_of_week = dt.weekday()
    is_weekend = 1 if day_of_week >= 5 else 0
    note_clean = clean_text(req.catatan)
    is_rain = 1 if ("hujan" in note_clean or "deras" in note_clean) else 0
    is_event = 1 if ("event" in note_clean or "ramai" in note_clean or "kampus" in note_clean) else 0

    features = pd.DataFrame([{
        "day_of_week": day_of_week,
        "is_weekend": is_weekend,
        "month": dt.month,
        "employee_count": req.employee_count,
        "prev_susu_qty": req.prev_susu_qty,
        "rolling_7d_susu_qty": req.rolling_7d_susu_qty,
        "prev_roti_qty": req.prev_roti_qty,
        "is_rain_note": is_rain,
        "is_event_note": is_event,
    }])[SALES_FEATURE_COLUMNS]

    if stock_model is not None:
        pred_liter = float(stock_model.predict(features)[0])
        est_botol_harian = max(1.0, pred_liter / 0.25)
        mode = "ml_model"
    else:
        base_botol = 0.6 * req.rolling_7d_susu_qty + 0.4 * req.prev_susu_qty
        if is_weekend:
            base_botol *= 1.15
        if is_rain:
            base_botol *= 0.85
        est_botol_harian = max(1.0, float(base_botol))
        mode = "baseline_heuristic"

    stok = req.stok_botol_saat_ini
    if stok <= req.threshold_kritis:
        current_level = "KRITIS_50"
        should_notify = req.last_alert_level != "KRITIS_50"
        next_last_alert_level = "KRITIS_50"
    elif stok <= req.threshold_waspada:
        current_level = "WASPADA_100"
        should_notify = req.last_alert_level not in {"WASPADA_100", "KRITIS_50"}
        next_last_alert_level = "WASPADA_100"
    else:
        current_level = "AMAN"
        should_notify = False
        next_last_alert_level = None

    est_hari_habis = round(stok / est_botol_harian, 1)
    est_hari_ke_waspada = (
        0.0 if stok <= req.threshold_waspada
        else round((stok - req.threshold_waspada) / est_botol_harian, 1)
    )
    est_hari_ke_kritis = (
        0.0 if stok <= req.threshold_kritis
        else round((stok - req.threshold_kritis) / est_botol_harian, 1)
    )

    alert_payload = {
        "tanggal": req.tanggal,
        "stok_botol_saat_ini": stok,
        "alert_level": current_level,
        "threshold_waspada": req.threshold_waspada,
        "threshold_kritis": req.threshold_kritis,
        "estimasi_pemakaian_botol_harian": round(est_botol_harian, 1),
        "estimasi_hari_habis": est_hari_habis,
        "catatan": req.catatan,
    }
    notifikasi = generate_bottle_alert_message(alert_payload)

    return {
        "tanggal": req.tanggal,
        "stok_botol_saat_ini": stok,
        "alert_level": current_level,
        "should_notify": should_notify,
        "next_last_alert_level": next_last_alert_level,
        "estimasi_pemakaian_botol_harian": round(est_botol_harian, 1),
        "estimasi_hari_habis": est_hari_habis,
        "estimasi_hari_ke_waspada": est_hari_ke_waspada,
        "estimasi_hari_ke_kritis": est_hari_ke_kritis,
        "model_mode": mode,
        "notifikasi": notifikasi,
    }
