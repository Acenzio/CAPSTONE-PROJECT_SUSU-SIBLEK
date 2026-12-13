// Login Google untuk browser, hanya aktif di server dev lokal (npm run dev).
import crypto from 'node:crypto';
import { loadEnv } from 'vite';

const sessions = new Map();
const pending = new Map();
const rand = () => crypto.randomBytes(32).toString('base64url');
const cookie = (req, name) => (req.headers.cookie || '').split('; ').find(c => c.startsWith(name + '='))?.slice(name.length + 1);
const setCookie = (name, value, maxAge) => `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;

export default function webAuth() {
  return {
    name: 'susu-web-auth',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url.startsWith('/auth/')) return next();
        const host = req.headers.host || '';
        const send = (status, body, headers = {}) => { res.writeHead(status, headers); res.end(body); };
        if (!/^(127\.0\.0\.1|localhost):\d+$/.test(host)) return send(403, 'Hanya untuk localhost.');
        const url = new URL(req.url, `http://${host}`);
        const env = loadEnv(server.config.mode, server.config.root, '');
        const allowed = (env.ALLOWED_EMAILS || '').split(',').map(e => e.trim().toLowerCase()).filter(Boolean);
        const redirectUri = `http://${host}/auth/callback`;
        const back = (error, cookies) => send(302, '', {
          Location: error ? `/?authError=${encodeURIComponent(error)}` : '/',
          ...(cookies && { 'Set-Cookie': cookies })
        });
        try {
          if (url.pathname === '/auth/session') {
            const user = sessions.get(cookie(req, 'susu_sid'));
            return send(200, JSON.stringify(user ? { ok: true, user } : { ok: false }), { 'Content-Type': 'application/json' });
          }
          if (url.pathname === '/auth/logout' && req.method === 'POST') {
            sessions.delete(cookie(req, 'susu_sid'));
            return send(204, '', { 'Set-Cookie': setCookie('susu_sid', '', 0) });
          }
          if (url.pathname === '/auth/login') {
            if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !allowed.length) return back('Isi GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, dan ALLOWED_EMAILS di .env.');
            const state = rand(), verifier = rand();
            pending.set(state, verifier);
            const params = new URLSearchParams({
              client_id: env.GOOGLE_CLIENT_ID, redirect_uri: redirectUri, response_type: 'code',
              scope: 'openid email profile', state, prompt: 'select_account',
              code_challenge: crypto.createHash('sha256').update(verifier).digest('base64url'),
              code_challenge_method: 'S256'
            });
            return send(302, '', { Location: `https://accounts.google.com/o/oauth2/v2/auth?${params}`, 'Set-Cookie': setCookie('susu_state', state, 180) });
          }
          if (url.pathname === '/auth/callback') {
            const state = url.searchParams.get('state');
            const verifier = pending.get(state);
            const code = url.searchParams.get('code');
            if (!verifier || state !== cookie(req, 'susu_state') || !code) return back('Login dibatalkan atau tidak valid. Coba lagi.');
            pending.delete(state);
            const token = await (await fetch('https://oauth2.googleapis.com/token', {
              method: 'POST',
              body: new URLSearchParams({ code, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: redirectUri, grant_type: 'authorization_code', code_verifier: verifier })
            })).json();
            if (!token.access_token) return back(token.error_description || 'Gagal menukar kode login.');
            const info = await (await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: `Bearer ${token.access_token}` } })).json();
            const email = String(info.email || '').toLowerCase();
            if (!email || !info.email_verified || !(allowed.includes('*') || allowed.includes(email))) return back('Akun ini tidak diizinkan.');
            const sid = rand();
            sessions.set(sid, { email, name: info.name || email });
            return back('', [setCookie('susu_sid', sid, 86400), setCookie('susu_state', '', 0)]);
          }
          send(404, 'Tidak ditemukan.');
        } catch (error) {
          console.error(error);
          back('Login gagal. Cek terminal.');
        }
      });
    }
  };
}
