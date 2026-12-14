const { app, BrowserWindow, ipcMain, safeStorage, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');

let mainWindow;
const dataPath = () => path.join(app.getPath('userData'), 'susu-siblek-data.json');
const configPath = () => path.join(app.getPath('userData'), 'connection.json');

// OAuth callback listener for Supabase Auth. The temporary localhost URL is
// registered in Supabase Auth's Redirect URLs allow list.
let pendingOAuthCallback = null;

function startOAuthCallback() {
  cancelOAuthCallback();

  let resolveResult;
  const result = new Promise(resolve => { resolveResult = resolve; });
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (url.pathname !== '/auth/callback') {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found');
      return;
    }

    const error = url.searchParams.get('error_description') || url.searchParams.get('error');
    const code = url.searchParams.get('code');
    const valid = !error && Boolean(code);
    const title = valid ? 'Login berhasil' : 'Login tidak berhasil';
    const message = valid
      ? 'Autentikasi selesai. Kamu bisa menutup tab ini dan kembali ke aplikasi Susu Siblek.'
      : (error || 'Kode autentikasi tidak ditemukan. Silakan ulangi dari aplikasi.');
    res.writeHead(valid ? 200 : 400, { 'Content-Type': 'text/html; charset=utf-8' }).end(
      `<!doctype html><html lang="id"><meta charset="utf-8"><title>${title}</title><body style="font-family:Segoe UI,system-ui,sans-serif;display:grid;place-items:center;height:100vh;margin:0;background:#f4f6f4;color:#171c19"><div style="text-align:center;max-width:420px;padding:24px"><h2>${title}</h2><p style="color:#66736c">${message.replace(/[<>]/g, '')}</p></div></body></html>`
    );

    finishOAuthCallback(valid ? { code } : { error: message });
  });

  const pending = {
    server,
    result,
    resolve: resolveResult,
    timer: null,
    finished: false,
  };
  pendingOAuthCallback = pending;

  pending.timer = setTimeout(() => finishOAuthCallback({ error: 'Waktu login habis. Silakan coba lagi.' }), 3 * 60 * 1000);

  return new Promise(resolve => {
    const handleListenError = error => {
      finishOAuthCallback({ error: error.message || 'Gagal membuka callback login.' });
      resolve({ ok: false, error: error.message || 'Gagal membuka callback login.' });
    };
    server.once('error', handleListenError);
    server.listen(0, '127.0.0.1', () => {
      server.removeListener('error', handleListenError);
      const port = server.address()?.port;
      if (!port) {
        finishOAuthCallback({ error: 'Tidak dapat menyiapkan alamat callback login.' });
        resolve({ ok: false, error: 'Tidak dapat menyiapkan alamat callback login.' });
        return;
      }
      resolve({ ok: true, redirectUrl: `http://127.0.0.1:${port}/auth/callback` });
    });
  });
}

function finishOAuthCallback(result) {
  const pending = pendingOAuthCallback;
  if (!pending || pending.finished) return;
  pending.finished = true;
  clearTimeout(pending.timer);
  try { pending.server.close(); pending.server.closeAllConnections?.(); } catch { /* abaikan */ }
  pending.resolve(result);
}

function waitOAuthCallback() {
  if (!pendingOAuthCallback) return Promise.resolve({ cancelled: true });
  const current = pendingOAuthCallback;
  return current.result.finally(() => {
    if (pendingOAuthCallback === current) pendingOAuthCallback = null;
  });
}

function cancelOAuthCallback() {
  if (pendingOAuthCallback && !pendingOAuthCallback.finished) {
    finishOAuthCallback({ cancelled: true });
  }
  pendingOAuthCallback = null;
  return { ok: true };
}


function makeDemoData() {
  const rows = [
    ['2026-11-22', 8, 5, 2, 1, 3.5, 1.0, 4, 2],
    ['2026-11-23', 7, 4, 3, 1, 4.0, 1.5, 3, 2],
    ['2026-11-24', 9, 6, 2, 2, 4.5, 1.2, 5, 1],
    ['2026-11-25', 6, 5, 2, 1, 3.0, 0.8, 4, 3],
    ['2026-11-26', 10, 4, 3, 2, 5.0, 1.4, 5, 2],
    ['2026-11-27', 8, 7, 2, 2, 4.0, 1.1, 6, 2],
    ['2026-11-28', 9, 6, 3, 1, 5.0, 1.5, 5, 3]
  ];
  return rows.map((r, i) => ({
    tanggal: r[0], susuCashQty: r[1], susuCashPrice: 10000,
    susuQrisQty: r[2], susuQrisPrice: 10000,
    susuRsuMode: 'QTY', susuRsuQty: 1, susuRsuUnit: 'unit', susuRsuPrice: 10000,
    susuRsuNominal: 10000, susuRsuPaymentMethod: 'CASH',
    rotiCashQty: r[7], rotiCashPrice: 5000, rotiQrisQty: r[8], rotiQrisPrice: 5000,
    stokAwalSusu: r[5], sisaSusu: r[6], catatan: 'Data contoh untuk pratinjau aplikasi',
    createdAt: Date.now() - (6 - i) * 86400000, updatedAt: Date.now() - (6 - i) * 86400000,
    source: 'demo', syncStatus: 'demo'
  }));
}

