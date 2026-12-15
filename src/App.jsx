import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle, AlertTriangle, CalendarDays, Check, CheckCircle2,
  ChevronLeft, ChevronRight, ChevronsUpDown, ClipboardList,
  Download, FileSpreadsheet,
  LayoutDashboard, Milk, Plus, ShieldCheck,
  Wifi, WifiOff, X, Pencil, Trash2, Monitor,
  Users, UserPlus, UserCheck, UserX, Package
} from 'lucide-react';
import Dashboard from './components/Dashboard.jsx';
import ProfilePopoverPanel from './components/ProfilePopoverPanel.jsx';
import { useAuth } from './AuthGate.jsx';
import {
  compactRupiah, createReportId, dateISO, downloadCsv, formatDate,
  getTotals, getProductSalesLines, normalizeReport, reportMatchesEmployee, rupiah
} from './lib/data';
import {
  TABLES, fetchRows, rowToItem, mergeLists, upsertItems, deleteItems, pendingOf, sameContent
} from './lib/cloudSync';

// Baris tabel laporan_harian (id, tanggal, data) -> laporan yang dipakai aplikasi
const mapReportRow = row => ({
  ...normalizeReport({ ...rowToItem(row), id: row.id, tanggal: row.data?.tanggal || row.tanggal }),
  syncStatus: 'synced'
});
const mapProductRow = row => { const item = rowToItem(row); return { ...item, active: item.active !== false }; };

// Tandai item yang barusan terkirim sebagai 'synced' (hanya jika isinya belum berubah lagi).
const markSynced = (state, key, sent) => ({
  ...state,
  [key]: (state[key] || []).map(item => {
    const match = sent.find(s => s.id === item.id);
    return match && Number(item.updatedAt || 0) === Number(match.updatedAt || 0) ? { ...item, syncStatus: 'synced' } : item;
  })
});

const NAV = [
  { id: 'dashboard', label: 'Beranda', icon: LayoutDashboard },
  { id: 'reports', label: 'Laporan', icon: ClipboardList },
  { id: 'settings', label: 'Produk dan Karyawan', icon: Monitor }
];

const DEFAULT_PRODUCTS = [
  { id: 'susu', name: 'Susu Siblek', unit: 'gelas', price: 10000 },
  { id: 'roti', name: 'Roti', unit: 'buah', price: 5000, active: true }
].map(product => ({ ...product, active: product.active !== false, syncStatus: 'synced' }));


const preserveLocalReportDetails = (remoteReport, localReport) => {
  if (!localReport) return remoteReport;
  const merged = { ...localReport, ...remoteReport };
  ['productSales', 'employeeIds', 'employeeNames'].forEach(key => {
    const remoteHasNoDetails = !Object.prototype.hasOwnProperty.call(remoteReport, key)
      || (Array.isArray(remoteReport[key]) && remoteReport[key].length === 0);
    const localHasDetails = Object.prototype.hasOwnProperty.call(localReport, key)
      && (!Array.isArray(localReport[key]) || localReport[key].length > 0);
    if (remoteHasNoDetails && localHasDetails) merged[key] = localReport[key];
  });
  return merged;
};

const emptyReport = (date = dateISO()) => ({
  id: createReportId(), tanggal: date,
  susuCashQty: 0, susuCashPrice: 10000,
  susuQrisQty: 0, susuQrisPrice: 10000,
  rotiCashQty: 0, rotiCashPrice: 5000,
  rotiQrisQty: 0, rotiQrisPrice: 5000,
  stokAwalSusu: 0, sisaSusu: 0, catatan: '',
  createdAt: Date.now(), updatedAt: Date.now(), source: 'windows', syncStatus: 'local'
});

function IconBox({ icon: Icon, tone = 'blue' }) {
  return <div className={`icon-box ${tone}`}><Icon size={19} strokeWidth={2} /></div>;
}
function Pill({ children, tone = 'gray' }) {
  return <span className={`pill ${tone}`}>{children}</span>;
}
function SectionHeading({ eyebrow, title, description, action }) {
  return <div className="section-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1>{description && <p>{description}</p>}</div>{action}</div>;
}
function EmptyState({ icon: Icon = ClipboardList, title, text }) {
  return <div className="empty-state"><div className="empty-icon"><Icon size={24}/></div><strong>{title}</strong><p>{text}</p></div>;
}
function Modal({ title, subtitle, onClose, children, wide = false }) {
  return <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}><div className={`modal ${wide ? 'wide' : ''}`}><div className="modal-head"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div><button className="icon-button" onClick={onClose}><X size={18}/></button></div>{children}</div></div>;
}

function normalizeDecimalInput(raw) {
  const cleaned = String(raw ?? '').replace(/,/g, '.').replace(/[^\d.]/g, '');
  const dotIndex = cleaned.indexOf('.');
  const singleDot = dotIndex === -1
    ? cleaned
    : `${cleaned.slice(0, dotIndex + 1)}${cleaned.slice(dotIndex + 1).replace(/\./g, '')}`;
  const withLeadingZero = singleDot.startsWith('.') ? `0${singleDot}` : singleDot;
  return withLeadingZero.replace(/^0+(?=\d)/, '');
}

function ReportField({ label, field, value, onChange, type = 'number', suffix, min = 0, step = '1' }) {
  const isNumber = type === 'number';
  const handleFocus = event => {
    if (isNumber) event.target.select();
  };
  const handleMouseUp = event => {
    if (isNumber && event.target.value === '0') event.target.select();
  };
  const handleBlur = () => {
    if (!isNumber) return;
    if (value === '' || value === null || value === undefined || value === '0.') {
      onChange(field, 0);
      return;
    }
    const parsed = Number(value);
    onChange(field, Number.isFinite(parsed) ? parsed : 0);
  };
  const handleChange = event => {
    const raw = event.target.value;
    onChange(field, isNumber ? normalizeDecimalInput(raw) : raw);
  };
  return <label className="field"><span>{label}</span><div className="input-wrap"><input type={isNumber ? 'text' : type} min={isNumber ? undefined : min} step={isNumber ? undefined : step} inputMode={isNumber ? 'decimal' : undefined} value={value ?? ''} onFocus={handleFocus} onMouseUp={handleMouseUp} onBlur={handleBlur} onChange={handleChange} /></div>{suffix && <small>{suffix}</small>}</label>;
}

function seedProductSales(initial = {}, products = []) {
  const saved = Array.isArray(initial.productSales) ? initial.productSales : [];
  const configured = (products || []).filter(product =>
    product.active !== false || saved.some(line => line.productId === product.id)
  );
  const configuredIds = new Set(configured.map(product => product.id));
  const currentLines = configured.map(product => {
    const previous = saved.find(line => line.productId === product.id);
    if (previous) return {
      ...previous,
      productId: product.id,
      productName: previous.productName || product.name,
      unit: previous.unit || product.unit,
      price: Number(previous.price ?? product.price ?? 0),
      cashQty: Number(previous.cashQty || 0),
      qrisQty: Number(previous.qrisQty || 0)
    };
    const milk = product.id === 'susu';
    const bread = product.id === 'roti';
    return {
      productId: product.id,
      productName: product.name,
      unit: product.unit || 'unit',
      price: Number(milk ? initial.susuCashPrice ?? product.price : bread ? initial.rotiCashPrice ?? product.price : product.price || 0),
      cashQty: Number(milk ? initial.susuCashQty || 0 : bread ? initial.rotiCashQty || 0 : 0),
      qrisQty: Number(milk ? initial.susuQrisQty || 0 : bread ? initial.rotiQrisQty || 0 : 0)
    };
  });
  const removedProductSnapshots = saved
    .filter(line => !configuredIds.has(line.productId))
    .map(line => ({
      ...line,
      productName: line.productName || 'Produk yang sudah dihapus',
      unit: line.unit || 'unit',
      price: Number(line.price || 0),
      cashQty: Number(line.cashQty || 0),
      qrisQty: Number(line.qrisQty || 0)
    }));
  const hasSavedProductSales = saved.length > 0;
  const legacySnapshots = hasSavedProductSales ? [] : [
    { productId: 'susu', productName: 'Susu Siblek', unit: 'gelas', price: Number(initial.susuCashPrice ?? initial.susuQrisPrice ?? 10000), cashQty: Number(initial.susuCashQty || 0), qrisQty: Number(initial.susuQrisQty || 0) },
    { productId: 'roti', productName: 'Roti', unit: 'buah', price: Number(initial.rotiCashPrice ?? initial.rotiQrisPrice ?? 5000), cashQty: Number(initial.rotiCashQty || 0), qrisQty: Number(initial.rotiQrisQty || 0) }
  ].filter(line => !configuredIds.has(line.productId) && (line.cashQty > 0 || line.qrisQty > 0));
  return [...currentLines, ...removedProductSnapshots, ...legacySnapshots];
}

