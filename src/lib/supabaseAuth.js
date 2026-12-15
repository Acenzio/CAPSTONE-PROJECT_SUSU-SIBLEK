import { supabase, supabaseConfigReady } from './supabase.js';

function getUserDisplay(user) {
  if (!user) return null;
  const metadata = user.user_metadata || {};
  return {
    id: user.id,
    email: user.email || '',
    name: metadata.full_name || metadata.name || user.email || 'Pengguna',
    avatar: metadata.avatar_url || metadata.picture || '',
  };
}

export async function signInWithGoogle() {
  if (!supabaseConfigReady || !supabase) {
    throw new Error('Konfigurasi Supabase belum lengkap. Periksa VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY.');
  }

  // Electron opens the OAuth page in the system browser and receives the
  // Supabase PKCE callback through a temporary localhost listener.
  if (window.susuDesktop?.auth) {
    const callback = await window.susuDesktop.auth.startCallback();
    if (!callback?.ok || !callback.redirectUrl) {
      throw new Error(callback?.error || 'Tidak dapat menyiapkan callback login.');
    }

    // Start waiting before opening the browser so cancellation cannot race
    // with the callback arriving.
    const callbackPromise = window.susuDesktop.auth.waitCallback();
    try {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: callback.redirectUrl,
          skipBrowserRedirect: true,
          queryParams: { prompt: 'select_account' },
        },
      });

      if (error) throw error;
      if (!data?.url) throw new Error('Supabase tidak mengembalikan URL login.');

      const opened = await window.susuDesktop.auth.openExternal(data.url);
      if (!opened?.ok) throw new Error(opened?.error || 'Browser tidak dapat dibuka.');

      const result = await callbackPromise;
      if (result?.cancelled) return { ok: false, cancelled: true };
      if (result?.error) throw new Error(result.error);
      if (!result?.code) throw new Error('Kode autentikasi Supabase tidak ditemukan.');

      const { data: sessionData, error: exchangeError } = await supabase.auth.exchangeCodeForSession(result.code);
      if (exchangeError) throw exchangeError;
      if (!sessionData?.user) throw new Error('Login berhasil diproses, tetapi data pengguna tidak ditemukan.');
      return { ok: true, user: getUserDisplay(sessionData.user) };
    } catch (error) {
      window.susuDesktop.auth.cancelCallback();
      throw error;
    }
  }

  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${window.location.origin}${window.location.pathname}`,
      queryParams: { prompt: 'select_account' },
    },
  });
  if (error) throw error;
  return { ok: true, redirected: true };
}

// Login dengan email dan kata sandi (akun dibuat admin di Supabase > Authentication > Users).
export async function signInWithPassword(email, password) {
  if (!supabaseConfigReady || !supabase) {
    throw new Error('Konfigurasi Supabase belum lengkap. Periksa VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY.');
  }
  const { data, error } = await supabase.auth.signInWithPassword({ email: String(email).trim(), password });
  if (error) {
    if (/invalid login credentials/i.test(error.message)) throw new Error('Email atau kata sandi salah.');
    if (/email not confirmed/i.test(error.message)) throw new Error('Email belum dikonfirmasi. Minta admin mengaktifkan akun ini di Supabase.');
    throw error;
  }
  if (!data?.user) throw new Error('Login berhasil diproses, tetapi data pengguna tidak ditemukan.');
  return { ok: true, user: getUserDisplay(data.user) };
}

export { getUserDisplay };
