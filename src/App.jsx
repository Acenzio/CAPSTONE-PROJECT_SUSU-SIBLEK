import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle, CalendarDays, Check, CheckCircle2,
  ChevronLeft, ChevronRight, CircleDollarSign, ClipboardList, Cloud,
  CloudDownload, CloudUpload, Coffee, Download, FileSpreadsheet,
  LayoutDashboard, Milk, Moon, Plus, RefreshCw, ShieldCheck, Sun,
  TrendingUp, Wifi, WifiOff, X, Pencil, Trash2, Monitor, Database,
  CircleHelp, Users, UserPlus, UserCheck, UserX, Package
} from 'lucide-react';
import {
  compactRupiah, createReportId, dateISO, downloadCsv, formatDate,
  getTotals, getProductSalesLines, normalizeReport, rupiah
} from './lib/data';

const NAV = [
  { id: 'dashboard', label: 'Beranda', icon: LayoutDashboard },
  { id: 'reports', label: 'Laporan', icon: ClipboardList },
  { id: 'settings', label: 'Produk dan Karyawan', icon: Monitor }
];

const THEME_OPTIONS = [
  { id: 'light', label: 'Terang', icon: Sun, desc: 'Tampilan cerah' },
  { id: 'dark', label: 'Gelap', icon: Moon, desc: 'Tampilan gelap' }
];

const DEFAULT_PRODUCTS = [
  { id: 'susu', name: 'Susu Siblek', unit: 'gelas', price: 10000 },
  { id: 'roti', name: 'Roti', unit: 'buah', price: 5000, active: true }
].map(product => ({ ...product, active: product.active !== false }));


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