function ReportForm({ initial, products, employees = [], isEditing = false, onCancel, onSave }) {
  const [form, setForm] = useState(() => ({ ...emptyReport(), ...initial }));
  const [productSales, setProductSales] = useState(() => seedProductSales(initial, products || DEFAULT_PRODUCTS));
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState(() => {
    if (Array.isArray(initial.employeeIds)) return initial.employeeIds;
    return employees.filter(employee => (initial.employeeNames || []).includes(employee.name)).map(employee => employee.id);
  });
  const set = (key, value) => setForm(prev => ({ ...prev, [key]: value }));
  const field = (label, name, options = {}) => <ReportField label={label} field={name} value={form[name]} onChange={set} {...options} />;
  const employeeOptions = employees;
  const selectedEmployees = employees.filter(employee => selectedEmployeeIds.includes(employee.id));
  const toggleEmployee = id => setSelectedEmployeeIds(prev => prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]);
  const updateSale = (productId, key, value) => {
    const wholeNumber = value === '' ? '' : String(Math.max(0, Math.trunc(Number(value) || 0)));
    setProductSales(previous => previous.map(line => line.productId === productId ? { ...line, [key]: wholeNumber } : line));
  };
  const validStock = Number(form.stokAwalSusu) >= Number(form.sisaSusu);
  const canCreateWithoutEmployee = isEditing || employeeOptions.length > 0;
  const productRevenue = productSales.reduce((sum, line) => sum + (Number(line.cashQty || 0) + Number(line.qrisQty || 0)) * Number(line.price || 0), 0);
  const rsuRevenue = form.susuRsuMode === 'NOMINAL' ? Number(form.susuRsuNominal || 0) : Number(form.susuRsuQty || 0) * Number(form.susuRsuPrice || 10000);

  return <form onSubmit={event => {
    event.preventDefault();
    if (!validStock || !canCreateWithoutEmployee) return;
    const sales = productSales.map(line => ({
      ...line,
      productName: line.productName || 'Produk',
      unit: line.unit || 'unit',
      price: Number(line.price || 0),
      cashQty: Number(line.cashQty || 0),
      qrisQty: Number(line.qrisQty || 0)
    }));
    const milk = sales.find(line => line.productId === 'susu');
    const bread = sales.find(line => line.productId === 'roti');
    onSave({
      ...form,
      productSales: sales,
      employeeIds: selectedEmployeeIds,
      // Keep names from deleted employees on historical reports when editing them.
      employeeNames: [
        ...selectedEmployees.map(employee => employee.name),
        ...(initial.employeeNames || []).filter((name, index) => {
          const historicalId = initial.employeeIds?.[index];
          if (historicalId) return !employees.some(employee => employee.id === historicalId);
          return !employees.some(employee => employee.name.trim().toLocaleLowerCase('id-ID') === String(name || '').trim().toLocaleLowerCase('id-ID'));
        })
      ],
      susuCashQty: milk?.cashQty || 0,
      susuCashPrice: milk?.price ?? Number(form.susuCashPrice ?? 10000),
      susuQrisQty: milk?.qrisQty || 0,
      susuQrisPrice: milk?.price ?? Number(form.susuQrisPrice ?? 10000),
      rotiCashQty: bread?.cashQty || 0,
      rotiCashPrice: bread?.price ?? Number(form.rotiCashPrice ?? 5000),
      rotiQrisQty: bread?.qrisQty || 0,
      rotiQrisPrice: bread?.price ?? Number(form.rotiQrisPrice ?? 5000),
      stokAwalSusu: Number(form.stokAwalSusu || 0),
      sisaSusu: Number(form.sisaSusu || 0),
      updatedAt: Date.now()
    });
  }}>
    <div className="form-grid">
      <div className="form-section-title">Informasi laporan</div>
      {field('Tanggal laporan', 'tanggal', { type: 'date' })}
      <div className="field"><span>Perkiraan pendapatan</span><div className="static-value">{rupiah(productRevenue + rsuRevenue)}</div><small>Otomatis dihitung dari jumlah dan harga produk.</small></div>

      <div className="form-section-title">Karyawan bertugas</div>
      <div className="employee-picker full">
        {employeeOptions.length ? <>
          <div className="employee-picker-head"><span>Pilih karyawan yang bertugas pada laporan ini.</span><span className="employee-count">{selectedEmployees.length} dipilih</span></div>
          <div className="employee-choice-grid">
            {employeeOptions.map(employee => <label className={`employee-choice ${selectedEmployeeIds.includes(employee.id) ? 'selected' : ''}`} key={employee.id}>
              <input type="checkbox" checked={selectedEmployeeIds.includes(employee.id)} onChange={() => toggleEmployee(employee.id)} />
              <span className="employee-choice-avatar">{employee.name.trim().charAt(0).toUpperCase()}</span>
              <span className="employee-choice-name">{employee.name}</span>
            </label>)}
          </div>
        </> : <div className="employee-empty"><Users size={18}/><span>Belum ada karyawan. Tambahkan karyawan melalui bagian Produk dan Karyawan.</span></div>}
      </div>

      <div className="form-section-title">Produk terjual</div>
      <div className="product-sale-list full">
        {productSales.map(line => <div className="product-sale-card" key={line.productId}>
          <div className="product-sale-heading"><div><strong>{line.productName}</strong><small>{rupiah(line.price)} / {line.unit}</small></div><span className="product-sale-subtotal">{rupiah((Number(line.cashQty || 0) + Number(line.qrisQty || 0)) * Number(line.price || 0))}</span></div>
          <div className="product-sale-inputs">
            <label className="field"><span>Cash ({line.unit})</span><input type="number" min="0" step="1" inputMode="numeric" value={line.cashQty ?? ''} onChange={event => updateSale(line.productId, 'cashQty', event.target.value)}/></label>
            <label className="field"><span>QRIS ({line.unit})</span><input type="number" min="0" step="1" inputMode="numeric" value={line.qrisQty ?? ''} onChange={event => updateSale(line.productId, 'qrisQty', event.target.value)}/></label>
          </div>
        </div>)}
        {!productSales.length && <EmptyState icon={Package} title="Belum ada produk" text="Tambahkan produk terlebih dahulu melalui menu Produk dan Karyawan."/>}
      </div>

      <div className="form-section-title">Stok susu harian</div>
      {field('Stok awal susu', 'stokAwalSusu', { step: '0.1', suffix: 'liter' })}
      {field('Sisa susu', 'sisaSusu', { step: '0.1', suffix: 'liter' })}
      <label className="field full"><span>Catatan (opsional)</span><textarea rows="2" value={form.catatan || ''} onChange={event => set('catatan', event.target.value)} placeholder="Tambahkan catatan bila diperlukan"/></label>
    </div>
    {!validStock && <div className="form-alert"><AlertCircle size={16}/> Sisa susu tidak boleh lebih besar daripada stok awal.</div>}
    {!canCreateWithoutEmployee && <div className="form-alert"><AlertCircle size={16}/> Tambahkan minimal satu karyawan terlebih dahulu sebelum membuat laporan baru.</div>}
    <div className="modal-actions"><button type="button" className="btn btn-ghost" onClick={onCancel}>Batal</button><button className="btn btn-primary" type="submit" disabled={!validStock || !canCreateWithoutEmployee}><Check size={16}/> Simpan laporan</button></div>
  </form>;
}

