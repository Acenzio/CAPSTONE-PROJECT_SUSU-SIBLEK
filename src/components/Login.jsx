import React, { useEffect, useState } from 'react';
import { AlertCircle, BarChart3, FileDown, Loader2, Milk, Moon, ShieldCheck, Sun, Wallet } from 'lucide-react';
import { signInWithGoogle, signInWithPassword } from '../lib/supabaseAuth.js';

function GoogleMark() {
  return <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/>
    <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z"/>
    <path fill="#FBBC05" d="M10.5 28.7A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.2.8-4.7l-7.9-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.1z"/>
    <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/>
  </svg>;
}

const FEATURES = [
  { icon: Wallet, title: 'Catat penjualan harian', text: 'Cash dan QRIS per produk, langsung rapi.' },
  { icon: BarChart3, title: 'Grafik & ringkasan', text: 'Pantau tren pendapatan tanpa hitung manual.' },
  { icon: FileDown, title: 'Ekspor laporan', text: 'Unduh data penjualan ke CSV kapan saja.' }
];

// Bar tinggi untuk ilustrasi saja (bukan data asli).
const PREVIEW_BARS = [38, 52, 44, 66, 58, 82, 96];

// Layar login tampil sebelum App terpasang, jadi tema tersimpan harus diterapkan di sini.
function readSavedTheme() {
  try {
    const prefs = JSON.parse(localStorage.getItem('sususiblek-ui-prefs'));
    if (prefs?.theme === 'dark' || prefs?.theme === 'light') return prefs.theme;
  } catch { /* abaikan */ }
  try { return localStorage.getItem('sususiblek-theme') === 'dark' ? 'dark' : 'light'; } catch { return 'light'; }
}

function saveTheme(theme) {
  try {
    localStorage.setItem('sususiblek-theme', theme);
    const prefs = JSON.parse(localStorage.getItem('sususiblek-ui-prefs'));
    if (prefs) localStorage.setItem('sususiblek-ui-prefs', JSON.stringify({ ...prefs, theme }));
  } catch { /* abaikan */ }
}

export default function Login({ onSuccess, configError = '' }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('authError') || params.get('error_description') || configError || '';
  });
  const [theme, setTheme] = useState(readSavedTheme);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const hasBridge = Boolean(window.susuDesktop?.auth);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    saveTheme(theme);
  }, [theme]);

  const handleLogin = async () => {
    setError('');
    setBusy(true);
    try {
      const result = await signInWithGoogle();
      if (result?.user) onSuccess(result.user);
      else if (result?.cancelled) setError('Login dibatalkan.');
    } catch (err) {
      setError(err.message || 'Login gagal.');
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordLogin = async event => {
    event.preventDefault();
    if (!email.trim() || !password) return;
    setError('');
    setBusy(true);
    try {
      const result = await signInWithPassword(email, password);
      if (result?.user) onSuccess(result.user);
    } catch (err) {
      setError(err.message || 'Login gagal.');
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = () => { window.susuDesktop?.auth.cancelCallback(); };

  return <div className="login-screen">
    <aside className="login-hero">
      <div className="hero-orb orb-a" aria-hidden="true" />
      <div className="hero-orb orb-b" aria-hidden="true" />
      <div className="hero-grid" aria-hidden="true" />

      <div className="hero-brand">
        <span className="hero-logo"><Milk size={22} /></span>
        <div><strong>Susu Siblek</strong><span>ADMIN PANEL</span></div>
      </div>

      <div className="hero-body">
        <h2>Penjualan UMKM, <em>tercatat rapi</em> setiap hari.</h2>
        <p>Input hasil penjualan, pantau pendapatan, dan kelola produk dalam satu aplikasi yang sederhana.</p>

        <ul className="hero-features">
          {FEATURES.map(({ icon: Icon, title, text }) => <li key={title}>
            <span className="hero-feature-icon"><Icon size={17} /></span>
            <div><b>{title}</b><small>{text}</small></div>
          </li>)}
        </ul>
      </div>

      <div className="hero-preview" aria-hidden="true">
        <span className="preview-tag">Contoh tampilan</span>
        <div className="preview-head">
          <small>Pendapatan minggu ini</small>
          <b className="preview-skeleton" />
        </div>
        <div className="preview-bars">
          {PREVIEW_BARS.map((h, i) => <i key={i} style={{ '--h': `${h}%`, '--d': `${i * 90}ms` }} />)}
        </div>
        <div className="preview-split"><span><i className="dot cash" />Cash</span><span><i className="dot qris" />QRIS</span></div>
      </div>
    </aside>

    <main className="login-panel">
      <button type="button" className="login-theme" onClick={() => setTheme(t => t === 'dark' ? 'light' : 'dark')}
        aria-label={theme === 'dark' ? 'Ganti ke tema terang' : 'Ganti ke tema gelap'} title={theme === 'dark' ? 'Tema terang' : 'Tema gelap'}>
        {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
      </button>

      <div className="login-card">
        <div className="login-mobile-brand"><span className="hero-logo"><Milk size={20} /></span><strong>Susu Siblek</strong></div>

        <div className="login-heading">
          <span className="login-kicker">Selamat datang</span>
          <h1>Masuk ke dashboard</h1>
          <p>Masuk dengan email dan kata sandi, atau dengan akun Google. Proses autentikasi dan sesi dikelola oleh Supabase.</p>
        </div>

        {error && <div className="form-alert" role="alert"><AlertCircle size={16} /> <span>{error}</span></div>}

        <form className="login-form" onSubmit={handlePasswordLogin}>
          <label className="field"><span>Email</span>
            <input type="email" autoComplete="username" value={email} onChange={event => setEmail(event.target.value)} placeholder="nama@email.com" disabled={busy || Boolean(configError)} />
          </label>
          <label className="field"><span>Kata sandi</span>
            <input type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} placeholder="Kata sandi" disabled={busy || Boolean(configError)} />
          </label>
          <button type="submit" className="login-submit" disabled={busy || Boolean(configError) || !email.trim() || !password}>
            {busy ? <Loader2 size={18} className="spin" /> : null}<span>Masuk</span>
          </button>
        </form>

        <div className="login-divider"><span>atau</span></div>

        <button className="login-google" onClick={handleLogin} disabled={busy || Boolean(configError)} aria-busy={busy}>
          {busy ? <Loader2 size={20} className="spin" /> : <GoogleMark />}
          <span>{busy ? (hasBridge ? 'Menunggu login di browser…' : 'Menghubungkan ke Google…') : 'Masuk dengan Google'}</span>
        </button>
        {busy && hasBridge && <>
          <p className="login-wait">Selesaikan pemilihan akun di browser yang terbuka. Aplikasi akan menerima sesi dari Supabase setelah proses selesai.</p>
          <button className="login-cancel" onClick={handleCancel}>Batalkan</button>
        </>}

        <div className="login-note"><ShieldCheck size={16} /><span>Autentikasi dikelola oleh Supabase. Aplikasi tidak menyimpan kata sandi Anda.</span></div>
      </div>

      <footer className="login-footer">© {new Date().getFullYear()} Susu Siblek</footer>
    </main>
  </div>;
}
