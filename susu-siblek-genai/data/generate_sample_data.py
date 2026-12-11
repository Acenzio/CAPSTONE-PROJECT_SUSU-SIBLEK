import csv
import random
from datetime import date, timedelta
from pathlib import Path

random.seed(42)

OUT_DIR = Path(__file__).resolve().parent


def generate_sales_data(days: int = 120):
    start_date = date(2026, 8, 1)
    rows = []
    notes_pool = [
        "",
        "Cuaca cerah, ramai sore hari",
        "Hujan deras dari jam 4 sore",
        "Ada event kampus dekat lapak",
        "Stok roti habis lebih cepat",
        "Weekend ramai pembeli keluarga",
        "Pembayaran QRIS meningkat",
        "Sisa susu agak banyak karena hujan",
    ]

    for i in range(days):
        current = start_date + timedelta(days=i)
        is_weekend = current.weekday() >= 5
        base_susu = 42 if is_weekend else 30

        susu_cash = max(5, int(random.gauss(base_susu * 0.6, 5)))
        susu_qris = max(3, int(random.gauss(base_susu * 0.4, 4)))
        total_susu_gelas = susu_cash + susu_qris

        # 1 liter ~ 4 gelas (250ml), ditambah buffer stok
        kebutuhan_liter = round(total_susu_gelas * 0.25, 2)
        stok_awal = round(kebutuhan_liter + random.uniform(0.5, 4.5), 1)
        sisa_susu = round(max(0.0, stok_awal - kebutuhan_liter), 2)

        roti_cash = max(2, int(random.gauss(14 if is_weekend else 10, 3)))
        roti_qris = max(1, int(random.gauss(8 if is_weekend else 6, 2)))
        employee_count = 3 if is_weekend else 2
        total_revenue = (total_susu_gelas * 10000) + ((roti_cash + roti_qris) * 5000)

        rows.append({
            "tanggal": current.isoformat(),
            "susuCashQty": susu_cash,
            "susuQrisQty": susu_qris,
            "rotiCashQty": roti_cash,
            "rotiQrisQty": roti_qris,
            "stokAwalSusu": stok_awal,
            "sisaSusu": sisa_susu,
            "employeeCount": employee_count,
            "totalRevenue": total_revenue,
            "catatan": random.choice(notes_pool),
        })

    out_path = OUT_DIR / "susu_siblek_sample.csv"
    with out_path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)
    print(f"Generated {len(rows)} rows -> {out_path}")


def generate_reviews_data():
    positive_reviews = [
        "Susunya segar banget dan manisnya pas, cocok diminum dingin",
        "Pelayanan ramah, rotinya juga masih hangat dan lembut",
        "Harga terjangkau untuk mahasiswa, rasa susu coklatnya juara",
        "Bisa bayar pakai QRIS jadi praktis, tempatnya bersih",
        "Langganan beli Susu Siblek tiap sore, kualitas selalu konsisten",
        "Rasa susu murninya enak tidak bikin enek",
        "Porsi gelasnya pas dan roti bakarnya renyah",
        "Antrean cepat dilayani karyawannya sigap",
        "Minuman sehat favorit keluarga saat akhir pekan",
        "Suka banget sama varian susu segar dan roti lembutnya",
        "Packaging rapi dan aman dibawa pulang",
        "Recommended banget buat jajan sore murah meriah",
    ]
    negative_reviews = [
        "Susunya terlalu encer hari ini dan kurang dingin",
        "Roti yang saya dapat agak keras seperti stok lama",
        "Antrean lama sekali padahal pembeli tidak terlalu banyak",
        "Kemasan bocor di jalan karena tutup gelas kurang rapat",
        "Rasa terlalu manis sampai bikin serik di tenggorokan",
        "Stok susu cepat habis padahal baru jam 7 malam",
    ]

    rows = []
    # Sengaja dibuat tidak seimbang (~75% positif, ~25% negatif) untuk demonstrasi penanganan imbalance
    for idx in range(90):
        text = random.choice(positive_reviews)
        rows.append({"id": idx + 1, "ulasan": text, "sentimen": "positif"})
    for idx in range(90, 120):
        text = random.choice(negative_reviews)
        rows.append({"id": idx + 1, "ulasan": text, "sentimen": "negatif"})

    random.shuffle(rows)
    out_path = OUT_DIR / "ulasan_pelanggan_sample.csv"
    with out_path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=["id", "ulasan", "sentimen"])
        writer.writeheader()
        writer.writerows(rows)
    print(f"Generated {len(rows)} reviews -> {out_path}")


if __name__ == "__main__":
    generate_sales_data()
    generate_reviews_data()