function App() {
  const { user: authUser, logout, switchAccount, cancelSwitch } = useAuth();
  const [data, setData] = useState({ reports: [], products: DEFAULT_PRODUCTS, employees: [], demo: false });
  const [page, setPage] = useState('dashboard');
  const [calendarMonth, setCalendarMonth] = useState(() => dateISO().slice(0, 7));
  const [selectedReportDate, setSelectedReportDate] = useState(null);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(null);
  const [stockPopup, setStockPopup] = useState(null);
  const [toast, setToast] = useState('');
  const [config, setConfig] = useState({ baseUrl: '', token: '' });
  const [connection, setConnection] = useState('not-configured');
  const [busy, setBusy] = useState(false);
  const [themeMode, setThemeMode] = useState(() => localStorage.getItem('sususiblek-theme') === 'dark' ? 'dark' : 'light');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', themeMode);
    localStorage.setItem('sususiblek-theme', themeMode);
  }, [themeMode]);

  useEffect(() => {
    (async () => {
      try {
        if (window.susuDesktop) {
          const [saved, savedConfig] = await Promise.all([window.susuDesktop.loadData(), window.susuDesktop.getConfig()]);
          const migratedReports = (Array.isArray(saved.reports) ? saved.reports : []).map(report => ({
            ...report,
            id: report.id || report.reportId || `legacy-${report.tanggal || report.date || 'tanpa-tanggal'}`
          }));
          const loadedProducts = Array.isArray(saved.products) ? saved.products.map(product => ({ ...product, active: product.active !== false })) : DEFAULT_PRODUCTS;
          const storedEmployees = Array.isArray(saved.employees) ? saved.employees : [];
          const hadLegacyEmployeeStatus = storedEmployees.some(employee => Object.prototype.hasOwnProperty.call(employee, 'active'));
          const loadedEmployees = storedEmployees.map(employee => Object.fromEntries(Object.entries(employee).filter(([key]) => key !== 'active')));
          const loadedData = { ...saved, reports: migratedReports, products: loadedProducts, employees: loadedEmployees };
          setData(loadedData);
          setConfig(savedConfig);
          if (migratedReports.some((report, index) => report.id !== (saved.reports || [])[index]?.id) || !Array.isArray(saved.products) || !Array.isArray(saved.employees) || hadLegacyEmployeeStatus) {
            await window.susuDesktop.saveData(loadedData);
          }
          setConnection(savedConfig.baseUrl ? 'disconnected' : 'not-configured');
        } else {
          setData({ reports: [], products: DEFAULT_PRODUCTS, employees: [], demo: false });
        }
      } catch (error) {
        showToast(error.message || 'Gagal membuka data aplikasi.');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // Cek stok botol menipis/kritis saat aplikasi selesai dimuat
  useEffect(() => {
    if (loading) return;
    const savedStock = localStorage.getItem('sususiblek-bottle-stock');
    const currentStock = savedStock !== null ? Number(savedStock) : 95;
    if (currentStock < 100) {
      setStockPopup({
        stock: currentStock,
        isCritical: currentStock < 50,
        estDays: (currentStock / 20.5).toFixed(1)
      });
    }
  }, [loading]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 3400);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!config.baseUrl || !window.susuDesktop || loading) return;
    let active = true;
    const refresh = async () => {
      try {
        const result = await window.susuDesktop.pullReports(config, '2000-01-01', '2099-12-31');
        const incoming = Array.isArray(result) ? result : (result.records || result.data || []);
        if (!active || !incoming.length) return;
        setData(previous => {
          const map = new Map((previous.reports || []).filter(report => report.source !== 'demo').map(report => [report.id, report]));
          incoming.map(normalizeReport).forEach(report => {
            const local = map.get(report.id);
            if (local && local.syncStatus !== 'synced' && Number(local.updatedAt || 0) > Number(report.updatedAt || 0)) return;
            map.set(report.id, preserveLocalReportDetails(report, local));
          });
          const next = { ...previous, reports: [...map.values()].sort((a, b) => b.tanggal.localeCompare(a.tanggal)), demo: false };
          window.susuDesktop.saveData(next).catch(() => {});
          return next;
        });
        if (active) setConnection('connected');
      } catch {
        if (active) setConnection('disconnected');
      }
    };
    refresh();
    const timer = setInterval(refresh, 15000);
    return () => { active = false; clearInterval(timer); };
  }, [config.baseUrl, config.token, loading]);

  const showToast = message => setToast(message);
  const dataRef = useRef(data);
  dataRef.current = data;
  const busyRef = useRef(0);          // > 0 = sedang menyimpan, pembaruan otomatis ditunda
  const warnedRef = useRef(false);
  const persist = async next => {
    dataRef.current = next;
    setData(next);
    if (window.susuDesktop) await window.susuDesktop.saveData(next);
  };
  // Ubah data berdasarkan keadaan TERBARU (aman walau ada pembaruan otomatis di tengah jalan).
  const commit = async updater => persist(updater(dataRef.current));

  // ---- Sinkron dua arah dengan Supabase: laporan, produk/menu, karyawan ----
  const syncNow = async () => {
    if (busyRef.current > 0) return;
    busyRef.current++;
    try {
      const remote = {};
      let failure = null;
      for (const key of ['reports', 'products', 'employees']) {
        try {
          const rows = await fetchRows(TABLES[key]);
          remote[key] = rows.map(key === 'reports' ? mapReportRow : key === 'products' ? mapProductRow : rowToItem);
        } catch (error) { failure = failure || error; }   // gagal baca = JANGAN hapus apa pun
      }
      if (failure && !warnedRef.current) {
        warnedRef.current = true;
        showToast(`Sebagian data belum bisa dibaca dari Supabase (${failure.message}). Memakai data di komputer ini.`);
      }
      if (!failure) warnedRef.current = false;

      const applyMerge = state => {
        const next = { ...state };
        if (remote.reports) next.reports = mergeLists((state.reports || []).filter(r => r.source !== 'demo'), remote.reports, { keepRemote: (rem, loc) => preserveLocalReportDetails(rem, loc) });
        if (remote.products) next.products = mergeLists(state.products || [], remote.products);
        if (remote.employees) next.employees = mergeLists(state.employees || [], remote.employees);
        return ['reports', 'products', 'employees'].every(k => sameContent(next[k], state[k])) ? state : next;
      };
      const merged = applyMerge(dataRef.current);
      if (merged !== dataRef.current) await commit(applyMerge);

      // Kirim yang masih tertunda (dibuat saat offline / sebelum tersambung).
      for (const key of ['reports', 'products', 'employees']) {
        if (!remote[key]) continue;
        const toSend = pendingOf((dataRef.current[key] || []).filter(item => item.source !== 'demo'));
        if (!toSend.length) continue;
        try {
          await upsertItems(TABLES[key], toSend);
          await commit(state => markSynced(state, key, toSend));
        } catch (error) { /* dicoba lagi pada putaran berikutnya */ }
      }
    } finally {
      busyRef.current--;
    }
  };

  useEffect(() => {
    if (loading) return;
    syncNow();
    const timer = setInterval(syncNow, 8000);
    const onWake = () => syncNow();
    window.addEventListener('focus', onWake);
    window.addEventListener('online', onWake);
    return () => { clearInterval(timer); window.removeEventListener('focus', onWake); window.removeEventListener('online', onWake); };
  }, [loading]);

  const reports = useMemo(() => [...(data.reports || [])].sort((a, b) => b.tanggal.localeCompare(a.tanggal) || Number(b.createdAt || 0) - Number(a.createdAt || 0)), [data.reports]);
  const registeredEmployees = useMemo(() => data.employees || [], [data.employees]);
  const hasRegisteredEmployees = registeredEmployees.length > 0;
  const pending = reports.filter(report => report.syncStatus !== 'synced' && report.source !== 'demo').length;

  const updateReport = async record => {
    const editingId = modal?.originalId;
    const normalized = {
      ...record,
      id: editingId || record.id || createReportId(),
      source: record.source || 'windows',
      syncStatus: 'local',
      createdAt: record.createdAt || Date.now(),
      updatedAt: Date.now()
    };
    busyRef.current++;
    let message = 'Laporan berhasil disimpan di komputer ini.';
    try {
      await commit(state => {
        const list = (state.reports || []);
        const nextReports = editingId
          ? list.map(item => item.id === editingId ? normalized : item)
          : [normalized, ...list.filter(item => item.source !== 'demo')];
        return { ...state, reports: nextReports, demo: false };
      });
      try {
        await upsertItems(TABLES.reports, [normalized]);
        await commit(state => markSynced(state, 'reports', [normalized]));
        message = 'Laporan berhasil disimpan ke Supabase.';
      } catch (error) {
        message = `Tersimpan di komputer ini, belum terkirim ke Supabase: ${error.message}`;
      }
    } finally { busyRef.current--; }
    if (!editingId && selectedReportDate && selectedReportDate !== normalized.tanggal) {
      setSelectedReportDate(null);
    }
    if (normalized.tanggal) {
      setCalendarMonth(normalized.tanggal.slice(0, 7));
    }
    setModal(null);
    showToast(message);

    // Tampilkan pop-up peringatan jika stok botol saat ini masih menipis
    const savedStock = localStorage.getItem('sususiblek-bottle-stock');
    const currentStock = savedStock !== null ? Number(savedStock) : 95;
    if (!editingId && currentStock < 100) {
      setStockPopup({
        stock: currentStock,
        isCritical: currentStock < 50,
        estDays: (currentStock / 20.5).toFixed(1)
      });
    }
  };

  const deleteReport = async record => {
    if (!window.confirm(`Hapus laporan tanggal ${formatDate(record.tanggal)}? Data di Supabase juga ikut terhapus.`)) return;
    busyRef.current++;
    try {
      if (record.syncStatus === 'synced') {
        try { await deleteItems(TABLES.reports, [record.id]); }
        catch (error) { showToast(`Gagal menghapus di Supabase, laporan tidak dihapus: ${error.message}`); return; }
      }
      await commit(state => ({ ...state, reports: (state.reports || []).filter(report => report.id !== record.id), demo: false }));
      showToast('Laporan dihapus.');
    } finally { busyRef.current--; }
  };

  // Simpan seluruh daftar (produk atau karyawan): kirim perubahan + hapus yang dibuang ke Supabase.
  const saveList = async (key, next, okMessage) => {
    busyRef.current++;
    try {
      const prev = dataRef.current[key] || [];
      const nextIds = new Set(next.map(item => item.id));
      const removed = prev.filter(item => !nextIds.has(item.id));
      const removedRemote = removed.filter(item => item.syncStatus === 'synced').map(item => item.id);
      if (removedRemote.length) {
        try { await deleteItems(TABLES[key], removedRemote); }
        catch (error) {
          showToast(`Gagal menghapus di Supabase, perubahan dibatalkan: ${error.message}`);
          await commit(state => ({ ...state, [key]: [...(state[key] || [])] }));   // segarkan tampilan
          return;
        }
      }
      const prevMap = new Map(prev.map(item => [item.id, item]));
      const body = ({ syncStatus, updatedAt, ...rest }) => JSON.stringify(rest);
      const stamped = next.map(item => {
        const before = prevMap.get(item.id);
        return before && body(before) === body(item) ? before : { ...item, syncStatus: 'local', updatedAt: Date.now() };
      });
      await commit(state => ({ ...state, [key]: stamped }));
      const toSend = pendingOf(stamped);
      try {
        await upsertItems(TABLES[key], toSend);
        await commit(state => markSynced(state, key, toSend));
        showToast(`${okMessage} Tersimpan di Supabase.`);
      } catch (error) {
        showToast(`Tersimpan di komputer ini, belum terkirim ke Supabase: ${error.message}`);
      }
    } finally { busyRef.current--; }
  };

  const saveProducts = products => saveList('products', products, 'Daftar produk dan harga berhasil disimpan.');

  const saveEmployees = (employees, message = 'Daftar karyawan berhasil disimpan.') => saveList('employees', employees, message);

  const createNewReport = () => {
    const report = emptyReport();
    const products = data.products || DEFAULT_PRODUCTS;
    const milkPrice = Number(products.find(product => product.id === 'susu')?.price ?? 10000);
    const breadPrice = Number(products.find(product => product.id === 'roti')?.price ?? 5000);
    return {
      ...report,
      employeeIds: [],
      employeeNames: [],
      susuCashPrice: milkPrice,
      susuQrisPrice: milkPrice,
      rotiCashPrice: breadPrice,
      rotiQrisPrice: breadPrice
    };
  };

  const runConnectionTest = async () => {
    if (!config.baseUrl.trim()) { showToast('Isi URL backend terlebih dahulu.'); return; }
    setBusy(true);
    try {
      const result = await window.susuDesktop.testConnection(config);
      setConnection('connected');
      showToast(result.message || 'Koneksi berhasil.');
    } catch (error) {
      setConnection('disconnected');
      showToast(error.message || 'Tidak dapat terhubung ke backend.');
    } finally { setBusy(false); }
  };

  const saveConnection = async () => {
    const result = await window.susuDesktop?.saveConfig(config);
    setConnection(config.baseUrl ? 'disconnected' : 'not-configured');
    showToast(result?.warning || 'Pengaturan koneksi disimpan.');
  };

  const pushReports = async () => {
    if (!window.susuDesktop || !config.baseUrl) { showToast('Konfigurasi backend belum tersedia.'); return; }
    const unsynced = reports.filter(report => report.syncStatus !== 'synced' && report.source !== 'demo');
    if (!unsynced.length) { showToast('Tidak ada laporan lokal yang perlu dikirim.'); return; }
    setBusy(true);
    try {
      const result = await window.susuDesktop.pushReports(config, unsynced);
      const acceptedIds = new Set(result.synced_ids || result.syncedIds || unsynced.map(report => report.id));
      const nextReports = reports.map(report => acceptedIds.has(report.id) ? { ...report, syncStatus: 'synced' } : report);
      await persist({ ...data, reports: nextReports, demo: false });
      setConnection('connected');
      showToast(`${acceptedIds.size} laporan berhasil dikirim ke server.`);
    } catch (error) {
      setConnection('disconnected');
      showToast(error.message || 'Gagal mengirim data.');
    } finally { setBusy(false); }
  };

  const pullReports = async () => {
    if (!window.susuDesktop || !config.baseUrl) { showToast('Konfigurasi backend belum tersedia.'); return; }
    setBusy(true);
    try {
      const result = await window.susuDesktop.pullReports(config, '2000-01-01', '2099-12-31');
      const incoming = Array.isArray(result) ? result : (result.records || result.data || []);
      if (!incoming.length) { setConnection('connected'); showToast('Belum ada laporan di server.'); return; }
      const map = new Map(reports.filter(report => report.source !== 'demo').map(report => [report.id, report]));
      incoming.map(normalizeReport).forEach(report => map.set(report.id, preserveLocalReportDetails(report, map.get(report.id))));
      await persist({ ...data, reports: [...map.values()].sort((a, b) => b.tanggal.localeCompare(a.tanggal) || Number(b.createdAt || 0) - Number(a.createdAt || 0)), demo: false });
      setConnection('connected');
      showToast(`${incoming.length} laporan berhasil diambil dari server.`);
    } catch (error) {
      setConnection('disconnected');
      showToast(error.message || 'Gagal mengambil data.');
    } finally { setBusy(false); }
  };

  const resetDemo = async () => {
    if (!window.confirm('Hapus seluruh data contoh dari komputer ini? Tindakan ini tidak menghapus data di HP atau server.')) return;
    await persist({ ...data, reports: reports.filter(report => report.source !== 'demo'), demo: false });
    showToast('Data contoh sudah dihapus.');
  };

  const currentTitle = NAV.find(item => item.id === page)?.label || 'Ringkasan';
  const openNewReport = () => {
    if (!hasRegisteredEmployees) {
      setModal({
        type: 'require-employee',
      });
      return;
    }
    setModal({ type: 'report', initial: createNewReport() });
  };
  const openEditReport = report => setModal({ type: 'report', initial: report, originalId: report.id });

  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [switchingAccount, setSwitchingAccount] = useState(false);
  const profileMenuRef = useRef(null);
  const [uiPrefs, setUiPrefs] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('sususiblek-ui-prefs')) || {
        theme: 'light',
        fontScale: 'normal',
        density: 'comfortable',
        accountName: 'Admin UMKM',
        accountRole: 'Pengelola toko'
      };
    } catch {
      return {
        theme: 'light',
        fontScale: 'normal',
        density: 'comfortable',
        accountName: 'Admin UMKM',
        accountRole: 'Pengelola toko'
      };
    }
  });

  useEffect(() => {
    localStorage.setItem('sususiblek-ui-prefs', JSON.stringify(uiPrefs));
    document.documentElement.dataset.theme = uiPrefs.theme;
    document.documentElement.dataset.fontScale = uiPrefs.fontScale;
    document.documentElement.dataset.density = uiPrefs.density;
  }, [uiPrefs]);

  // Tutup popover saat klik di luar area profil atau menekan tombol Escape
  useEffect(() => {
    if (!profileMenuOpen) return;

    const handleClickOutside = e => {
      if (switchingAccount) return; // jangan tutup menu saat menunggu pilihan akun
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target)) {
        setProfileMenuOpen(false);
      }
    };

    const handleKeyDown = e => {
      if (e.key === 'Escape' && !switchingAccount) {
        setProfileMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [profileMenuOpen, switchingAccount]);

  const handleSwitchAccount = async () => {
    setSwitchingAccount(true);
    const result = await switchAccount();
    setSwitchingAccount(false);
    if (result?.redirected || result?.cancelled) return;
    if (result?.ok) { setProfileMenuOpen(false); setToast(`Akun diganti ke ${result.user.email}`); }
    else setToast(result?.error || 'Gagal mengganti akun.');
  };

  if (loading) return <div className="loading-screen"><div className="brand-mark large"><Milk size={25}/></div><strong>Susu Siblek Admin</strong><span>Menyiapkan dashboard...</span></div>;

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><Milk size={22}/></div><div><strong>Susu Siblek</strong><span>ADMIN DESKTOP</span></div></div>
      <div className="workspace-label">MENU UTAMA</div>
      <div className="nav-group">
        {NAV.map(item => {
          const Icon = item.icon;
          return <button key={item.id} className={`nav-item ${page === item.id ? 'active' : ''}`} onClick={() => setPage(item.id)}><Icon size={18}/><span>{item.label}</span></button>;
        })}
      </div>
      <div className="sidebar-bottom">
        <div ref={profileMenuRef} style={{ position: 'relative' }}>
          {profileMenuOpen && (
            <ProfilePopoverPanel
              reports={reports}
              theme={uiPrefs.theme}
              onChangeTheme={theme => setUiPrefs(p => ({ ...p, theme }))}
              fontScale={uiPrefs.fontScale}
              onChangeFontScale={fontScale => setUiPrefs(p => ({ ...p, fontScale }))}
              density={uiPrefs.density}
              onChangeDensity={density => setUiPrefs(p => ({ ...p, density }))}
              accountName={uiPrefs.accountName}
              accountRole={uiPrefs.accountRole}
              loginEmail={authUser?.email}
              onLogout={logout}
              onSwitchAccount={handleSwitchAccount}
              onCancelSwitch={cancelSwitch}
              switching={switchingAccount}
              onSaveAccount={({ name, role }) =>
                setUiPrefs(p => ({ ...p, accountName: name, accountRole: role }))
              }
            />
          )}
          <button
            type="button"
            className="user-profile user-profile-btn"
            onClick={() => setProfileMenuOpen(o => !o)}
            aria-expanded={profileMenuOpen}
            title="Buka menu pengaturan & profil"
          >
            <div className="avatar">{(uiPrefs.accountName || 'A').trim().charAt(0).toUpperCase()}</div>
            <div className="user-meta"><strong>{uiPrefs.accountName}</strong><span>{uiPrefs.accountRole}</span></div>
            <ChevronsUpDown size={15} className="user-chevron" />
          </button>
        </div>
      </div>
    </aside>

    <main className="main-area">
      <header className="topbar">
        <div className="breadcrumb"><span>Workspace</span><ChevronRight size={15}/><strong>{currentTitle}</strong></div>
        <div className="top-actions">
          <div className="today-chip"><CalendarDays size={15}/>{new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())}</div>
        </div>
      </header>
      <div className="content">
        {data.demo && <div className="demo-banner"><div><AlertCircle size={17}/><span><strong>Mode pratinjau:</strong> dashboard berisi data contoh, belum menerima data Android.</span></div><button onClick={resetDemo}>Hapus data contoh</button></div>}
        {page === 'dashboard' && <Dashboard
          reports={reports}
          hasEmployees={hasRegisteredEmployees}
          onAdd={openNewReport}
          onEdit={openEditReport}
          onNavigateEmployees={() => setPage('settings')}
          onNavigateReports={targetDate => {
            if (targetDate) setCalendarMonth(targetDate.slice(0, 7));
            setSelectedReportDate(targetDate);
            setPage('reports');
          }}
          themeMode={themeMode}
        />}
        {page === 'reports' && <SalesReportsPage
          reports={reports}
          employees={data.employees || []}
          calendarMonth={calendarMonth}
          setCalendarMonth={setCalendarMonth}
          selectedDate={selectedReportDate}
          setSelectedDate={setSelectedReportDate}
          onEdit={openEditReport}
          onDelete={deleteReport}
        />}
        {page === 'settings' && <SettingsPage
          products={data.products || DEFAULT_PRODUCTS}
          onSaveProducts={saveProducts}
          employees={data.employees || []}
          onSaveEmployees={saveEmployees}
        />}
      </div>
      <footer className="footer"><span>© 2026 Susu Siblek Admin</span><span><ShieldCheck size={13}/> Data tersimpan di perangkat ini</span></footer>
    </main>

    {modal?.type === 'report' && <Modal title={modal.originalId ? 'Ubah laporan penjualan' : 'Tambah laporan penjualan'} subtitle="Satu tanggal dapat memiliki lebih dari satu laporan." onClose={() => setModal(null)} wide><ReportForm initial={modal.initial} products={data.products || DEFAULT_PRODUCTS} employees={data.employees || []} isEditing={Boolean(modal.originalId)} onCancel={() => setModal(null)} onSave={updateReport}/></Modal>}
    {modal?.type === 'require-employee' && (
      <Modal
        title="Tambahkan karyawan terlebih dahulu"
        subtitle="Laporan penjualan belum dapat dibuat sebelum ada karyawan terdaftar."
        onClose={() => setModal(null)}
      >
        <div className="require-employee-box">
          <div className="require-employee-icon">
            <Users size={22} />
          </div>
          <div className="require-employee-copy">
            <strong>
              Belum ada karyawan yang ditambahkan
            </strong>
            <p>
              Silakan tambahkan minimal satu karyawan melalui menu Produk dan Karyawan terlebih dahulu sebelum menginput laporan penjualan.
            </p>
          </div>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={() => setModal(null)}>
            Tutup
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setModal(null);
              setPage('settings');
            }}
          >
            <UserPlus size={16} /> Tambah Karyawan
          </button>
        </div>
      </Modal>
    )}

    {stockPopup && (
      <Modal
        title={stockPopup.isCritical ? 'Peringatan Stok Botol Kritis!' : 'Peringatan Stok Botol Menipis'}
        subtitle="Segera lakukan restock kemasan botol agar operasional penjualan tidak terhambat."
        onClose={() => setStockPopup(null)}
      >
        <div
          className="require-employee-box"
          style={
            stockPopup.isCritical
              ? { background: 'rgba(239, 68, 68, 0.12)', borderColor: 'rgba(239, 68, 68, 0.4)' }
              : undefined
          }
        >
          <div
            className="require-employee-icon"
            style={
              stockPopup.isCritical
                ? { background: 'rgba(239, 68, 68, 0.2)', color: '#dc2626' }
                : undefined
            }
          >
            <AlertTriangle size={22} />
          </div>
          <div className="require-employee-copy">
            <strong>
              Sisa Stok Botol: {stockPopup.stock} botol ({stockPopup.isCritical ? 'KRITIS' : 'MENIPIS'})
            </strong>
            <p>
              Estimasi stok akan habis dalam ~{stockPopup.estDays} hari. Siapkan pemesanan ulang (restock) dalam 1–2 hari ke depan atau perbarui jumlah stok jika sudah restock.
            </p>
          </div>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={() => setStockPopup(null)}>
            Tutup
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setStockPopup(null);
              setProfileMenuOpen(true);
            }}
          >
            Update Stok Botol
          </button>
        </div>
      </Modal>
    )}

    {toast && <div className="toast"><CheckCircle2 size={17}/>{toast}</div>}
  </div>;
}