function ReportField({ label, field, value, onChange, type = 'number', suffix, min = 0, step = '1' }) {
  return <label className="field"><span>{label}</span><div className="input-wrap"><input type={type} min={min} step={step} inputMode={type === 'number' ? 'decimal' : undefined} value={value ?? ''} onChange={event => onChange(field, event.target.value)} /></div>{suffix && <small>{suffix}</small>}</label>;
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
  // Keep products that were removed from Settings visible when an older report is edited.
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

function ReportForm({ initial, products, employees = [], onCancel, onSave }) {
  const [form, setForm] = useState(() => ({ ...emptyReport(), ...initial }));
  const [productSales, setProductSales] = useState(() => seedProductSales(initial, products || DEFAULT_PRODUCTS));
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState(() => {
    if (Array.isArray(initial.employeeIds)) return initial.employeeIds;
    return employees.filter(employee => (initial.employeeNames || []).includes(employee.name)).map(employee => employee.id);
  });
  const set = (key, value) => setForm(prev => ({ ...prev, [key]: value }));
  const field = (label, name, options = {}) => <ReportField label={label} field={name} value={form[name]} onChange={set} {...options} />;
  const employeeOptions = employees.filter(employee => employee.active !== false || selectedEmployeeIds.includes(employee.id));
  const selectedEmployees = employees.filter(employee => selectedEmployeeIds.includes(employee.id));
  const toggleEmployee = id => setSelectedEmployeeIds(prev => prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]);
  const updateSale = (productId, key, value) => {
    const wholeNumber = value === '' ? '' : String(Math.max(0, Math.trunc(Number(value) || 0)));
    setProductSales(previous => previous.map(line => line.productId === productId ? { ...line, [key]: wholeNumber } : line));
  };
  const validStock = Number(form.stokAwalSusu) >= Number(form.sisaSusu);
  const productRevenue = productSales.reduce((sum, line) => sum + (Number(line.cashQty || 0) + Number(line.qrisQty || 0)) * Number(line.price || 0), 0);
  const rsuRevenue = form.susuRsuMode === 'NOMINAL' ? Number(form.susuRsuNominal || 0) : Number(form.susuRsuQty || 0) * Number(form.susuRsuPrice || 10000);

  return <form onSubmit={event => {
    event.preventDefault();
    if (!validStock) return;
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
      employeeNames: selectedEmployees.map(employee => employee.name),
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
          <div className="employee-picker-head"><span>Pilih karyawan yang bertugas pada laporan ini.</span><span className="employee-count">{selectedEmployeeIds.length} dipilih</span></div>
          <div className="employee-choice-grid">
            {employeeOptions.map(employee => <label className={`employee-choice ${selectedEmployeeIds.includes(employee.id) ? 'selected' : ''}`} key={employee.id}>
              <input type="checkbox" checked={selectedEmployeeIds.includes(employee.id)} onChange={() => toggleEmployee(employee.id)} />
              <span className="employee-choice-avatar">{employee.name.trim().charAt(0).toUpperCase()}</span>
              <span className="employee-choice-name">{employee.name}</span>
              {employee.active === false && <small>Diarsipkan</small>}
            </label>)}
          </div>
        </> : <div className="employee-empty"><Users size={18}/><span>Belum ada karyawan. Tambahkan karyawan melalui bagian Pengaturan.</span></div>}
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
        {!productSales.length && <EmptyState icon={Package} title="Belum ada produk" text="Tambahkan produk terlebih dahulu melalui Pengaturan."/>}
      </div>

      <div className="form-section-title">Stok susu harian</div>
      {field('Stok awal susu', 'stokAwalSusu', { step: '0.1', suffix: 'liter' })}
      {field('Sisa susu', 'sisaSusu', { step: '0.1', suffix: 'liter' })}
      <label className="field full"><span>Catatan (opsional)</span><textarea rows="2" value={form.catatan || ''} onChange={event => set('catatan', event.target.value)} placeholder="Tambahkan catatan bila diperlukan"/></label>
    </div>
    {!validStock && <div className="form-alert"><AlertCircle size={16}/> Sisa susu tidak boleh lebih besar daripada stok awal.</div>}
    <div className="modal-actions"><button type="button" className="btn btn-ghost" onClick={onCancel}>Batal</button><button className="btn btn-primary" type="submit" disabled={!validStock}><Check size={16}/> Simpan laporan</button></div>
  </form>;
}

function App() {
  const [data, setData] = useState({ reports: [], products: DEFAULT_PRODUCTS, employees: [], demo: false });
  const [page, setPage] = useState('dashboard');
  const [calendarMonth, setCalendarMonth] = useState(() => dateISO().slice(0, 7));
  const [selectedReportDate, setSelectedReportDate] = useState(dateISO());
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(null);
  const [toast, setToast] = useState('');
  const [config, setConfig] = useState({ baseUrl: '', token: '' });
  const [connection, setConnection] = useState('not-configured');
  const [busy, setBusy] = useState(false);
  const [chartRange, setChartRange] = useState('7');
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
          const loadedEmployees = Array.isArray(saved.employees) ? saved.employees : [];
          const loadedData = { ...saved, reports: migratedReports, products: loadedProducts, employees: loadedEmployees };
          setData(loadedData);
          setConfig(savedConfig);
          if (migratedReports.some((report, index) => report.id !== (saved.reports || [])[index]?.id) || !Array.isArray(saved.products) || !Array.isArray(saved.employees)) {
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
  const persist = async next => {
    setData(next);
    if (window.susuDesktop) await window.susuDesktop.saveData(next);
  };

  const reports = useMemo(() => [...(data.reports || [])].sort((a, b) => b.tanggal.localeCompare(a.tanggal) || Number(b.createdAt || 0) - Number(a.createdAt || 0)), [data.reports]);
  const today = dateISO();
  const month = today.slice(0, 7);
  const todayReports = reports.filter(report => report.tanggal === today);
  const monthReports = reports.filter(report => report.tanggal?.startsWith(month));
  const totalToday = todayReports.reduce((sum, report) => sum + getTotals(report).total, 0);
  const totalMonth = monthReports.reduce((sum, report) => sum + getTotals(report).total, 0);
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
    const nextReports = editingId
      ? reports.map(item => item.id === editingId ? normalized : item)
      : [normalized, ...reports.filter(item => item.source !== 'demo')];
    await persist({ ...data, reports: nextReports, demo: false });
    setModal(null);
    showToast('Laporan berhasil disimpan di komputer ini.');
  };

  const deleteReport = async record => {
    if (!window.confirm(`Hapus laporan tanggal ${formatDate(record.tanggal)} dari komputer ini?`)) return;
    await persist({ ...data, reports: reports.filter(report => report.id !== record.id), demo: false });
    showToast('Laporan dihapus dari penyimpanan lokal.');
  };

  const saveProducts = async products => {
    await persist({ ...data, products });
    showToast('Daftar produk dan harga berhasil disimpan.');
  };


  const saveEmployees = async (employees, message = 'Daftar karyawan berhasil disimpan.') => {
    await persist({ ...data, employees });
    showToast(message);
  };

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
  const openNewReport = () => setModal({ type: 'report', initial: createNewReport() });
  const openEditReport = report => setModal({ type: 'report', initial: report, originalId: report.id });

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
        <div className={`connection-card ${connection}`}>
          <div className="connection-icon">{connection === 'connected' ? <Wifi size={17}/> : <WifiOff size={17}/>}</div>
          <div><strong>{connection === 'connected' ? 'Server terhubung' : config.baseUrl ? 'Belum terhubung' : 'Mode lokal'}</strong><span>{connection === 'connected' ? 'Sinkronisasi aktif' : 'Data tersimpan di PC'}</span></div>
          <span className="status-dot"/>
        </div>
        <div className="user-profile"><div className="avatar">A</div><div className="user-meta"><strong>Admin UMKM</strong><span>Pengelola toko</span></div></div>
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
        {page === 'dashboard' && <Dashboard reports={reports} totalToday={totalToday} totalMonth={totalMonth} onAdd={openNewReport} chartRange={chartRange} setChartRange={setChartRange}/>}
        {page === 'reports' && <SalesReportsPage
          reports={reports}
          calendarMonth={calendarMonth}
          setCalendarMonth={setCalendarMonth}
          selectedDate={selectedReportDate}
          setSelectedDate={setSelectedReportDate}
          onAdd={openNewReport}
          onEdit={openEditReport}
          onDelete={deleteReport}
        />}
        {page === 'settings' && <SettingsPage
          config={config}
          setConfig={setConfig}
          connection={connection}
          busy={busy}
          onSave={saveConnection}
          onTest={runConnectionTest}
          onPush={pushReports}
          onPull={pullReports}
          pending={pending}
          reportsCount={reports.length}
          themeMode={themeMode}
          setThemeMode={setThemeMode}
          products={data.products || DEFAULT_PRODUCTS}
          onSaveProducts={saveProducts}
          employees={data.employees || []}
          onSaveEmployees={saveEmployees}
        />}
      </div>
      <footer className="footer"><span>© 2026 Susu Siblek Admin</span><span><ShieldCheck size={13}/> Data tersimpan di perangkat ini</span></footer>
    </main>

    {modal?.type === 'report' && <Modal title={modal.originalId ? 'Ubah laporan penjualan' : 'Tambah laporan penjualan'} subtitle="Satu tanggal dapat memiliki lebih dari satu laporan." onClose={() => setModal(null)} wide><ReportForm initial={modal.initial} products={data.products || DEFAULT_PRODUCTS} employees={data.employees || []} onCancel={() => setModal(null)} onSave={updateReport}/></Modal>}
    {toast && <div className="toast"><CheckCircle2 size={17}/>{toast}</div>}
  </div>;
}

function getProductSummary(reports) {
  const summary = new Map();
  reports.forEach(report => {
    getProductSalesLines(report).forEach(line => {
      if (!line.quantity && !line.revenue) return;
      const id = line.productId || line.productName;
      const current = summary.get(id) || { id, name: line.productName, unit: line.unit, quantity: 0, revenue: 0 };
      current.quantity += Number(line.quantity || 0);
      current.revenue += Number(line.revenue || 0);
      summary.set(id, current);
    });
  });
  return [...summary.values()].sort((a, b) => b.revenue - a.revenue);
}

function Dashboard({ reports, totalToday, totalMonth, onAdd, chartRange, setChartRange }) {
  const chartRows = getLastDays(reports, Number(chartRange));
  const chartReports = reports.filter(report => chartRows.some(row => row.date === report.tanggal));
  const totalPeriod = chartRows.reduce((sum, row) => sum + row.total, 0);
  const max = Math.max(1, ...chartRows.map(row => row.total));
  const periodTotals = chartReports.reduce((summary, report) => {
    const totals = getTotals(report);
    summary.cash += totals.cash;
    summary.qris += totals.qris;
    return summary;
  }, { cash: 0, qris: 0 });
  const productSummary = getProductSummary(chartReports);
  const highestProduct = productSummary[0];
  const formatDay = row => new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' }).format(new Date(`${row.date}T00:00:00`));
  return <>
    <SectionHeading eyebrow="RINGKASAN" title="Ringkasan penjualan" description="Pantau pendapatan, produk terjual, dan aktivitas penjualan Susu Siblek." action={<button className="btn btn-primary" onClick={onAdd}><Plus size={17}/> Tambah laporan</button>}/>
    <div className="metric-grid three">
      <MetricCard icon={CircleDollarSign} tone="blue" label="Penjualan hari ini" value={rupiah(totalToday)} foot="Total seluruh laporan hari ini"/>
      <MetricCard icon={TrendingUp} tone="green" label="Penjualan bulan ini" value={compactRupiah(totalMonth)} foot="Akumulasi bulan berjalan"/>
      <MetricCard icon={ClipboardList} tone="purple" label="Total laporan" value={reports.length.toLocaleString('id-ID')} foot="Semua tanggal tersimpan"/>
    </div>
    <section className="panel chart-panel dashboard-simple-chart">
      <div className="panel-head"><div><h2>Grafik penjualan</h2><p>Pergerakan pendapatan harian dari laporan tersimpan</p></div><div className="chart-range-switch"><button className={chartRange === '7' ? 'active' : ''} onClick={() => setChartRange('7')}>7 hari</button><button className={chartRange === '30' ? 'active' : ''} onClick={() => setChartRange('30')}>30 hari</button></div></div>
      <div className="chart-summary-row"><div className="chart-total"><strong>{compactRupiah(totalPeriod)}</strong><span>Total periode</span></div><div className="chart-insights"><span>Cash <strong>{compactRupiah(periodTotals.cash)}</strong></span><span>QRIS <strong>{compactRupiah(periodTotals.qris)}</strong></span></div></div>
      <div className={`bar-chart ${chartRange === '30' ? 'long-range-chart' : ''}`}>{chartRows.map(row => <div className="bar-column" key={row.date} title={`${formatDay(row)}: ${rupiah(row.total)}`}><div className="bar-value">{row.total && chartRange === '7' ? compactRupiah(row.total) : ''}</div><div className="bar-track"><div className={`bar ${row.date === dateISO() ? 'today' : ''}`} style={{ height: `${Math.max(row.total ? 7 : 0, (row.total / max) * 100)}%` }}/></div><span>{chartRange === '30' ? new Date(`${row.date}T00:00:00`).getDate() : formatDay(row)}</span></div>)}</div>
      <div className="chart-legend"><i/> Pendapatan harian <span className="chart-hint">Pilih batang untuk membaca detail melalui tanggal laporan di menu Penjualan.</span></div>
    </section>
    <div className="dashboard-detail-grid">
      <section className="panel detail-panel">
        <div className="panel-head"><div><h2>Rincian produk terjual</h2><p>Jumlah dan pendapatan pada periode grafik</p></div><Pill tone="blue">{productSummary.length} produk</Pill></div>
        {productSummary.length ? <div className="product-performance-list">{productSummary.map(product => <div className="product-performance-row" key={product.id}><div className="product-performance-meta"><strong>{product.name}</strong><span>{product.quantity.toLocaleString('id-ID')} {product.unit} terjual</span></div><strong>{rupiah(product.revenue)}</strong><div className="product-performance-track"><i style={{ width: `${Math.max(2, product.revenue / Math.max(1, highestProduct?.revenue || 1) * 100)}%` }}/></div></div>)}</div> : <EmptyState icon={Package} title="Belum ada produk terjual" text="Rincian produk akan muncul setelah laporan penjualan disimpan."/>}
      </section>
      <section className="panel detail-panel payment-detail-panel">
        <div className="panel-head"><div><h2>Metode pembayaran</h2><p>Komposisi dari periode grafik</p></div></div>
        <div className="payment-detail-total">{rupiah(totalPeriod)}</div>
        <div className="payment-detail-bar"><i style={{ width: `${totalPeriod ? periodTotals.cash / totalPeriod * 100 : 0}%` }}/><b style={{ width: `${totalPeriod ? periodTotals.qris / totalPeriod * 100 : 0}%` }}/></div>
        <div className="payment-detail-rows"><div><span><i className="cash-dot"/> Cash</span><strong>{rupiah(periodTotals.cash)}</strong></div><div><span><i className="qris-dot"/> QRIS</span><strong>{rupiah(periodTotals.qris)}</strong></div></div>
        <div className="payment-detail-foot">Produk terlaris: <strong>{highestProduct?.name || 'Belum tersedia'}</strong></div>
      </section>
    </div>
  </>;
}

function MetricCard({ icon, tone, label, value, foot }) {
  const Icon = icon;
  return <div className="metric-card"><div className="metric-top"><IconBox icon={Icon} tone={tone}/></div><span className="metric-label">{label}</span><strong className="metric-value">{value}</strong><span className="metric-foot">{foot}</span></div>;
}

function getLastDays(reports, count) {
  const totalsByDate = new Map();
  reports.forEach(report => totalsByDate.set(report.tanggal, (totalsByDate.get(report.tanggal) || 0) + getTotals(report).total));
  return Array.from({ length: count }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (count - index - 1));
    const key = dateISO(date);
    return { date: key, total: totalsByDate.get(key) || 0 };
  });
}

