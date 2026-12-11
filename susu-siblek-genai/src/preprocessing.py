import re
import numpy as np
import pandas as pd


SALES_FEATURE_COLUMNS = [
    "day_of_week",
    "is_weekend",
    "month",
    "employee_count",
    "prev_susu_qty",
    "rolling_7d_susu_qty",
    "prev_roti_qty",
    "is_rain_note",
    "is_event_note",
]


def clean_text(text: str) -> str:
    """Membersihkan teks ulasan/catatan sebelum masuk ke TF-IDF atau LLM."""
    if not isinstance(text, str):
        return ""
    text = text.lower().strip()
    text = re.sub(r"[^a-z0-9\s]", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def preprocess_sales_dataframe(df: pd.DataFrame) -> pd.DataFrame:
    """
    Preprocessing data penjualan harian Susu Siblek:
    1. Konversi kolom tanggal & pengurutan kronologis.
    2. Penanganan missing values pada stok, qty, dan catatan.
    3. Rekayasa fitur kalender, lag penjualan kemarin, rata-rata 7 hari, dan flag catatan.
    4. Menghitung target 'kebutuhan_susu_liter' = (stokAwalSusu - sisaSusu) atau konversi gelas.
    """
    data = df.copy()
    data["tanggal"] = pd.to_datetime(data["tanggal"], errors="coerce")
    data = data.dropna(subset=["tanggal"]).sort_values("tanggal").reset_index(drop=True)

    numeric_cols = [
        "susuCashQty",
        "susuQrisQty",
        "rotiCashQty",
        "rotiQrisQty",
        "stokAwalSusu",
        "sisaSusu",
        "employeeCount",
    ]
    for col in numeric_cols:
        if col not in data.columns:
            data[col] = 0
        data[col] = pd.to_numeric(data[col], errors="coerce").fillna(0)

    data["catatan"] = data.get("catatan", "").fillna("").astype(str)
    data["catatan_clean"] = data["catatan"].apply(clean_text)

    data["total_susu_qty"] = data["susuCashQty"] + data["susuQrisQty"]
    data["total_roti_qty"] = data["rotiCashQty"] + data["rotiQrisQty"]

    # Target: liter susu yang benar-benar terjual/terpakai
    terpakai = (data["stokAwalSusu"] - data["sisaSusu"]).clip(lower=0)
    estimasi_dari_gelas = data["total_susu_qty"] * 0.25
    data["kebutuhan_susu_liter"] = np.where(terpakai > 0, terpakai, estimasi_dari_gelas)

    # Fitur kalender
    data["day_of_week"] = data["tanggal"].dt.dayofweek
    data["is_weekend"] = (data["day_of_week"] >= 5).astype(int)
    data["month"] = data["tanggal"].dt.month
    data["employee_count"] = data["employeeCount"].replace(0, 2)

    # Fitur lag & rolling (menggunakan shift(1) agar bebas data leakage)
    data["prev_susu_qty"] = (
        data["total_susu_qty"].shift(1).fillna(data["total_susu_qty"].median())
    )
    data["rolling_7d_susu_qty"] = (
        data["total_susu_qty"]
        .shift(1)
        .rolling(window=7, min_periods=1)
        .mean()
        .fillna(data["total_susu_qty"].median())
    )
    data["prev_roti_qty"] = (
        data["total_roti_qty"].shift(1).fillna(data["total_roti_qty"].median())
    )

    # Fitur teks sederhana dari catatan operasional
    data["is_rain_note"] = data["catatan_clean"].str.contains("hujan|deras").astype(int)
    data["is_event_note"] = data["catatan_clean"].str.contains("event|ramai|kampus").astype(int)

    return data


def preprocess_reviews_dataframe(df: pd.DataFrame) -> pd.DataFrame:
    """Preprocessing dataset ulasan pelanggan untuk klasifikasi sentimen."""
    data = df.copy()
    data["ulasan"] = data["ulasan"].fillna("").astype(str)
    data["ulasan_clean"] = data["ulasan"].apply(clean_text)
    data = data[data["ulasan_clean"].str.len() > 0].copy()
    data["label"] = data["sentimen"].str.lower().str.strip().map({"negatif": 0, "positif": 1})
    data = data.dropna(subset=["label"]).copy()
    data["label"] = data["label"].astype(int)
    return data