function ReportTable({ rows, onEdit, onDelete }) {
  if (!rows.length) return <EmptyState title="Belum ada laporan" text="Tidak ada laporan yang cocok dengan filter karyawan atau tanggal yang dipilih."/>;
  return <div className="table-scroll"><table className="data-table"><thead><tr><th>AKSI</th><th>TANGGAL</th><th>KARYAWAN</th><th>PRODUK TERJUAL</th><th>PENDAPATAN</th></tr></thead><tbody>{rows.map(report => {
    const totals = getTotals(report);
    const lines = getProductSalesLines(report).filter(line => line.quantity > 0 || line.revenue > 0);
    return <tr key={report.id || `${report.tanggal}-${report.createdAt || 0}`}>
      <td>
        <div className="row-actions" style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <button
            className="icon-button"
            title="Ubah laporan"
            onClick={() => onEdit?.(report)}
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '10px',
              background: 'rgba(59, 130, 246, 0.14)',
              border: '1px solid rgba(59, 130, 246, 0.35)',
              color: '#3b82f6',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <Pencil size={18}/>
          </button>
          {onDelete && (
            <button
              className="icon-button danger"
              title="Hapus laporan"
              onClick={() => onDelete(report)}
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                background: 'rgba(239, 68, 68, 0.14)',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                color: '#ef4444',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <Trash2 size={18}/>
            </button>
          )}
        </div>
      </td>
      <td><strong>{formatDate(report.tanggal)}</strong><small>{report.tanggal}{report.createdAt ? ` · ${new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' }).format(new Date(report.createdAt))}` : ''}</small></td>
      <td><span className="employee-table-names">{(report.employeeNames || []).join(', ') || '—'}</span></td>
      <td><span>{lines.length ? lines.map(line => `${line.productName} ${line.quantity} ${line.unit}`).join(' · ') : 'Belum ada penjualan'}</span><small>{lines.length} jenis produk</small></td>
      <td><strong className="amount">{rupiah(totals.total)}</strong><small>Cash {compactRupiah(totals.cash)} · QRIS {compactRupiah(totals.qris)}</small></td>
    </tr>;
  })}</tbody></table></div>;
}