function ReportTable({ rows, onEdit, onDelete }) {
  if (!rows.length) return <EmptyState title="Belum ada laporan" text="Tambahkan laporan penjualan untuk tanggal yang dipilih."/>;
  return <div className="table-scroll"><table className="data-table"><thead><tr><th>TANGGAL</th><th>KARYAWAN</th><th>PRODUK TERJUAL</th><th>PENDAPATAN</th><th>STATUS</th><th/></tr></thead><tbody>{rows.map(report => {
    const totals = getTotals(report);
    const lines = getProductSalesLines(report).filter(line => line.quantity > 0 || line.revenue > 0);
    return <tr key={report.id || `${report.tanggal}-${report.createdAt || 0}`}>
      <td><strong>{formatDate(report.tanggal)}</strong><small>{report.tanggal}{report.createdAt ? ` · ${new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' }).format(new Date(report.createdAt))}` : ''}</small></td>
      <td><span className="employee-table-names">{(report.employeeNames || []).join(', ') || '—'}</span></td>
      <td><span>{lines.length ? lines.map(line => `${line.productName} ${line.quantity} ${line.unit}`).join(' · ') : 'Belum ada penjualan'}</span><small>{lines.length} jenis produk</small></td>
      <td><strong className="amount">{rupiah(totals.total)}</strong><small>Cash {compactRupiah(totals.cash)} · QRIS {compactRupiah(totals.qris)}</small></td>
      <td><Pill tone={report.syncStatus === 'synced' ? 'green' : report.source === 'demo' ? 'orange' : 'blue'}>{report.source === 'demo' ? 'Contoh' : report.syncStatus === 'synced' ? 'Tersinkron' : report.source === 'android' ? 'Android · Lokal' : 'Windows · Lokal'}</Pill></td>
      <td><div className="row-actions"><button className="icon-button small-action" title="Ubah laporan" onClick={() => onEdit?.(report)}><Pencil size={15}/></button>{onDelete && <button className="icon-button small-action danger" title="Hapus laporan" onClick={() => onDelete(report)}><Trash2 size={15}/></button>}</div></td>
    </tr>;
  })}</tbody></table></div>;
}

