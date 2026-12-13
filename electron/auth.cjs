// Login Google (OAuth 2.0 + PKCE) lewat browser sistem, khusus aplikasi desktop.
const { app, shell, safeStorage } = require('electron');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const path = require('path');

const LOGIN_TIMEOUT_MS = 3 * 60 * 1000;
const sessionPath = () => path.join(app.getPath('userData'), 'auth-session.bin');

let memorySession = null;   // cadangan jika file sesi gagal dibaca
let pending = null;         // proses login yang sedang berjalan

// ---------- konfigurasi (.env) ----------
function parseEnv(text) {
  const out = {};
  String(text).split(/\r?\n/).forEach(line => {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m) return;
    out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  });
  return out;
}

function loadEnv() {
  const candidates = [
    path.join(__dirname, '..', '.env'),
    path.join(process.cwd(), '.env'),
    process.resourcesPath ? path.join(process.resourcesPath, '.env') : null,
    path.join(app.getPath('userData'), '.env')
  ].filter(Boolean);
  let env = {};
  for (const file of candidates) {
    try { if (fs.existsSync(file)) env = { ...env, ...parseEnv(fs.readFileSync(file, 'utf8')) }; } catch { /* abaikan */ }
  }
  return env;
}

function getAuthConfig() {
  const env = loadEnv();
  const clientId = env.GOOGLE_CLIENT_ID || process.env.GOOGLE_CLIENT_ID || '';
  const clientSecret = env.GOOGLE_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET || '';
  const allowed = String(env.ALLOWED_EMAILS || process.env.ALLOWED_EMAILS || '')
    .split(',').map(e => e.trim().toLowerCase()).filter(Boolean);
  return { clientId, clientSecret, allowed };
}

// ALLOWED_EMAILS=*  -> semua akun Google boleh masuk
const isAllowed = (email, allowed) => allowed.includes('*') || allowed.includes(String(email || '').toLowerCase());

// ---------- penyimpanan sesi ----------
function saveSession(session) {
  memorySession = session;
  fs.mkdirSync(path.dirname(sessionPath()), { recursive: true });

  const serialized = JSON.stringify(session);
  // Utamakan enkripsi bawaan OS. Jika tidak tersedia, simpan metadata sesi
  // (email dan nama saja, tanpa access token) agar sesi tetap ada setelah app ditutup.
  const payload = safeStorage.isEncryptionAvailable()
    ? safeStorage.encryptString(serialized)
    : Buffer.from(serialized, 'utf8');

  fs.writeFileSync(sessionPath(), payload, { mode: 0o600 });
}

function readSession() {
  try {
    if (!fs.existsSync(sessionPath())) return memorySession;

    const stored = fs.readFileSync(sessionPath());
    const serialized = safeStorage.isEncryptionAvailable()
      ? safeStorage.decryptString(stored)
      : stored.toString('utf8');
    return JSON.parse(serialized);
  } catch (error) {
    console.error('Gagal membaca sesi:', error);
    return memorySession;
  }
}

function clearSession() {
  memorySession = null;
  try { if (fs.existsSync(sessionPath())) fs.unlinkSync(sessionPath()); } catch { /* abaikan */ }
}

// ---------- API yang dipanggil dari renderer ----------
function getSession() {
  const { allowed } = getAuthConfig();
  const session = readSession();
  if (!session) return { ok: false };
  if ((session.expiresAt && Date.now() > session.expiresAt) || !isAllowed(session.email, allowed)) {
    clearSession();
    return { ok: false };
  }

  // Migrasikan sesi lama (yang sebelumnya berlaku 30 hari) menjadi sesi
  // persisten sampai pengguna memilih Keluar.
  if (session.expiresAt) {
    delete session.expiresAt;
    saveSession(session);
  }

  return { ok: true, user: { email: session.email, name: session.name } };
}

function logout() {
  cancelLogin();
  clearSession();
  return { ok: true };
}

function cancelLogin() {
  if (pending) pending.abort(new Error('Login dibatalkan.'));
}

