/**
 * Modul Klien Integrasi AI untuk Aplikasi Susu Siblek (React / Electron / Node.js)
 * Mata Kuliah Terkait: Pemrograman Terintegrasi (SI231131)
 */

const DEFAULT_AI_BASE_URL = "http://127.0.0.1:8000";

async function requestAi(baseUrl, path, options = {}) {
  const cleanBase = String(baseUrl || DEFAULT_AI_BASE_URL).replace(/\/+$/, "");
  const response = await fetch(`${cleanBase}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`AI Service Error (${response.status}): ${errText}`);
  }
  return response.json();
}

export async function checkAiHealth(baseUrl = DEFAULT_AI_BASE_URL) {
  return requestAi(baseUrl, "/health", { method: "GET" });
}

export async function predictDailyStock(payload, baseUrl = DEFAULT_AI_BASE_URL) {
  return requestAi(baseUrl, "/api/v1/ai/predict-stock", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function analyzeReviewSentiment(ulasan, baseUrl = DEFAULT_AI_BASE_URL) {
  return requestAi(baseUrl, "/api/v1/ai/sentiment", {
    method: "POST",
    body: JSON.stringify({ ulasan }),
  });
}

/**
 * Mengirim objek laporan harian dari src/App.jsx (Susu Siblek Admin)
 * ke endpoint Generative AI (/api/v1/ai/insights).
 */
export async function generateDailyInsights(report, totals, baseUrl = DEFAULT_AI_BASE_URL) {
  const payload = {
    tanggal: report.tanggal,
    stokAwalSusu: Number(report.stokAwalSusu || 0),
    sisaSusu: Number(report.sisaSusu || 0),
    totalRevenue: Number(totals?.total || 0),
    employeeNames: Array.isArray(report.employeeNames) ? report.employeeNames : [],
    productSales: Array.isArray(report.productSales)
      ? report.productSales.map((item) => ({
          productName: item.productName || "Produk",
          cashQty: Number(item.cashQty || 0),
          qrisQty: Number(item.qrisQty || 0),
          price: Number(item.price || 0),
        }))
      : [],
    catatan: report.catatan || "",
  };

  return requestAi(baseUrl, "/api/v1/ai/insights", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

/**
 * Mengevaluasi stok botol saat ini (threshold bertingkat 100 dan 50)
 * serta menghasilkan prediksi hari habis & pesan notifikasi AI.
 */
export async function checkBottleStockAlert(payload, baseUrl = DEFAULT_AI_BASE_URL) {
  return requestAi(baseUrl, "/api/v1/ai/bottle-alert", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
