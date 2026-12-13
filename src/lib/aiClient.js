const DEFAULT_BASE_URL = 'https://capstone-projectsusu-siblek-production.up.railway.app';

async function requestAi(baseUrl, path, payload) {
  const url = `${(baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, '')}${path}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`AI Service Error (${res.status}): ${text}`);
  }
  return res.json();
}

export function checkBottleStockAlert(baseUrl, payload) {
  return requestAi(baseUrl, '/api/v1/ai/bottle-alert', payload);
}

export function generateDailyInsight(baseUrl, payload) {
  return requestAi(baseUrl, '/api/v1/ai/insights', payload);
}