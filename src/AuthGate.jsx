import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Loader2, Milk } from 'lucide-react';
import Login from './components/Login.jsx';

const AuthContext = createContext({ user: null, logout: () => {}, switchAccount: async () => ({ ok: false }), cancelSwitch: () => {} });
export const useAuth = () => useContext(AuthContext);

export default function AuthGate({ children }) {
  const [checking, setChecking] = useState(true);
  const [user, setUser] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const session = window.susuDesktop
          ? await window.susuDesktop.auth.getSession()
          : await (await fetch('/auth/session')).json();
        if (session?.ok) setUser(session.user);
      } catch { /* dianggap belum login */ }
      finally { setChecking(false); }
    })();
  }, []);

  const logout = useCallback(async () => {
    try {
      if (window.susuDesktop) await window.susuDesktop.auth.logout();
      else await fetch('/auth/logout', { method: 'POST' });
    } finally { setUser(null); }
  }, []);

  // Ganti akun tanpa logout: buka pemilih akun Google; sesi lama tetap aktif sampai akun baru berhasil dipilih.
  const switchAccount = useCallback(async () => {
    if (!window.susuDesktop?.auth) {
      window.location.assign('/auth/login'); // mode web: pemilih akun Google, lalu kembali ke aplikasi
      return { ok: true, redirected: true };
    }
    try {
      const result = await window.susuDesktop.auth.login();
      if (result?.ok) { setUser(result.user); return { ok: true, user: result.user }; }
      if (result?.error === 'Login dibatalkan.') return { ok: false, cancelled: true };
      return { ok: false, error: result?.error || 'Gagal mengganti akun.' };
    } catch (err) {
      return { ok: false, error: err.message || 'Gagal mengganti akun.' };
    }
  }, []);

  const cancelSwitch = useCallback(() => { window.susuDesktop?.auth.cancel(); }, []);

  const value = useMemo(() => ({ user, logout, switchAccount, cancelSwitch }), [user, logout, switchAccount, cancelSwitch]);

  if (checking) return <div className="loading-screen"><div className="brand-mark large"><Milk size={25}/></div><strong>Susu Siblek Admin</strong><span><Loader2 size={14} className="spin" /> Memeriksa sesi...</span></div>;
  if (!user) return <Login onSuccess={setUser} />;
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