function SalesReportsPage({ reports, calendarMonth, setCalendarMonth, selectedDate, setSelectedDate, onAdd, onEdit, onDelete }) {
  const reportCounts = new Map();
  reports.forEach(report => reportCounts.set(report.tanggal, (reportCounts.get(report.tanggal) || 0) + 1));
  const [year, monthNumber] = calendarMonth.split('-').map(Number);
  const monthDate = new Date(year, monthNumber - 1, 1);
  const monthLabel = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(monthDate);
  const firstWeekday = (monthDate.getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthNumber, 0).getDate();
  const calendarCells = [...Array.from({ length: firstWeekday }, () => null), ...Array.from({ length: daysInMonth }, (_, index) => index + 1)];
  while (calendarCells.length % 7 !== 0) calendarCells.push(null);

  const shiftMonth = delta => {
    const next = new Date(year, monthNumber - 1 + delta, 1);
    setCalendarMonth(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`);
    setSelectedDate(null);
  };
  const selectToday = () => {
    const currentDate = dateISO();
    setCalendarMonth(currentDate.slice(0, 7));
    setSelectedDate(currentDate);
  };
  const filtered = selectedDate ? reports.filter(report => report.tanggal === selectedDate) : reports;
  const total = filtered.reduce((sum, report) => sum + getTotals(report).total, 0);
  const cash = filtered.reduce((sum, report) => sum + getTotals(report).cash, 0);
  const qris = filtered.reduce((sum, report) => sum + getTotals(report).qris, 0);
  const exportName = selectedDate ? `penjualan-${selectedDate}.csv` : 'penjualan-semua-tanggal.csv';
  const selectedLabel = selectedDate ? formatDate(selectedDate) : 'Semua tanggal';

  return <>
    <SectionHeading eyebrow="DATA PENJUALAN" title="Penjualan" description="Pilih tanggal untuk melihat, mengubah, atau menghapus laporan." action={<button className="btn btn-primary" onClick={onAdd}><Plus size={17}/> Tambah laporan</button>}/>
    <div className="report-calendar-layout">
      <section className="panel calendar-panel">
        <div className="calendar-header"><div><span className="calendar-eyebrow">PILIH TANGGAL</span><h2>{monthLabel}</h2></div><div className="calendar-controls"><button className="icon-button" title="Bulan sebelumnya" onClick={() => shiftMonth(-1)}><ChevronLeft size={17}/></button><button className="icon-button" title="Bulan berikutnya" onClick={() => shiftMonth(1)}><ChevronRight size={17}/></button></div></div>
        <div className="calendar-weekdays">{['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map(day => <span key={day}>{day}</span>)}</div>
        <div className="calendar-grid">{calendarCells.map((day, index) => {
          if (!day) return <span className="calendar-empty" key={`empty-${index}`}/>;
          const date = `${calendarMonth}-${String(day).padStart(2, '0')}`;
          const count = reportCounts.get(date) || 0;
          const isSelected = selectedDate === date;
          const isToday = date === dateISO();
          return <button key={date} className={`calendar-day ${isSelected ? 'selected' : ''} ${count ? 'has-reports' : ''} ${isToday ? 'today' : ''}`} onClick={() => setSelectedDate(date)} title={count ? `${count} laporan pada ${formatDate(date)}` : `Lihat laporan ${formatDate(date)}`}><span>{day}</span>{count > 0 && <i>{count}</i>}</button>;
        })}</div>
        <div className="calendar-legend"><span><i className="legend-dot has"/> Ada laporan</span><span><i className="legend-dot today-dot"/> Hari ini</span></div>
        <div className="calendar-actions"><button className="btn btn-secondary" onClick={selectToday}>Hari ini</button><button className={`btn ${selectedDate ? 'btn-ghost' : 'btn-primary'}`} onClick={() => setSelectedDate(null)}>Semua tanggal</button></div>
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
          <div className="panel-head"><div><h2>Daftar laporan</h2><p>{selectedDate ? `Semua laporan pada ${formatDate(selectedDate)}` : 'Laporan dari seluruh tanggal'}</p></div><button className="btn btn-secondary" disabled={!filtered.length} onClick={() => downloadCsv(filtered, exportName)}><Download size={15}/> Ekspor CSV</button></div>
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
  useEffect(() => setItems(employees.map(employee => ({ ...employee }))), [employees]);
  const persist = (next, message) => { setItems(next); onSave(next, message); };
  const addEmployee = () => {
    const clean = name.trim();
    if (!clean) return;
    if (items.some(employee => employee.name.trim().toLocaleLowerCase('id-ID') === clean.toLocaleLowerCase('id-ID'))) {
      window.alert('Nama karyawan sudah terdaftar.');
      return;
    }
    persist([...items, { id: `emp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, name: clean, active: true, createdAt: Date.now() }], 'Karyawan baru berhasil disimpan.');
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
  const toggleActive = employee => persist(items.map(item => item.id === employee.id ? { ...item, active: item.active === false } : item), employee.active === false ? 'Karyawan diaktifkan kembali.' : 'Karyawan diarsipkan.');
  const activeCount = items.filter(employee => employee.active !== false).length;
  return <section className="panel settings-panel employee-manager-panel">
    <div className="settings-title"><div className="settings-icon green"><Users size={20}/></div><div><h2>Karyawan</h2><p>Simpan nama sekali, lalu pilih kembali pada setiap laporan.</p></div></div>
    <div className="employee-manager-add"><label className="field"><span>Nama karyawan baru</span><input value={name} onChange={event => setName(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') addEmployee(); }} placeholder="Masukkan nama karyawan"/></label><button type="button" className="btn btn-primary" onClick={addEmployee} disabled={!name.trim()}><UserPlus size={15}/> Tambah</button></div>
    <div className="manager-caption"><span>{activeCount} aktif · {items.length - activeCount} diarsipkan</span><span>Disimpan otomatis</span></div>
    <div className="employee-list compact-employee-list">{items.map(employee => <div className={`employee-row ${employee.active === false ? 'archived' : ''}`} key={employee.id}>
      <div className="employee-row-avatar">{employee.name.trim().charAt(0).toUpperCase()}</div>
      <div className="employee-row-info">{editingId === employee.id ? <input autoFocus value={editingName} onChange={event => setEditingName(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') saveEdit(); if (event.key === 'Escape') setEditingId(null); }}/> : <strong>{employee.name}</strong>}<span>{employee.active === false ? 'Diarsipkan dari laporan baru' : 'Tersedia pada laporan baru'}</span></div>
      {editingId === employee.id ? <div className="employee-row-actions"><button type="button" className="icon-button small-action" title="Simpan" onClick={saveEdit}><Check size={15}/></button><button type="button" className="icon-button small-action" title="Batal" onClick={() => setEditingId(null)}><X size={15}/></button></div> : <div className="employee-row-actions"><button type="button" className="icon-button small-action" title="Ubah nama" onClick={() => { setEditingId(employee.id); setEditingName(employee.name); }}><Pencil size={15}/></button><button type="button" className="icon-button small-action" title={employee.active === false ? 'Aktifkan' : 'Arsipkan'} onClick={() => toggleActive(employee)}>{employee.active === false ? <UserCheck size={15}/> : <UserX size={15}/>}</button></div>}
    </div>)}</div>
    {!items.length && <EmptyState icon={Users} title="Belum ada karyawan" text="Tambahkan karyawan agar namanya bisa dipilih saat membuat laporan."/>}
  </section>;
}

function SettingsPage({ config, setConfig, connection, busy, onSave, onTest, onPush, onPull, pending, reportsCount, themeMode, setThemeMode, products, onSaveProducts, employees, onSaveEmployees }) {
  const update = (key, value) => setConfig(previous => ({ ...previous, [key]: value }));
  return <>
    <SectionHeading eyebrow="PREFERENSI APLIKASI" title="Pengaturan" description="Kelola produk, harga, karyawan, tampilan, dan koneksi data."/>
    <div className="settings-resource-grid">
      <ProductsManager products={products} onSave={onSaveProducts}/>
      <EmployeesManager employees={employees} onSave={onSaveEmployees}/>
    </div>
    <section className="panel theme-settings-panel">
      <div className="settings-title"><div className="settings-icon purple"><Sun size={20}/></div><div><h2>Tampilan</h2><p>Pilih tema yang nyaman digunakan.</p></div></div>
      <div className="theme-cards">{THEME_OPTIONS.map(option => {
        const Icon = option.icon;
        const active = themeMode === option.id;
        return <button key={option.id} type="button" className={`theme-card ${active ? 'active' : ''}`} onClick={() => setThemeMode(option.id)}><div className="theme-card-top"><div className="theme-card-icon"><Icon size={18}/></div>{active && <Pill tone="blue">Aktif</Pill>}</div><strong>{option.label}</strong><span>{option.desc}</span></button>;
      })}</div>
    </section>
    <div className="settings-layout">
      <section className="panel settings-panel">
        <div className="settings-title"><div className="settings-icon"><Cloud size={20}/></div><div><h2>Koneksi server</h2><p>Hubungkan aplikasi admin dengan server aplikasi Android.</p></div></div>
        <label className="field"><span>URL backend</span><input value={config.baseUrl} onChange={event => update('baseUrl', event.target.value)} placeholder="https://nama-service.onrender.com"/><small>Jangan tambahkan garis miring di akhir URL.</small></label>
        <label className="field"><span>Token API (opsional)</span><input type="password" value={config.token} onChange={event => update('token', event.target.value)} placeholder="Masukkan token autentikasi"/><small>Token disimpan terenkripsi oleh Windows jika fasilitas tersedia.</small></label>
        <div className="connection-status-row"><div className={`connection-indicator ${connection}`}><i/>{connection === 'connected' ? 'Server terhubung' : connection === 'not-configured' ? 'Belum dikonfigurasi' : 'Belum terhubung'}</div><span>{reportsCount} laporan di komputer</span></div>
        <div className="settings-actions"><button className="btn btn-secondary" onClick={onTest} disabled={busy}><Wifi size={16}/> Tes koneksi</button><button className="btn btn-primary" onClick={onSave}><Check size={16}/> Simpan</button></div>
      </section>
      <section className="panel settings-panel">
        <div className="settings-title"><div className="settings-icon green"><RefreshCw size={20}/></div><div><h2>Sinkronisasi</h2><p>Kirim laporan ke server atau ambil laporan dari Android.</p></div></div>
        <div className="sync-info"><div><span>Belum tersinkron</span><strong>{pending}</strong></div><div><span>Total laporan</span><strong>{reportsCount}</strong></div></div>
        <div className="sync-actions"><button className="btn btn-primary full-button" onClick={onPush} disabled={busy || !config.baseUrl}><CloudUpload size={16}/> Kirim laporan ke server {busy && <RefreshCw size={14} className="spin"/>}</button><button className="btn btn-secondary full-button" onClick={onPull} disabled={busy || !config.baseUrl}><CloudDownload size={16}/> Ambil laporan dari server</button></div>
        <div className="info-note"><CircleHelp size={17}/><p>Sinkronisasi membutuhkan backend dengan endpoint <code>/health</code>, <code>/api/v1/daily-sales/sync</code>, dan <code>/api/v1/daily-sales</code>. Produk dan karyawan lokal disimpan pada aplikasi Windows.</p></div>
      </section>
    </div>
    <section className="panel system-info"><div><Database size={17}/><strong>Penyimpanan lokal</strong><span>Produk, karyawan, dan laporan disimpan di komputer ini.</span></div><div><Monitor size={17}/><strong>Platform</strong><span>Windows 10/11 · Electron</span></div><div><ShieldCheck size={17}/><strong>Keamanan</strong><span>Context isolation aktif.</span></div></section>
  </>;
}

export default App;
