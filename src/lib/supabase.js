import { createClient } from '@supabase/supabase-js';

const supabaseUrl = String(import.meta.env.VITE_SUPABASE_URL || '').trim();
// Supabase supports both the legacy anon key and the newer publishable key.
const supabaseKey = String(
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  ''
).trim();

export const supabaseConfigReady = Boolean(supabaseUrl && supabaseKey);
export const supabaseConfigMessage = !supabaseUrl
  ? 'VITE_SUPABASE_URL belum diatur.'
  : !supabaseKey
    ? 'VITE_SUPABASE_ANON_KEY atau VITE_SUPABASE_PUBLISHABLE_KEY belum diatur.'
    : '';

export const supabase = supabaseConfigReady
  ? createClient(supabaseUrl, supabaseKey, {
      auth: {
        flowType: 'pkce',
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
        storage: window.localStorage,
      },
    })
  : null;