function readData() {
  try {
    if (fs.existsSync(dataPath())) return JSON.parse(fs.readFileSync(dataPath(), 'utf8'));
  } catch (error) { console.error('Gagal membaca data lokal:', error); }
  const initial = {
    reports: makeDemoData(),
    products: [
      { id: 'susu', name: 'Susu Siblek', unit: 'gelas', price: 10000, stock: 18, minimumStock: 5, description: 'Produk susu', active: true },
      { id: 'roti', name: 'Roti', unit: 'buah', price: 5000, stock: 24, minimumStock: 8, description: 'Produk roti', active: true }
    ],
    employees: [],
    demo: true
  };
  writeData(initial);
  return initial;
}

function writeData(data) {
  fs.mkdirSync(path.dirname(dataPath()), { recursive: true });
  const temp = `${dataPath()}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(temp, dataPath());
}

function readConfig() {
  try {
    if (!fs.existsSync(configPath())) return { baseUrl: '', token: '' };
    const saved = JSON.parse(fs.readFileSync(configPath(), 'utf8'));
    let token = '';
    if (saved.tokenEncrypted && safeStorage.isEncryptionAvailable()) {
      token = safeStorage.decryptString(Buffer.from(saved.tokenEncrypted, 'base64'));
    }
    return { baseUrl: saved.baseUrl || '', token };
  } catch (error) {
    console.error('Gagal membaca konfigurasi:', error);
    return { baseUrl: '', token: '' };
  }
}

function saveConfig(config) {
  const baseUrl = String(config.baseUrl || '').trim().replace(/\/$/, '');
  const token = String(config.token || '');
  const saved = { baseUrl };
  let tokenStored = false;
  if (token && safeStorage.isEncryptionAvailable()) {
    saved.tokenEncrypted = safeStorage.encryptString(token).toString('base64');
    tokenStored = true;
  }
  fs.writeFileSync(configPath(), JSON.stringify(saved, null, 2), 'utf8');
  return { ok: true, tokenStored, warning: token && !tokenStored ? 'Penyimpanan terenkripsi tidak tersedia. Token tidak disimpan; masukkan kembali saat diperlukan.' : '' };
}

function validateConfig(config) {
  const baseUrl = String(config?.baseUrl || '').trim().replace(/\/$/, '');
  if (!baseUrl) throw new Error('URL backend belum diisi.');
  if (!/^https?:\/\//i.test(baseUrl)) throw new Error('URL backend harus diawali http:// atau https://.');
  return { baseUrl, token: String(config?.token || '') };
}

async function apiRequest(config, endpoint, options = {}) {
  const cfg = validateConfig(config);
  const headers = { Accept: 'application/json', ...(options.headers || {}) };
  if (options.body) headers['Content-Type'] = 'application/json';
  if (cfg.token) headers.Authorization = `Bearer ${cfg.token}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(`${cfg.baseUrl}${endpoint}`, { ...options, headers, signal: controller.signal });
    const bodyText = await response.text();
    let body = {};
    try { body = bodyText ? JSON.parse(bodyText) : {}; } catch { body = { detail: bodyText }; }
    if (!response.ok) throw new Error(body.detail || body.message || `Server merespons HTTP ${response.status}.`);
    return body;
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('Koneksi ke server melewati batas waktu.');
    throw error;
  } finally { clearTimeout(timeout); }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440, height: 920, minWidth: 1120, minHeight: 720,
    backgroundColor: '#f6f8fb', title: 'Susu Siblek Admin',
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  if (!app.isPackaged) mainWindow.loadURL('http://127.0.0.1:5173');
  else mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
}

app.whenReady().then(() => {
  ipcMain.handle('auth:start-callback', () => startOAuthCallback());
  ipcMain.handle('auth:wait-callback', () => waitOAuthCallback());
  ipcMain.handle('auth:cancel-callback', () => cancelOAuthCallback());
  ipcMain.handle('auth:open-external', async (_event, target) => {
    try {
      const url = new URL(String(target || ''));
      if (url.protocol !== 'https:') throw new Error('Alamat login Supabase harus menggunakan HTTPS.');
      await shell.openExternal(url.toString());
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error.message || 'Browser tidak dapat dibuka.' };
    }
  });
  ipcMain.handle('data:load', () => readData());
  ipcMain.handle('data:save', (_event, data) => { writeData(data); return { ok: true }; });
  ipcMain.handle('config:get', () => readConfig());
  ipcMain.handle('config:save', (_event, config) => saveConfig(config));
  ipcMain.handle('api:test', async (_event, config) => {
    const result = await apiRequest(config, '/health');
    return { ok: true, message: result.message || 'Backend berhasil dihubungi.' };
  });
  ipcMain.handle('api:push', async (_event, config, records) => {
    return apiRequest(config, '/api/v1/daily-sales/sync', { method: 'POST', body: JSON.stringify({ records }) });
  });
  ipcMain.handle('api:pull', async (_event, config, startDate, endDate) => {
    const params = new URLSearchParams({ start_date: startDate, end_date: endDate });
    return apiRequest(config, `/api/v1/daily-sales?${params.toString()}`);
  });
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