function SalesReportsPage({ reports, employees = [], calendarMonth, setCalendarMonth, selectedDate, setSelectedDate, onEdit, onDelete }) {
  const [filterMode, setFilterMode] = useState(selectedDate ? 'date' : 'all'); // 'all' | 'month' | 'date' | 'range'
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [selectedEmployeeKey, setSelectedEmployeeKey] = useState('all');

  useEffect(() => {
    if (selectedDate) {
      setFilterMode('date');
      setStartDate('');
      setEndDate('');
    }
  }, [selectedDate]);

  const employeeFilterOptions = useMemo(() => {
    const list = [];
    const seen = new Set();
    employees.forEach(emp => {
      const clean = String(emp.name || '').trim();
      if (!clean) return;
      const key = clean.toLocaleLowerCase('id-ID');
      if (seen.has(key)) return;
      seen.add(key);
      list.push({ value: `emp:${emp.id}`, id: emp.id, name: clean });
    });
    reports.forEach(r => {
      (r.employeeNames || []).forEach(name => {
        const clean = String(name || '').trim();
        if (!clean) return;
        const key = clean.toLocaleLowerCase('id-ID');
        if (seen.has(key)) return;
        seen.add(key);
        list.push({ value: `name:${clean}`, id: '', name: clean });
      });
    });
    return list;
  }, [employees, reports]);

  const activeEmployee = useMemo(
    () => employeeFilterOptions.find(opt => opt.value === selectedEmployeeKey) || null,
    [employeeFilterOptions, selectedEmployeeKey]
  );

  const reportCounts = new Map();
  reports.forEach(report => {
    if (activeEmployee && !reportMatchesEmployee(report, activeEmployee)) return;
    reportCounts.set(report.tanggal, (reportCounts.get(report.tanggal) || 0) + 1);
  });

  const [year, monthNumber] = calendarMonth.split('-').map(Number);
  const monthDate = new Date(year, monthNumber - 1, 1);
  const monthLabel = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(monthDate);
  const firstWeekday = (monthDate.getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthNumber, 0).getDate();
  const calendarCells = [...Array.from({ length: firstWeekday }, () => null), ...Array.from({ length: daysInMonth }, (_, index) => index + 1)];
  while (calendarCells.length % 7 !== 0) calendarCells.push(null);

  const monthNames = Array.from({ length: 12 }, (_, idx) => ({
    value: idx + 1,
    label: new Intl.DateTimeFormat('id-ID', { month: 'long' }).format(new Date(2026, idx, 1))
  }));
  const currentYear = new Date().getFullYear();
  const reportYears = reports.map(r => Number((r.tanggal || '').slice(0, 4))).filter(Boolean);
  const minYear = Math.min(currentYear - 3, year - 2, ...reportYears);
  const maxYear = Math.max(currentYear + 3, year + 2, ...reportYears);
  const yearOptions = Array.from({ length: maxYear - minYear + 1 }, (_, i) => minYear + i);

  const handleMonthYearChange = (nextYear, nextMonth) => {
    const formatted = `${nextYear}-${String(nextMonth).padStart(2, '0')}`;
    setCalendarMonth(formatted);
    setSelectedDate(null);
    setStartDate('');
    setEndDate('');
    setFilterMode('month');
  };

  const shiftMonth = delta => {
    const next = new Date(year, monthNumber - 1 + delta, 1);
    handleMonthYearChange(next.getFullYear(), next.getMonth() + 1);
  };
  const selectToday = () => {
    const currentDate = dateISO();
    setCalendarMonth(currentDate.slice(0, 7));
    setSelectedDate(currentDate);
    setStartDate('');
    setEndDate('');
    setFilterMode('date');
  };
  const selectDay = date => {
    setSelectedDate(date);
    setStartDate('');
    setEndDate('');
    setFilterMode('date');
  };
  const selectCurrentMonth = () => {
    setSelectedDate(null);
    setStartDate('');
    setEndDate('');
    setFilterMode('month');
  };
  const selectAllDates = () => {
    setSelectedDate(null);
    setStartDate('');
    setEndDate('');
    setFilterMode('all');
  };
  const handleStartDateChange = value => {
    setStartDate(value);
    setSelectedDate(null);
    if (value && endDate && value > endDate) setEndDate(value);
    setFilterMode(value || endDate ? 'range' : 'all');
  };
  const handleEndDateChange = value => {
    setEndDate(value);
    setSelectedDate(null);
    if (value && startDate && value < startDate) setStartDate(value);
    setFilterMode(startDate || value ? 'range' : 'all');
  };

  const filtered = reports.filter(report => {
    if (activeEmployee && !reportMatchesEmployee(report, activeEmployee)) return false;
    if (filterMode === 'range' && (startDate || endDate)) {
      if (startDate && (report.tanggal || '') < startDate) return false;
      if (endDate && (report.tanggal || '') > endDate) return false;
      return true;
    }
    if (selectedDate) return report.tanggal === selectedDate;
    if (filterMode === 'month') return (report.tanggal || '').startsWith(calendarMonth);
    return true;
  });

  const total = filtered.reduce((sum, report) => sum + getTotals(report).total, 0);
  const cash = filtered.reduce((sum, report) => sum + getTotals(report).cash, 0);
  const qris = filtered.reduce((sum, report) => sum + getTotals(report).qris, 0);

  const empSlug = activeEmployee
    ? `-${activeEmployee.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`
    : '';
  const periodSlug = filterMode === 'range' && (startDate || endDate)
    ? `${startDate || 'awal'}-sd-${endDate || 'akhir'}`
    : selectedDate
      ? selectedDate
      : filterMode === 'month'
        ? calendarMonth
        : 'semua-tanggal';
  const exportName = `penjualan${empSlug}-${periodSlug}.csv`;

  const periodLabel = filterMode === 'range' && (startDate || endDate)
    ? `${startDate ? formatDate(startDate) : 'Awal'} s/d ${endDate ? formatDate(endDate) : 'Sekarang'}`
    : selectedDate
      ? formatDate(selectedDate)
      : filterMode === 'month'
        ? `Bulan ${monthLabel}`
        : 'Semua tanggal';
  const selectedLabel = activeEmployee ? `${activeEmployee.name} · ${periodLabel}` : periodLabel;

  return <>
    <SectionHeading eyebrow="DATA PENJUALAN" title="Penjualan" description="Filter berdasarkan karyawan dan tanggal atau rentang hari, lalu unduh laporan CSV yang rapi."/>
    <div className="report-calendar-layout">
      <section className="panel calendar-panel">
        <div className="calendar-header">
          <div>
            <span className="calendar-eyebrow">PILIH TANGGAL</span>
            <div style={{ display: 'flex', gap: '6px', alignItems: 'center', marginTop: '4px', flexWrap: 'wrap' }}>
              <select
                aria-label="Pilih bulan"
                value={monthNumber}
                onChange={e => handleMonthYearChange(year, Number(e.target.value))}
                style={{ fontSize: '15px', fontWeight: 600, padding: '4px 8px', borderRadius: '8px', border: '1px solid var(--line, #e5e7eb)', background: 'var(--bg, #f8f9f8)', color: 'inherit', cursor: 'pointer' }}
              >
                {monthNames.map(m => <option key={m.value} value={m.value} style={{ color: '#111827' }}>{m.label}</option>)}
              </select>
              <select
                aria-label="Pilih tahun"
                value={year}
                onChange={e => handleMonthYearChange(Number(e.target.value), monthNumber)}
                style={{ fontSize: '15px', fontWeight: 600, padding: '4px 8px', borderRadius: '8px', border: '1px solid var(--line, #e5e7eb)', background: 'var(--bg, #f8f9f8)', color: 'inherit', cursor: 'pointer' }}
              >
                {yearOptions.map(y => <option key={y} value={y} style={{ color: '#111827' }}>{y}</option>)}
              </select>
            </div>
          </div>
          <div className="calendar-controls">
            <button className="icon-button" title="Bulan sebelumnya" onClick={() => shiftMonth(-1)}><ChevronLeft size={17}/></button>
            <button className="icon-button" title="Bulan berikutnya" onClick={() => shiftMonth(1)}><ChevronRight size={17}/></button>
          </div>
        </div>
        <div className="calendar-weekdays">{['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map(day => <span key={day}>{day}</span>)}</div>
        <div className="calendar-grid">{calendarCells.map((day, index) => {
          if (!day) return <span className="calendar-empty" key={`empty-${index}`}/>;
          const date = `${calendarMonth}-${String(day).padStart(2, '0')}`;
          const count = reportCounts.get(date) || 0;
          const isSelected = filterMode === 'date' && selectedDate === date;
          const isInRange = filterMode === 'range' && startDate && endDate && date >= startDate && date <= endDate;
          const isToday = date === dateISO();
          return <button key={date} className={`calendar-day ${isSelected || isInRange ? 'selected' : ''} ${count ? 'has-reports' : ''} ${isToday ? 'today' : ''}`} onClick={() => selectDay(date)} title={count ? `${count} laporan pada ${formatDate(date)}` : `Lihat laporan ${formatDate(date)}`}><span>{day}</span>{count > 0 && <i>{count}</i>}</button>;
        })}</div>
        <div className="calendar-legend"><span><i className="legend-dot has"/> Ada laporan</span><span><i className="legend-dot today-dot"/> Hari ini</span></div>
        <div className="calendar-actions" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '6px' }}>
          <button style={{ padding: '0 8px' }} className={`btn ${filterMode === 'date' && selectedDate === dateISO() ? 'btn-primary' : 'btn-secondary'}`} onClick={selectToday}>Hari ini</button>
          <button style={{ padding: '0 8px' }} className={`btn ${filterMode === 'month' ? 'btn-primary' : 'btn-secondary'}`} onClick={selectCurrentMonth}>Bulan ini</button>
          <button style={{ padding: '0 8px' }} className={`btn ${filterMode === 'all' ? 'btn-primary' : 'btn-ghost'}`} onClick={selectAllDates}>Semua</button>
        </div>

        <div style={{ marginTop: '14px', paddingTop: '14px', borderTop: '1px solid var(--line, #e5e7eb)', display: 'grid', gap: '10px' }}>
          <span className="calendar-eyebrow">FILTER KARYAWAN & RENTANG HARI</span>
          <label className="field">
            <span>Karyawan</span>
            <select value={selectedEmployeeKey} onChange={e => setSelectedEmployeeKey(e.target.value)}>
              <option value="all">Semua karyawan</option>
              {employeeFilterOptions.map(emp => (
                <option key={emp.value} value={emp.value}>{emp.name}</option>
              ))}
            </select>
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <label className="field">
              <span>Dari tanggal</span>
              <input type="date" value={startDate} max={endDate || undefined} onChange={e => handleStartDateChange(e.target.value)} />
            </label>
            <label className="field">
              <span>Sampai tanggal</span>
              <input type="date" value={endDate} min={startDate || undefined} onChange={e => handleEndDateChange(e.target.value)} />
            </label>
          </div>
          {(selectedEmployeeKey !== 'all' || startDate || endDate) && (
            <button
              type="button"
              className="btn btn-ghost"
              style={{ width: '100%' }}
              onClick={() => {
                setSelectedEmployeeKey('all');
                setStartDate('');
                setEndDate('');
                setSelectedDate(null);
                setFilterMode('all');
              }}
            >
              Reset filter
            </button>
          )}
        </div>
      </section>

      <section className="panel calendar-results">
        <div className="calendar-results-head"><div><span className="calendar-eyebrow">HASIL LAPORAN</span><h2>{selectedLabel}</h2><p>{filtered.length} laporan ditemukan</p></div><div className="calendar-results-icon"><FileSpreadsheet size={19}/></div></div>
        <div className="report-summary-grid compact-summary">
          <div className="summary-card"><span>Total pendapatan</span><strong>{rupiah(total)}</strong></div>
          <div className="summary-card"><span>Cash</span><strong>{rupiah(cash)}</strong></div>
          <div className="summary-card"><span>QRIS</span><strong>{rupiah(qris)}</strong></div>
          <div className="summary-card"><span>Jumlah laporan</span><strong>{filtered.length}</strong></div>
        </div>
        <div className="calendar-report-list">
          <div className="panel-head">
            <div>
              <h2>Daftar laporan</h2>
              <p>{activeEmployee ? `Menampilkan laporan ${activeEmployee.name} (${periodLabel})` : `Menampilkan laporan (${periodLabel})`}</p>
            </div>
            <button className="btn btn-secondary" disabled={!filtered.length} onClick={() => downloadCsv(filtered, exportName)}><Download size={15}/> Ekspor CSV</button>
          </div>
          <ReportTable rows={filtered} onEdit={onEdit} onDelete={onDelete}/>
        </div>
      </section>
    </div>
  </>;
}