const b64url = buf => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const PAGE = (title, text) => `<!doctype html><html lang="id"><meta charset="utf-8"><title>${title}</title>
<body style="font-family:Segoe UI,system-ui,sans-serif;display:grid;place-items:center;height:100vh;margin:0;background:#f4f6f4;color:#171c19">
<div style="text-align:center;max-width:380px;padding:24px"><h2 style="margin:0 0 8px">${title}</h2><p style="color:#66736c;margin:0">${text}</p></div></body></html>`;

async function login() {
  const { clientId, clientSecret, allowed } = getAuthConfig();
  if (!clientId || !clientSecret) throw new Error('GOOGLE_CLIENT_ID dan GOOGLE_CLIENT_SECRET belum diisi di berkas .env.');
  if (allowed.length === 0) throw new Error('ALLOWED_EMAILS belum diisi di berkas .env. Isi dengan * agar semua akun Google boleh masuk.');
  if (pending) cancelLogin();

  const verifier = b64url(crypto.randomBytes(32));
  const challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
  const state = b64url(crypto.randomBytes(16));

  const code = await new Promise((resolve, reject) => {
    let settled = false;
    const server = http.createServer();
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      pending = null;
      server.close();
      server.closeAllConnections?.();
      fn(value);
    };
    const timer = setTimeout(() => finish(reject, new Error('Waktu login habis. Silakan coba lagi.')), LOGIN_TIMEOUT_MS);
    pending = { abort: error => finish(reject, error) };

    server.on('request', (req, res) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      if (url.pathname !== '/callback') { res.writeHead(404).end(); return; }
      const fail = (msg, err) => {
        res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' }).end(PAGE('Login gagal', msg));
        finish(reject, new Error(err));
      };
      if (url.searchParams.get('error')) return fail('Akses ditolak atau dibatalkan. Kamu bisa menutup tab ini.', 'Login Google dibatalkan.');
      if (url.searchParams.get('state') !== state) return fail('Permintaan tidak valid. Silakan ulangi dari aplikasi.', 'Verifikasi keamanan (state) tidak cocok.');
      const authCode = url.searchParams.get('code');
      if (!authCode) return fail('Kode otorisasi tidak ditemukan.', 'Kode otorisasi tidak ditemukan.');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(PAGE('Berhasil masuk', 'Kamu bisa menutup tab ini dan kembali ke aplikasi Susu Siblek.'));
      finish(resolve, { authCode, redirectUri: `http://127.0.0.1:${server.address().port}/callback` });
    });

    server.on('error', error => finish(reject, error));
    server.listen(0, '127.0.0.1', () => {
      const redirectUri = `http://127.0.0.1:${server.address().port}/callback`;
      const params = new URLSearchParams({
        client_id: clientId, redirect_uri: redirectUri, response_type: 'code',
        scope: 'openid email profile', state, code_challenge: challenge,
        code_challenge_method: 'S256', prompt: 'select_account'
      });
      shell.openExternal(`https://accounts.google.com/o/oauth2/v2/auth?${params}`).catch(error => finish(reject, error));
    });
  });

  // tukar kode dengan token
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code: code.authCode, client_id: clientId, client_secret: clientSecret,
      redirect_uri: code.redirectUri, grant_type: 'authorization_code', code_verifier: verifier
    })
  });
  const token = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || !token.access_token) throw new Error(token.error_description || 'Gagal menukar kode login dengan Google.');

  const infoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${token.access_token}` }
  });
  const info = await infoRes.json().catch(() => ({}));
  if (!infoRes.ok || !info.email) throw new Error('Gagal mengambil data akun Google.');
  if (!info.email_verified) throw new Error('Email Google belum terverifikasi.');
  if (!isAllowed(info.email, allowed)) throw new Error(`Akun ${info.email} tidak memiliki izin untuk membuka aplikasi ini.`);

  const session = {
    email: info.email.toLowerCase(),
    name: info.name || info.email,
    createdAt: Date.now()
  };
  saveSession(session);
  return { ok: true, user: { email: session.email, name: session.name } };
}

module.exports = { getSession, login, logout, cancelLogin };
