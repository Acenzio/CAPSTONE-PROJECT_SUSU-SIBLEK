from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_health():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_predict_stock():
    res = client.post(
        "/api/v1/ai/predict-stock",
        json={
            "tanggal": "2026-12-12",
            "employee_count": 3,
            "prev_susu_qty": 38,
            "rolling_7d_susu_qty": 35,
            "prev_roti_qty": 18,
            "catatan": "Weekend cerah",
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert "rekomendasi_stok_awal_liter" in data
    assert data["rekomendasi_stok_awal_liter"] > 0


def test_sentiment():
    res = client.post(
        "/api/v1/ai/sentiment",
        json={"ulasan": "Susunya segar banget dan pelayanannya cepat"},
    )
    assert res.status_code == 200
    assert res.json()["sentimen"] in {"positif", "negatif"}


def test_insights():
    res = client.post(
        "/api/v1/ai/insights",
        json={
            "tanggal": "2026-12-07",
            "stokAwalSusu": 12.0,
            "sisaSusu": 3.5,
            "totalRevenue": 420000,
            "employeeNames": ["Andi", "Budi"],
            "productSales": [
                {"productName": "Susu Siblek", "cashQty": 20, "qrisQty": 14, "price": 10000},
                {"productName": "Roti", "cashQty": 10, "qrisQty": 6, "price": 5000},
            ],
            "catatan": "Hujan sore hari",
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert "ringkasan" in data
    assert "rekomendasi" in data


def test_bottle_alert_aman():
    res = client.post(
        "/api/v1/ai/bottle-alert",
        json={
            "tanggal": "2026-12-10",
            "stok_botol_saat_ini": 180,
            "last_alert_level": None,
            "prev_susu_qty": 32,
            "rolling_7d_susu_qty": 34,
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["alert_level"] == "AMAN"
    assert data["should_notify"] is False
    assert data["next_last_alert_level"] is None


def test_bottle_alert_waspada_100_idempotent():
    res1 = client.post(
        "/api/v1/ai/bottle-alert",
        json={
            "tanggal": "2026-12-10",
            "stok_botol_saat_ini": 95,
            "last_alert_level": None,
            "prev_susu_qty": 32,
            "rolling_7d_susu_qty": 34,
        },
    )
    assert res1.status_code == 200
    d1 = res1.json()
    assert d1["alert_level"] == "WASPADA_100"
    assert d1["should_notify"] is True
    assert d1["next_last_alert_level"] == "WASPADA_100"
    assert "judul_notifikasi" in d1["notifikasi"]

    res2 = client.post(
        "/api/v1/ai/bottle-alert",
        json={
            "tanggal": "2026-12-10",
            "stok_botol_saat_ini": 85,
            "last_alert_level": d1["next_last_alert_level"],
            "prev_susu_qty": 32,
            "rolling_7d_susu_qty": 34,
        },
    )
    assert res2.status_code == 200
    assert res2.json()["should_notify"] is False


def test_bottle_alert_kritis_50_escalation():
    res = client.post(
        "/api/v1/ai/bottle-alert",
        json={
            "tanggal": "2026-12-10",
            "stok_botol_saat_ini": 45,
            "last_alert_level": "WASPADA_100",
            "prev_susu_qty": 32,
            "rolling_7d_susu_qty": 34,
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["alert_level"] == "KRITIS_50"
    assert data["should_notify"] is True
    assert data["next_last_alert_level"] == "KRITIS_50"
