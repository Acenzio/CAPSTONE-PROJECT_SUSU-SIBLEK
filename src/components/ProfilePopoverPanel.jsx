import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, ChevronDown, Droplets, Loader2, LogOut, Maximize2, Monitor, Moon, Pencil, RefreshCw, Sparkles, Sun } from 'lucide-react';
import { checkBottleStockAlert, generateDailyInsight } from '../lib/aiClient';
import { dateISO, formatDate, getTotals, rupiah } from '../lib/data';

const AI_URL = 'https://capstone-projectsusu-siblek-production.up.railway.app';

const Seg = ({ label, children, three }) => (
  <div className="pp-row">
    <span className="pp-row-label">{label}</span>
    <div className={`admin-seg-row ${three ? 'three' : ''}`}>{children}</div>
  </div>
);
const SegBtn = ({ active, onClick, icon: Icon, children }) => (
  <button type="button" className={active ? 'active' : ''} onClick={onClick} aria-pressed={active}>
    {Icon && <Icon size={13} />}<span>{children}</span>
  </button>
);


export default function ProfilePopoverPanel({
  reports = [],
  theme,
  onChangeTheme,
  fontScale,
  onChangeFontScale,
  density,
  onChangeDensity,
  accountName,
  accountRole,
  onSaveAccount,
  loginEmail,
  onLogout,
  onSwitchAccount,
  onCancelSwitch,
  switching = false
}) {
  const [bottleStock, setBottleStock] = useState(() => {
    const saved = localStorage.getItem('sususiblek-bottle-stock');
    return saved !== null ? Number(saved) : 95;
  });
  const [stockInput, setStockInput] = useState(String(bottleStock));
  const [stockAlert, setStockAlert] = useState(null);
  const [insight, setInsight] = useState(null);
  const [loading, setLoading] = useState(false);

  const [glassMode, setGlassMode] = useState(() => {
    const saved = localStorage.getItem('sususiblek-glass');
    if (saved !== null) return saved === 'true';
    return density === 'glass' || density === 'compact';
  });

  const [aiOpen, setAiOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState(false);
  const [draftName, setDraftName] = useState(accountName);
  const [draftRole, setDraftRole] = useState(accountRole);

  const latestReport = reports[0] || null;

  useEffect(() => {
    document.documentElement.setAttribute('data-glass', glassMode ? 'true' : 'false');
    localStorage.setItem('sususiblek-glass', String(glassMode));
    if (density === 'glass' || density === 'compact') {
      onChangeDensity('comfortable');
    }
  }, [glassMode]);

  const runAnalysis = async (currentStock = bottleStock) => {
    setLoading(true);
    try {
      const recent7 = reports.slice(0, 7);
      const prevSusu = latestReport
        ? Number(latestReport.susuCashQty || 0) + Number(latestReport.susuQrisQty || 0)
        : 32;
      const prevRoti = latestReport
        ? Number(latestReport.rotiCashQty || 0) + Number(latestReport.rotiQrisQty || 0)
        : 16;
      const total7 = recent7.reduce(
        (s, r) => s + Number(r.susuCashQty || 0) + Number(r.susuQrisQty || 0),
        0
      );
      const rolling7 = recent7.length ? Number((total7 / recent7.length).toFixed(1)) : 34;

      const alertRes = await checkBottleStockAlert(AI_URL, {
        tanggal: latestReport?.tanggal || dateISO(),
        stok_botol_saat_ini: Number(currentStock),
        last_alert_level: null,
        threshold_waspada: 100,
        threshold_kritis: 50,
        employee_count: Math.min(20, Math.max(1, (latestReport?.employeeNames || []).length || 2)),
        prev_susu_qty: prevSusu,
        rolling_7d_susu_qty: rolling7,
        prev_roti_qty: prevRoti,
        catatan: latestReport?.catatan || ''
      });
      setStockAlert(alertRes);
    } catch {
      setStockAlert(null);
    }

    try {
      const target = latestReport || {
        tanggal: dateISO(),
        stokAwalSusu: 15,
        sisaSusu: 5,
        employeeNames: ['Admin'],
        catatan: ''
      };
      const totals = getTotals(target);
      const insightRes = await generateDailyInsight(AI_URL, {
        tanggal: target.tanggal,
        stokAwalSusu: Number(target.stokAwalSusu || 0),
        sisaSusu: Number(target.sisaSusu || 0),
        totalRevenue: totals.total,
        employeeNames: target.employeeNames || [],
        productSales: [
          {
            productName: 'Susu Siblek',
            cashQty: Number(target.susuCashQty || 0),
            qrisQty: Number(target.susuQrisQty || 0),
            price: Number(target.susuCashPrice || 10000)
          },
          {
            productName: 'Roti',
            cashQty: Number(target.rotiCashQty || 0),
            qrisQty: Number(target.rotiQrisQty || 0),
            price: Number(target.rotiCashPrice || 5000)
          }
        ],
        catatan: target.catatan || ''
      });
      setInsight(insightRes);
    } catch {
      setInsight(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runAnalysis(bottleStock);
  }, [reports.length]);

  const handleSaveStock = e => {
    e.preventDefault();
    const parsed = Math.max(0, Math.round(Number(stockInput) || 0));
    setBottleStock(parsed);
    setStockInput(String(parsed));
    localStorage.setItem('sususiblek-bottle-stock', String(parsed));
    runAnalysis(parsed);
  };

  const handleSaveProfile = e => {
    e.preventDefault();
    onSaveAccount({
      name: draftName.trim() || 'Admin UMKM',
      role: draftRole.trim() || 'Pengelola toko'
    });
    setEditingAccount(false);
  };

  const isLow = bottleStock < 100;
  const isCritical = bottleStock < 50;
  const estDays = stockAlert?.estimated_days_left ?? (bottleStock / 20.5).toFixed(1);

  const evalText =
    insight?.evaluasi ||
    insight?.evaluation ||
    insight?.summary ||
    (latestReport
      ? `Total pendapatan tercatat ${rupiah(getTotals(latestReport).total)} dengan sisa susu ${Number(latestReport.sisaSusu || 0).toFixed(1)} liter dari stok awal ${Number(latestReport.stokAwalSusu || 0).toFixed(1)} liter.`
      : 'Belum ada laporan harian yang tersimpan.');

  const rawActions =
    insight?.rekomendasi ||
    insight?.recommendations ||
    insight?.actions || [
      'Sesuaikan stok awal susu besok berdasarkan tren 7 hari terakhir.',
      'Dorong pembayaran QRIS dengan promo bundling Susu Siblek + Roti di jam sepi.',
      'Buat promo diskon sore (happy hour) untuk menghabiskan sisa susu sebelum tutup.'
    ];
  const actionList = Array.isArray(rawActions) ? rawActions : [String(rawActions)];

  const stockLevel = isCritical ? 'critical' : isLow ? 'warning' : 'safe';
  const initial = (accountName || 'A').trim().charAt(0).toUpperCase();

  return (
    <div className="admin-popover-card pp" onClick={e => e.stopPropagation()} role="dialog" aria-label="Menu akun dan pengaturan">
      {/* Profil */}
      <div className="pp-head">
        <div className="pp-avatar">{initial}</div>
        <div className="pp-who">
          <strong>{accountName}</strong>
          <span>{accountRole}</span>
          {loginEmail && <small title={loginEmail}>{loginEmail}</small>}
        </div>
        <button
          type="button"
          className="pp-icon-btn"
          title="Edit nama & peran"
          aria-label="Edit nama dan peran"
          aria-pressed={editingAccount}
          onClick={() => {
            setDraftName(accountName);
            setDraftRole(accountRole);
            setEditingAccount(v => !v);
          }}
        >
          <Pencil size={14} />
        </button>
      </div>

      {editingAccount && (
        <form onSubmit={handleSaveProfile} className="pp-edit">
          <input type="text" placeholder="Nama admin" value={draftName} onChange={e => setDraftName(e.target.value)} autoFocus />
          <input type="text" placeholder="Peran (mis. Pengelola toko)" value={draftRole} onChange={e => setDraftRole(e.target.value)} />
          <div className="pp-edit-actions">
            <button type="button" onClick={() => setEditingAccount(false)}>Batal</button>
            <button type="submit" className="primary">Simpan</button>
          </div>
        </form>
      )}

      {/* Stok botol */}
      <section className={`pp-card-block pp-stock ${stockLevel}`}>
        <div className="pp-stock-top">
          <div className="pp-stock-num">
            <small>Stok botol</small>
            <b>{bottleStock}<em> botol</em></b>
          </div>
          {isLow && <span className="pp-badge">{isCritical ? 'Kritis' : 'Menipis'}</span>}
          <form onSubmit={handleSaveStock} className="pp-stock-form">
            <input type="number" min="0" value={stockInput} onChange={e => setStockInput(e.target.value)} aria-label="Update stok botol" />
            <button type="submit">Simpan</button>
          </form>
        </div>
        <p>{stockAlert?.message || `Estimasi habis ±${estDays} hari. Siapkan restock 1–2 hari ke depan.`}</p>
      </section>

      {/* Ringkasan AI */}
      <section className="pp-card-block admin-ai-box">
        <button type="button" className="pp-collapse" onClick={() => setAiOpen(v => !v)} aria-expanded={aiOpen}>
          <Sparkles size={14} />
          <strong>Ringkasan & saran AI</strong>
          <ChevronDown size={15} className={aiOpen ? 'open' : ''} />
        </button>
        <p className={`pp-ai-text ${aiOpen ? '' : 'clamp'}`}>
          {loading ? 'Menganalisis laporan terbaru…' : evalText}
        </p>
        {aiOpen && (
          <div className="pp-ai-more">
            <small>Rekomendasi tindakan</small>
            <ul>
              {actionList.slice(0, 3).map((item, idx) => <li key={idx}>{item}</li>)}
            </ul>
            <button type="button" className="pp-link" onClick={() => runAnalysis(bottleStock)} disabled={loading}>
              <RefreshCw size={12} className={loading ? 'spin' : ''} /> Analisis ulang
            </button>
          </div>
        )}
      </section>

      {/* Tampilan */}
      <div className="pp-section-label">Tampilan</div>
      <div className="pp-settings">
        <Seg label="Tema">
          <SegBtn active={theme === 'light'} onClick={() => onChangeTheme('light')} icon={Sun}>Terang</SegBtn>
          <SegBtn active={theme === 'dark'} onClick={() => onChangeTheme('dark')} icon={Moon}>Gelap</SegBtn>
        </Seg>
        <Seg label="Display">
          <SegBtn active={density !== 'large'} onClick={() => onChangeDensity('comfortable')} icon={Monitor}>Normal</SegBtn>
          <SegBtn active={density === 'large'} onClick={() => onChangeDensity('large')} icon={Maximize2}>Besar</SegBtn>
        </Seg>
        <Seg label="Efek">
          <SegBtn active={!glassMode} onClick={() => setGlassMode(false)}>Solid</SegBtn>
          <SegBtn active={glassMode} onClick={() => setGlassMode(true)} icon={Droplets}>Liquid Glass</SegBtn>
        </Seg>
        <Seg label="Teks" three>
          <SegBtn active={fontScale === 'small'} onClick={() => onChangeFontScale('small')}>Kecil</SegBtn>
          <SegBtn active={fontScale === 'normal'} onClick={() => onChangeFontScale('normal')}>Normal</SegBtn>
          <SegBtn active={fontScale === 'large'} onClick={() => onChangeFontScale('large')}>Besar</SegBtn>
        </Seg>
      </div>

      {/* Akun */}
      {(onSwitchAccount || onLogout) && (
        <div className="pp-menu">
          {onSwitchAccount && (switching ? (
            <div className="pp-menu-item pp-waiting" role="status">
              <Loader2 size={16} className="spin" />
              <span><b>Menunggu pilihan akun…</b><small>Pilih akun Gmail di jendela browser.</small></span>
              <button type="button" className="pp-link" onClick={onCancelSwitch}>Batal</button>
            </div>
          ) : (
            <button type="button" className="pp-menu-item" onClick={onSwitchAccount}>
              <ArrowLeftRight size={16} />
              <span><b>Ganti akun Google</b><small>Pilih akun Gmail lain tanpa keluar</small></span>
            </button>
          ))}
          {onLogout && (
            <button type="button" className="pp-menu-item danger" onClick={onLogout} disabled={switching}>
              <LogOut size={16} />
              <span><b>Keluar</b></span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
