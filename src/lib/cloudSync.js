// Sinkronisasi dua arah antara aplikasi dan Supabase.
// Aturan sederhana:
//  - Item dari Supabase ditandai syncStatus: 'synced'.
//  - Item buatan lokal yang belum terkirim ditandai 'local' (atau tanpa tanda) = "pending".
//  - Item 'synced' yang sudah tidak ada di Supabase berarti dihapus di sana -> ikut dihapus di aplikasi.
//  - Item pending TIDAK PERNAH dihapus otomatis; justru dikirim ke Supabase.
import { supabase } from './supabase.js';

export const TABLES = {
  reports: 'laporan_harian',
  products: 'menu_produk',
  employees: 'karyawan'
};

const isPending = item => item.syncStatus !== 'synced';
const client = () => {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi (.env).');
  return supabase;
};

// Baca semua baris. Lempar error kalau gagal (supaya pemanggil TIDAK menganggap "kosong").
export async function fetchRows(table) {
  const { data, error } = await client().from(table).select('*').order('created_at', { ascending: true });
  if (error) throw error;
  return data || [];
}

export const rowToItem = row => ({
  ...(row.data && typeof row.data === 'object' ? row.data : {}),
  id: row.id,
  syncStatus: 'synced'
});

// Gabungkan daftar lokal dengan daftar Supabase (hasil fetch yang SUKSES).
export function mergeLists(local = [], remote = [], { keepRemote = (r) => r } = {}) {
  const remoteMap = new Map(remote.map(item => [item.id, item]));
  const out = [];
  local.forEach(item => {
    const rem = remoteMap.get(item.id);
    if (rem) {
      remoteMap.delete(item.id);
      const localNewer = isPending(item) && Number(item.updatedAt || 0) > Number(rem.updatedAt || 0);
      out.push(localNewer ? item : keepRemote(rem, item));
    } else if (isPending(item)) {
      out.push(item);            // belum pernah terkirim -> pertahankan
    }
    // item 'synced' tapi tidak ada di Supabase -> sudah dihapus di sana -> dibuang
  });
  remoteMap.forEach(rem => out.push(rem));
  return out;
}

const toRow = (table, item) => {
  const payload = { id: String(item.id), data: { ...item, syncStatus: 'synced' } };
  if (table === TABLES.reports) payload.tanggal = item.tanggal;
  return payload;
};

export async function upsertItems(table, items) {
  if (!items.length) return;
  const { error } = await client().from(table).upsert(items.map(item => toRow(table, item)), { onConflict: 'id' });
  if (error) throw error;
}

export async function deleteItems(table, ids) {
  if (!ids.length) return;
  const { error } = await client().from(table).delete().in('id', ids.map(String));
  if (error) throw error;
}

export const sameContent = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const pendingOf = list => list.filter(isPending);
