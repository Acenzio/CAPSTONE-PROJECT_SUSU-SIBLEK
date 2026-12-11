import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// Jika .env belum diisi, aplikasi tetap terbuka dan memakai data lokal.
// Permintaan ke Supabase akan gagal dan pesan kesalahannya ditampilkan, bukan layar kosong.
export const supabase = createClient(supabaseUrl || 'https://belum-diisi.invalid', supabaseAnonKey || 'belum-diisi');