function ProductsManager({ products, onSave }) {
  const [items, setItems] = useState(() => products.map(product => ({ ...product, active: product.active !== false })));
  const [newProduct, setNewProduct] = useState({ name: '', unit: 'pcs', price: '' });
  const [showAddForm, setShowAddForm] = useState(false);
  useEffect(() => setItems(products.map(product => ({ ...product, active: product.active !== false }))), [products]);
  const update = (id, key, value) => setItems(previous => previous.map(product => product.id === id ? { ...product, [key]: key === 'price' ? Number(value || 0) : value } : product));
  const activeCount = items.filter(product => product.active !== false).length;
  const changed = JSON.stringify(items) !== JSON.stringify(products);
  const addProduct = () => {
    const name = newProduct.name.trim();
    const unit = newProduct.unit.trim() || 'unit';
    const price = Number(newProduct.price);
    if (!name || newProduct.price === '' || !Number.isFinite(price) || price < 0) return;
    if (items.some(product => product.name.trim().toLocaleLowerCase('id-ID') === name.toLocaleLowerCase('id-ID'))) {
      window.alert('Nama produk sudah terdaftar.');
      return;
    }
    const next = [...items, {
      id: `prd-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name, unit, price, active: true, createdAt: Date.now()
    }];
    setItems(next);
    onSave(next);
    setNewProduct({ name: '', unit: 'pcs', price: '' });
    setShowAddForm(false);
  };
  const deleteProduct = product => {
    if (!window.confirm(`Hapus produk "${product.name}" dari daftar produk? Rincian pada laporan lama tetap tersimpan.`)) return;
    const next = items.filter(item => item.id !== product.id);
    setItems(next);
    onSave(next);
  };
  return <section className="panel settings-panel product-manager-panel">
    <div className="settings-title"><div className="settings-icon"><Package size={20}/></div><div><h2>Produk dan harga</h2><p>Tambahkan, ubah harga, arsipkan, atau hapus produk yang digunakan pada laporan.</p></div></div>
    <div className="manager-caption"><span>{activeCount} produk aktif · {items.length} tersimpan</span><span>Harga baru berlaku untuk laporan berikutnya</span></div>
    <div className="product-manager-list">{items.map(product => <div className={`product-manager-row ${product.active === false ? 'inactive' : ''}`} key={product.id}>
      <div className="product-manager-row-head"><strong>{product.name}</strong><Pill tone={product.active === false ? 'gray' : 'green'}>{product.active === false ? 'Diarsipkan' : 'Aktif'}</Pill></div>
      <div className="product-manager-fields">
        <label className="field"><span>Nama produk</span><input value={product.name} onChange={event => update(product.id, 'name', event.target.value)}/></label>
        <label className="field"><span>Satuan</span><input value={product.unit || 'unit'} onChange={event => update(product.id, 'unit', event.target.value)}/></label>
        <label className="field"><span>Harga (Rp)</span><input type="number" min="0" step="500" value={product.price} onChange={event => update(product.id, 'price', event.target.value)}/></label>
      </div>
      <div className="product-manager-actions">
        <button type="button" className="btn btn-ghost" onClick={() => update(product.id, 'active', product.active === false)}>{product.active === false ? <UserCheck size={14}/> : <UserX size={14}/>} {product.active === false ? 'Aktifkan' : 'Arsipkan'}</button>
        <button type="button" className="btn btn-danger-ghost" onClick={() => deleteProduct(product)}><Trash2 size={14}/> Hapus</button>
      </div>
    </div>)}
    {!items.length && <EmptyState icon={Package} title="Belum ada produk" text="Tambahkan produk untuk mulai mengisi penjualan."/>}
    </div>
    <div className="settings-add-product">
      <button type="button" className="btn btn-secondary" onClick={() => setShowAddForm(value => !value)}><Plus size={15}/> Tambah produk</button>
      {showAddForm && <div className="quick-product-form">
        <div className="quick-product-head"><strong>Produk baru</strong><span>Produk langsung tersimpan dan tersedia pada laporan berikutnya.</span></div>
        <div className="quick-product-fields">
          <label className="field"><span>Nama produk</span><input value={newProduct.name} onChange={event => setNewProduct(previous => ({ ...previous, name: event.target.value }))} placeholder="Contoh: Roti cokelat"/></label>
          <label className="field"><span>Satuan</span><input value={newProduct.unit} onChange={event => setNewProduct(previous => ({ ...previous, unit: event.target.value }))} placeholder="pcs / gelas / botol"/></label>
          <label className="field"><span>Harga (Rp)</span><input type="number" min="0" step="500" value={newProduct.price} onChange={event => setNewProduct(previous => ({ ...previous, price: event.target.value }))} placeholder="0"/></label>
        </div>
        <div className="quick-product-actions"><button type="button" className="btn btn-ghost" onClick={() => setShowAddForm(false)}>Batal</button><button type="button" className="btn btn-primary" onClick={addProduct} disabled={!newProduct.name.trim() || newProduct.price === ''}><Plus size={14}/> Simpan produk</button></div>
      </div>}
    </div>
    <div className="settings-actions"><button type="button" className="btn btn-primary" disabled={!changed} onClick={() => onSave(items)}><Check size={16}/> Simpan perubahan produk</button></div>
  </section>;
}

function EmployeesManager({ employees, onSave }) {
  const [items, setItems] = useState(() => employees.map(employee => ({ ...employee })));
  const [name, setName] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editingName, setEditingName] = useState('');
  const [pendingDelete, setPendingDelete] = useState(null);
  useEffect(() => setItems(employees.map(employee => ({ ...employee }))), [employees]);
  const persist = (next, message) => { setItems(next); onSave(next, message); };

  const addEmployee = () => {
    const clean = name.trim();
    if (!clean) return;
    if (items.some(employee => employee.name.trim().toLocaleLowerCase('id-ID') === clean.toLocaleLowerCase('id-ID'))) {
      window.alert('Nama karyawan sudah terdaftar.');
      return;
    }
    persist([...items, { id: `emp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, name: clean, createdAt: Date.now() }], 'Karyawan baru berhasil ditambahkan.');
    setName('');
  };

  const saveEdit = () => {
    const clean = editingName.trim();
    if (!clean) return;
    if (items.some(employee => employee.id !== editingId && employee.name.trim().toLocaleLowerCase('id-ID') === clean.toLocaleLowerCase('id-ID'))) {
      window.alert('Nama karyawan sudah digunakan.');
      return;
    }
    persist(items.map(employee => employee.id === editingId ? { ...employee, name: clean } : employee), 'Nama karyawan berhasil diperbarui.');
    setEditingId(null);
    setEditingName('');
  };

  const deleteEmployee = () => {
    if (!pendingDelete) return;
    const next = items.filter(employee => employee.id !== pendingDelete.id);
    persist(next, `Karyawan ${pendingDelete.name} berhasil dihapus dari daftar.`);
    setPendingDelete(null);
    if (editingId === pendingDelete.id) {
      setEditingId(null);
      setEditingName('');
    }
  };

  return <section className="panel settings-panel employee-manager-panel">
    <div className="settings-title"><div className="settings-icon green"><Users size={20}/></div><div><h2>Karyawan</h2><p>Tambahkan, ubah, atau hapus karyawan yang tersedia untuk laporan baru.</p></div></div>
    <div className="employee-manager-add"><label className="field"><span>Nama karyawan baru</span><input value={name} onChange={event => setName(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') addEmployee(); }} placeholder="Masukkan nama karyawan"/></label><button type="button" className="btn btn-primary" onClick={addEmployee} disabled={!name.trim()}><UserPlus size={15}/> Tambah</button></div>
    <div className="manager-caption"><span>{items.length} karyawan terdaftar</span><span>Disimpan otomatis</span></div>
    <div className="employee-list compact-employee-list">{items.map(employee => <div className="employee-row" key={employee.id}>
      <div className="employee-row-avatar">{employee.name.trim().charAt(0).toUpperCase()}</div>
      <div className="employee-row-info">{editingId === employee.id ? <input autoFocus value={editingName} onChange={event => setEditingName(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') saveEdit(); if (event.key === 'Escape') setEditingId(null); }}/> : <strong>{employee.name}</strong>}<span>Tersedia pada laporan baru</span></div>
      {editingId === employee.id ? <div className="employee-row-actions"><button type="button" className="icon-button small-action" title="Simpan" onClick={saveEdit}><Check size={15}/></button><button type="button" className="icon-button small-action" title="Batal" onClick={() => setEditingId(null)}><X size={15}/></button></div> : <div className="employee-row-actions"><button type="button" className="icon-button small-action" title="Ubah nama" onClick={() => { setEditingId(employee.id); setEditingName(employee.name); }}><Pencil size={15}/></button><button type="button" className="icon-button small-action danger-action" title="Hapus karyawan" onClick={() => setPendingDelete(employee)}><Trash2 size={15}/></button></div>}
    </div>)}</div>
    {!items.length && <EmptyState icon={Users} title="Belum ada karyawan" text="Tambahkan karyawan agar namanya bisa dipilih saat membuat laporan."/>}

    {pendingDelete && <Modal title="Hapus karyawan?" subtitle="Periksa kembali sebelum melanjutkan." onClose={() => setPendingDelete(null)}>
      <div className="delete-confirm-content">
        <div className="delete-confirm-icon"><AlertCircle size={22}/></div>
        <div>
          <strong>{pendingDelete.name}</strong>
          <p>Karyawan ini akan dihapus dari daftar dan tidak dapat dipilih pada laporan baru.</p>
          <small>Nama karyawan pada laporan yang sudah tersimpan tetap dipertahankan sebagai riwayat.</small>
        </div>
      </div>
      <div className="modal-actions">
        <button type="button" className="btn btn-ghost" onClick={() => setPendingDelete(null)}>Batal</button>
        <button type="button" className="btn btn-danger" onClick={deleteEmployee}><Trash2 size={15}/> Ya, hapus karyawan</button>
      </div>
    </Modal>}
  </section>;
}

function SettingsPage({ products, onSaveProducts, employees, onSaveEmployees }) {
  return <>
    <SectionHeading eyebrow="PREFERENSI APLIKASI" title="Produk dan Karyawan" description="Kelola produk, harga, dan karyawan."/>
    <div className="settings-resource-grid">
      <ProductsManager products={products} onSave={onSaveProducts}/>
      <EmployeesManager employees={employees} onSave={onSaveEmployees}/>
    </div>
  </>;
}

export default App;