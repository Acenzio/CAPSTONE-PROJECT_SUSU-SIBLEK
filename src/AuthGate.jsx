import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Loader2, Milk } from 'lucide-react';
import Login from './components/Login.jsx';
import { supabase, supabaseConfigMessage } from './lib/supabase.js';
import { getUserDisplay, signInWithGoogle } from './lib/supabaseAuth.js';

const AuthContext = createContext({ user: null, logout: async () => {}, switchAccount: async () => ({ ok: false }), cancelSwitch: () => {} });
export const useAuth = () => useContext(AuthContext);

export default function AuthGate({ children }) {
  const [checking, setChecking] = useState(true);
  const [user, setUser] = useState(null);

  useEffect(() => {
    if (!supabase) {
      setChecking(false);
      return undefined;
    }

    let active = true;
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setUser(getUserDisplay(session?.user));
    });

    supabase.auth.getSession()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) console.error('Gagal memeriksa sesi Supabase:', error);
        setUser(getUserDisplay(data?.session?.user));
      })
      .catch(error => {
        if (active) console.error('Gagal memeriksa sesi Supabase:', error);
      })
      .finally(() => {
        if (active) setChecking(false);
      });

    return () => {
      active = false;
      authListener?.subscription?.unsubscribe();
    };
  }, []);

  const logout = useCallback(async () => {
    if (!supabase) {
      setUser(null);
      return;
    }
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    setUser(null);
  }, []);

  const switchAccount = useCallback(async () => {
    try {
      const result = await signInWithGoogle();
      if (result?.user) setUser(result.user);
      return result;
    } catch (error) {
      return { ok: false, error: error.message || 'Gagal mengganti akun.' };
    }
  }, []);

  const cancelSwitch = useCallback(() => {
    window.susuDesktop?.auth?.cancelCallback();
  }, []);

  const value = useMemo(() => ({ user, logout, switchAccount, cancelSwitch }), [user, logout, switchAccount, cancelSwitch]);

  if (checking) return <div className="loading-screen"><div className="brand-mark large"><Milk size={25}/></div><strong>Susu Siblek Admin</strong><span><Loader2 size={14} className="spin" /> Memeriksa sesi...</span></div>;
  if (!user) return <Login onSuccess={setUser} configError={supabaseConfigMessage} />;
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
