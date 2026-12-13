import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar, BarChart, Cell, LabelList, Line, LineChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis
} from 'recharts';
import { Calendar, ChevronRight, Eye, Package, Pencil, Plus, UserPlus, Users, X } from 'lucide-react';
import {
  buildSalesSeries, compactRupiah, dateISO, formatDate,
  getPeriodRange, getProductSalesLines, getReportBreakdown,
  rupiah, summarizeReports
} from '../lib/data';

const PERIOD_OPTIONS = [
  { id: 'today', label: 'Hari Ini' },
  { id: '7d', label: '7 Hari Terakhir' },
  { id: '30d', label: '30 Hari Terakhir' },
  { id: 'month', label: 'Bulan Ini' },
  { id: 'custom', label: 'Pilih Tanggal' }
];

const formatCompactLabel = (value, dense) => {
  const n = Number(value || 0);
  if (!n) return '';
  if (dense) {
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace('.', ',')}jt`;
    if (n >= 1000) return `${Math.round(n / 1000)}rb`;
    return String(n);
  }
  return compactRupiah(n);
};

function SalesBreakdownContent({ point }) {
  if (!point) return null;
  return (
    <div className="chart-tooltip-body">
      <div className="chart-tooltip-header">
        <strong>{point.fullDate}</strong>
        <span>{point.transactions} transaksi</span>
      </div>
      <div className="chart-tooltip-total">
        <span>Total Penjualan</span>
        <strong>{rupiah(point.total)}</strong>
      </div>
      <div className="chart-tooltip-grid">
        <div className="chart-tooltip-row">
          <span>Penjualan Susu</span>
          <strong>
            {rupiah(point.susu)}
            {point.susuQty > 0 && <small> ({point.susuQty.toLocaleString('id-ID')} gelas)</small>}
          </strong>
        </div>
        <div className="chart-tooltip-row">
          <span>Penjualan Roti</span>
          <strong>
            {rupiah(point.roti)}
            {point.rotiQty > 0 && <small> ({point.rotiQty.toLocaleString('id-ID')} buah)</small>}
          </strong>
        </div>
        {point.other > 0 && (
          <div className="chart-tooltip-row">
            <span>Produk Lainnya</span>
            <strong>{rupiah(point.other)}</strong>
          </div>
        )}
        <div className="chart-tooltip-divider" />
        <div className="chart-tooltip-row">
          <span>Pembayaran Tunai</span>
          <strong>{rupiah(point.cash)}</strong>
        </div>
        <div className="chart-tooltip-row">
          <span>Pembayaran QRIS</span>
          <strong>{rupiah(point.qris)}</strong>
        </div>
      </div>
    </div>
  );
}

function SalesChartTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const point = payload[0]?.payload;
  if (!point) return null;
  return (
    <div className="chart-tooltip-card">
      <SalesBreakdownContent point={point} />
    </div>
  );
}

function StatCard({ label, value, foot, accent = false }) {
  return (
    <article className={`kpi-card ${accent ? 'kpi-card-accent' : ''}`}>
      <span className="kpi-label">{label}</span>
      <strong className="kpi-value">{value}</strong>
      <span className="kpi-foot">{foot}</span>
    </article>
  );
}

function ReportDetailModal({ report, onClose, onEdit, onOpenInReports }) {
  if (!report) return null;
  const breakdown = getReportBreakdown(report);
  const lines = getProductSalesLines(report).filter(line => line.quantity > 0 || line.revenue > 0);
  const cashPercent = breakdown.total > 0 ? Math.round((breakdown.cash / breakdown.total) * 100) : 0;
  const qrisPercent = breakdown.total > 0 ? 100 - cashPercent : 0;
  const employeeNames = (report.employeeNames || []).filter(Boolean);
  const timeText = report.createdAt
    ? new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' }).format(new Date(report.createdAt))
    : null;
  const sourceText = report.source === 'demo'
    ? 'Data Contoh'
    : report.syncStatus === 'synced'
      ? 'Tersinkron ke Server'
      : report.source === 'android'
        ? 'Android · Lokal'
        : 'Windows · Lokal';

  return (
    <div
      className="modal-backdrop"
      onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="modal detail-modal">
        <div className="detail-modal-header">
          <div className="detail-modal-title-group">
            <span className="detail-modal-eyebrow">RINCIAN TRANSAKSI</span>
            <h2>Detail Laporan Penjualan</h2>
            <div className="detail-modal-meta">
              <span><Calendar size={14} /> {formatDate(report.tanggal)}</span>
              {timeText && <span><span className="detail-meta-separator">·</span> Pukul {timeText}</span>}
              <span className="detail-source-tag">{sourceText}</span>
            </div>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Tutup">
            <X size={18} />
          </button>
        </div>

        <div className="detail-summary-strip">
          <div className="detail-summary-card total">
            <span className="detail-summary-label">Total Penjualan</span>
            <strong>{rupiah(breakdown.total)}</strong>
            <small>{breakdown.items.toLocaleString('id-ID')} item terjual</small>
          </div>
          <div className="detail-summary-card cash">
            <div className="detail-payment-summary-head">
              <span><i className="pay-dot cash" /> Pembayaran Tunai</span>
              <small>{cashPercent}%</small>
            </div>
            <strong>{rupiah(breakdown.cash)}</strong>
            <div className="detail-progress"><span style={{ width: `${cashPercent}%` }} /></div>
          </div>
          <div className="detail-summary-card qris">
            <div className="detail-payment-summary-head">
              <span><i className="pay-dot qris" /> Pembayaran QRIS</span>
              <small>{qrisPercent}%</small>
            </div>
            <strong>{rupiah(breakdown.qris)}</strong>
            <div className="detail-progress"><span style={{ width: `${qrisPercent}%` }} /></div>
          </div>
        </div>

        <section className="detail-section">
          <div className="detail-section-head">
            <div>
              <h3>Rincian Produk Terjual</h3>
              <p>Jumlah, harga satuan, dan metode pembayaran setiap produk.</p>
            </div>
            <span className="detail-count-pill">{lines.length} produk</span>
          </div>

          {lines.length ? (
            <div className="detail-lines">
              {lines.map((line, index) => (
                <article className="detail-line-row" key={`${line.productId}-${line.productName}`}>
                  <div className="detail-line-top">
                    <div className="detail-product-info">
                      <span className="detail-product-index">{String(index + 1).padStart(2, '0')}</span>
                      <div className="detail-product-copy">
                        <strong>{line.productName}</strong>
                        <small>{line.quantity.toLocaleString('id-ID')} {line.unit} × {rupiah(line.price)}</small>
                      </div>
                    </div>
                    <div className="detail-product-total">
                      <span>Subtotal produk</span>
                      <strong>{rupiah(line.revenue)}</strong>
                    </div>
                  </div>
                  <div className="detail-line-payments">
                    <div className="detail-payment-box cash">
                      <div className="detail-payment-info">
                        <span><i className="pay-dot cash" /> Tunai</span>
                        <strong>{rupiah(line.cashAmount)}</strong>
                      </div>
                      <small>{line.cashQty.toLocaleString('id-ID')} {line.unit}</small>
                    </div>
                    <div className="detail-payment-box qris">
                      <div className="detail-payment-info">
                        <span><i className="pay-dot qris" /> QRIS</span>
                        <strong>{rupiah(line.qrisAmount)}</strong>
                      </div>
                      <small>{line.qrisQty.toLocaleString('id-ID')} {line.unit}</small>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="detail-empty-note">Tidak ada rincian produk terjual pada laporan ini.</p>
          )}
        </section>

        <section className="detail-meta-grid" aria-label="Informasi tambahan laporan">
          <div className="detail-meta-card">
            <span className="detail-meta-label"><Users size={14} /> Karyawan Bertugas</span>
            {employeeNames.length ? (
              <div className="detail-employee-tags">
                {employeeNames.map((name, index) => (
                  <span key={`${name}-${index}`}>{name}</span>
                ))}
              </div>
            ) : (
              <strong className="detail-meta-value">Tidak dicatat</strong>
            )}
          </div>
          <div className="detail-meta-card">
            <span className="detail-meta-label"><Package size={14} /> Stok Susu</span>
            <div className="detail-stock-values">
              <div><small>Stok awal</small><strong>{Number(report.stokAwalSusu || 0)} L</strong></div>
              <div><small>Sisa stok</small><strong>{Number(report.sisaSusu || 0)} L</strong></div>
            </div>
          </div>
          {report.catatan && (
            <div className="detail-meta-card full">
              <span className="detail-meta-label">Catatan</span>
              <p>{report.catatan}</p>
            </div>
          )}
        </section>

        <div className="modal-actions detail-modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Tutup</button>
          {onOpenInReports && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                onClose();
                onOpenInReports(report.tanggal);
              }}
            >
              Buka di Menu Laporan
            </button>
          )}
          {onEdit && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                onClose();
                onEdit(report);
              }}
            >
              <Pencil size={15} /> Ubah Laporan
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default function Dashboard({
  reports,
  hasEmployees = true,
  onAdd,
  onEdit,
  onNavigateEmployees,
  onNavigateReports,
  themeMode = 'light'
}) {
  const today = dateISO();
  const [period, setPeriod] = useState('7d');
  const [customStart, setCustomStart] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 6);
    return dateISO(d);
  });
  const [customEnd, setCustomEnd] = useState(today);
  const [chartType, setChartType] = useState('bar');
  const [selectedChartDate, setSelectedChartDate] = useState(null);
  const [detailReport, setDetailReport] = useState(null);

  const range = useMemo(
    () => getPeriodRange(period, customStart, customEnd, today, reports),
    [period, customStart, customEnd, today, reports]
  );

  const periodReports = useMemo(
    () => reports.filter(r => r.tanggal && r.tanggal >= range.start && r.tanggal <= range.end),
    [reports, range.start, range.end]
  );

  const summary = useMemo(() => summarizeReports(periodReports), [periodReports]);

  const chartSeries = useMemo(
    () => buildSalesSeries(reports, range.start, range.end),
    [reports, range.start, range.end]
  );

  useEffect(() => {
    setSelectedChartDate(null);
  }, [range.start, range.end]);

  const pinnedPoint = useMemo(
    () => (selectedChartDate ? chartSeries.find(item => item.date === selectedChartDate) || null : null),
    [chartSeries, selectedChartDate]
  );

  const tableReports = useMemo(
    () => reports.filter(r => r.tanggal && r.tanggal >= today),
    [reports, today]
  );

  const denseSeries = chartSeries.length > 14;
  const isDark = themeMode === 'dark';
  const axisColor = isDark ? '#9BA89E' : '#6B7280';
  const axisStroke = isDark ? '#252E28' : '#ECEFED';
  const sageMain = isDark ? '#7EA386' : '#5F7D67';
  const sageMuted = isDark ? '#58745E' : '#8BA591';
  const sageActive = isDark ? '#9CC1A4' : '#3E5B45';
  const labelColor = isDark ? '#D5DFD7' : '#374151';

  const handleChartClick = state => {
    const clickedDate = state?.activePayload?.[0]?.payload?.date;
    if (!clickedDate) return;
    setSelectedChartDate(prev => (prev === clickedDate ? null : clickedDate));
  };

  return (
    <div className="minimal-dashboard">
      
      <header className="dash-header">
        <div className="dash-header-info">
          <span className="dash-eyebrow">RINGKASAN PENJUALAN</span>
          <h1>Dashboard</h1>
          <p>Pantau penjualan susu, roti, dan aktivitas transaksi secara real-time.</p>
        </div>

        <button type="button" className="btn btn-primary dash-add-btn" onClick={onAdd}>
          <Plus size={18} /> Tambah Laporan
        </button>
      </header>

      {!hasEmployees && (
        <div className="dash-employee-guard" role="status">
          <div className="dash-employee-guard-info">
            <div className="dash-employee-guard-icon">
              <Users size={18} />
            </div>
            <div>
              <strong>Tambahkan karyawan terlebih dahulu</strong>
              <p>Untuk menginput laporan penjualan, tambahkan minimal satu karyawan aktif di menu Produk dan Karyawan.</p>
            </div>
          </div>

          {onNavigateEmployees && (
            <button type="button" className="btn btn-secondary" onClick={onNavigateEmployees}>
              <UserPlus size={15} /> Tambah Karyawan
            </button>
          )}
        </div>
      )}

      {/* Filter Periode */}
      <section className="period-toolbar" aria-label="Filter periode penjualan">
        <div className="period-pills">
          {PERIOD_OPTIONS.map(opt => (
            <button
              key={opt.id}
              type="button"
              className={`period-pill ${period === opt.id ? 'active' : ''}`}
              onClick={() => setPeriod(opt.id)}
            >
              {opt.id === 'custom' && <Calendar size={15} />}
              {opt.label}
            </button>
          ))}
        </div>

        <div className="period-right">
          {period === 'custom' ? (
            <div className="custom-date-inputs">
              <label>
                <span>Dari</span>
                <input
                  type="date"
                  value={customStart}
                  max={customEnd || undefined}
                  onChange={e => setCustomStart(e.target.value)}
                />
              </label>
              <label>
                <span>Sampai</span>
                <input
                  type="date"
                  value={customEnd}
                  min={customStart || undefined}
                  onChange={e => setCustomEnd(e.target.value)}
                />
              </label>
            </div>
          ) : (
            <span className="period-range-text">
              Periode: <strong>{range.start === range.end ? formatDate(range.start) : `${formatDate(range.start)} – ${formatDate(range.end)}`}</strong>
            </span>
          )}
        </div>
      </section>

      {/* 4 Kartu Ringkasan Utama */}
      <section className="kpi-grid" aria-label="Ringkasan statistik penjualan">
        <StatCard
          accent
          label="Total Penjualan"
          value={rupiah(summary.totalSales)}
          foot={`Tunai ${rupiah(summary.cashSales)} · QRIS ${rupiah(summary.qrisSales)}`}
        />
        <StatCard
          label="Penjualan Susu"
          value={rupiah(summary.susuSales)}
          foot={`${summary.susuQty.toLocaleString('id-ID')} gelas terjual`}
        />
        <StatCard
          label="Penjualan Roti"
          value={rupiah(summary.rotiSales)}
          foot={`${summary.rotiQty.toLocaleString('id-ID')} buah terjual`}
        />
        <StatCard
          label="Jumlah Transaksi"
          value={summary.transactionCount.toLocaleString('id-ID')}
          foot={`Laporan pada ${range.label.toLowerCase()}`}
        />
      </section>

      {/* Grafik Penjualan Utama */}
      <section className="panel dash-chart-panel">
        <div className="dash-chart-head">
          <div>
            <h2>Grafik Penjualan</h2>
            <p>
              Perkembangan penjualan harian · Arahkan kursor atau klik grafik untuk rincian lengkap
            </p>
          </div>
          <div className="chart-type-switch" role="group" aria-label="Jenis grafik">
            <button
              type="button"
              className={chartType === 'bar' ? 'active' : ''}
              onClick={() => setChartType('bar')}
            >
              Batang
            </button>
            <button
              type="button"
              className={chartType === 'line' ? 'active' : ''}
              onClick={() => setChartType('line')}
            >
              Garis
            </button>
          </div>
        </div>

        <div className="dash-chart-meta">
          <div className="dash-chart-total">
            <strong>{rupiah(summary.totalSales)}</strong>
            <span>Total periode ({chartSeries.length} hari)</span>
          </div>
          <div className="dash-chart-split">
            <span>Tunai: <strong>{rupiah(summary.cashSales)}</strong></span>
            <span>QRIS: <strong>{rupiah(summary.qrisSales)}</strong></span>
          </div>
        </div>

        <div className="dash-chart-canvas">
          {chartSeries.length ? (
            <ResponsiveContainer width="100%" height={340}>
              {chartType === 'bar' ? (
                <BarChart
                  data={chartSeries}
                  margin={{ top: 28, right: 16, left: 8, bottom: 8 }}
                  onClick={handleChartClick}
                >
                  <XAxis
                    dataKey={denseSeries ? 'dayNumber' : 'shortDate'}
                    tick={{ fill: axisColor, fontSize: 12, fontWeight: 500 }}
                    axisLine={{ stroke: axisStroke }}
                    tickLine={false}
                    interval={0}
                    dy={8}
                  />
                  <YAxis hide width={0} />
                  <Tooltip
                    content={<SalesChartTooltip />}
                    cursor={{ fill: isDark ? 'rgba(126, 163, 134, 0.12)' : 'rgba(95, 125, 103, 0.08)' }}
                  />
                  <Bar
                    dataKey="total"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={chartSeries.length === 1 ? 68 : 44}
                    style={{ cursor: 'pointer' }}
                  >
                    {chartSeries.map(entry => {
                      const isPinned = selectedChartDate === entry.date;
                      const isToday = entry.date === today;
                      return (
                        <Cell
                          key={entry.date}
                          fill={isPinned ? sageActive : isToday ? sageMain : sageMuted}
                        />
                      );
                    })}
                    <LabelList
                      dataKey="total"
                      position="top"
                      formatter={v => formatCompactLabel(v, denseSeries)}
                      style={{
                        fill: labelColor,
                        fontSize: denseSeries ? 10 : 12,
                        fontWeight: 600
                      }}
                    />
                  </Bar>
                </BarChart>
              ) : (
                <LineChart
                  data={chartSeries}
                  margin={{ top: 28, right: 20, left: 8, bottom: 8 }}
                  onClick={handleChartClick}
                >
                  <XAxis
                    dataKey={denseSeries ? 'dayNumber' : 'shortDate'}
                    tick={{ fill: axisColor, fontSize: 12, fontWeight: 500 }}
                    axisLine={{ stroke: axisStroke }}
                    tickLine={false}
                    interval={0}
                    dy={8}
                  />
                  <YAxis hide width={0} />
                  <Tooltip content={<SalesChartTooltip />} />
                  <Line
                    type="monotone"
                    dataKey="total"
                    stroke={sageMain}
                    strokeWidth={2.75}
                    dot={{ r: 4.5, fill: sageMain, strokeWidth: 2, stroke: isDark ? '#141816' : '#FFFFFF' }}
                    activeDot={{ r: 6.5, fill: sageActive, stroke: isDark ? '#141816' : '#FFFFFF', strokeWidth: 2 }}
                  >
                    <LabelList
                      dataKey="total"
                      position="top"
                      offset={10}
                      formatter={v => formatCompactLabel(v, denseSeries)}
                      style={{
                        fill: labelColor,
                        fontSize: denseSeries ? 10 : 12,
                        fontWeight: 600
                      }}
                    />
                  </Line>
                </LineChart>
              )}
            </ResponsiveContainer>
          ) : (
            <div className="dash-empty">
              <strong>Rentang tanggal tidak valid</strong>
              <p>Pilih tanggal mulai dan tanggal akhir yang sesuai untuk menampilkan grafik.</p>
            </div>
          )}
        </div>

        {/* Detail tanggal yang diklik */}
        {pinnedPoint && (
          <div className="pinned-point-card">
            <div className="pinned-point-head">
              <div>
                <span className="pinned-badge">Tanggal Dipilih</span>
                <strong>{pinnedPoint.fullDate}</strong>
              </div>
              <div className="pinned-point-actions">
                {onNavigateReports && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => onNavigateReports(pinnedPoint.date)}
                  >
                    Lihat Laporan Tanggal Ini <ChevronRight size={15} />
                  </button>
                )}
                <button
                  type="button"
                  className="icon-button"
                  onClick={() => setSelectedChartDate(null)}
                  aria-label="Tutup detail tanggal"
                >
                  <X size={16} />
                </button>
              </div>
            </div>
            <div className="pinned-point-stats">
              <div>
                <span>Total Penjualan</span>
                <strong>{rupiah(pinnedPoint.total)}</strong>
              </div>
              <div>
                <span>Penjualan Susu</span>
                <strong>{rupiah(pinnedPoint.susu)} <small>({pinnedPoint.susuQty} gelas)</small></strong>
              </div>
              <div>
                <span>Penjualan Roti</span>
                <strong>{rupiah(pinnedPoint.roti)} <small>({pinnedPoint.rotiQty} buah)</small></strong>
              </div>
              <div>
                <span>Pembayaran Tunai</span>
                <strong>{rupiah(pinnedPoint.cash)}</strong>
              </div>
              <div>
                <span>Pembayaran QRIS</span>
                <strong>{rupiah(pinnedPoint.qris)}</strong>
              </div>
              <div>
                <span>Jumlah Transaksi</span>
                <strong>{pinnedPoint.transactions} transaksi</strong>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Tabel Aktivitas Penjualan Terbaru */}
      <section className="panel dash-activity-panel">
        <div className="dash-activity-head">
          <div>
            <h2>Aktivitas Penjualan Terbaru</h2>
            <p>
              {tableReports.length
                ? `${tableReports.length} laporan terbaru (${formatDate(today)})`
                : `Belum ada laporan untuk hari ini (${formatDate(today)})`}
            </p>
          </div>
          <div className="dash-activity-controls">
            {onNavigateReports && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => onNavigateReports(null)}
              >
                Semua Laporan <ChevronRight size={15} />
              </button>
            )}
          </div>
        </div>

        {tableReports.length ? (
          <div className="table-scroll">
            <table className="dash-table">
              <thead>
                <tr>
                  <th>Tanggal</th>
                  <th>Karyawan</th>
                  <th>Penjualan Susu</th>
                  <th>Penjualan Roti</th>
                  <th>Tunai</th>
                  <th>QRIS</th>
                  <th>Total Penjualan</th>
                  <th className="col-action">Detail</th>
                </tr>
              </thead>
              <tbody>
                {tableReports.map(report => {
                  const b = getReportBreakdown(report);
                  const timeStr = report.createdAt
                    ? new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' }).format(new Date(report.createdAt))
                    : '';
                  const employees = (report.employeeNames || []).filter(Boolean);
                  return (
                    <tr
                      key={report.id || `${report.tanggal}-${report.createdAt || 0}`}
                      onClick={() => setDetailReport(report)}
                      className="clickable-row"
                    >
                      <td>
                        <strong>{formatDate(report.tanggal)}</strong>
                        <small>{timeStr || report.tanggal}</small>
                      </td>
                      <td className="employee-cell">
                        {employees.length ? (
                          <div className="dash-employee-list">
                            {employees.map((name, idx) => (
                              <span className="dash-employee-badge" key={`${name}-${idx}`}>
                                {name}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="dash-employee-empty">—</span>
                        )}
                      </td>
                      <td>
                        <strong>{rupiah(b.susuRevenue)}</strong>
                        <small>{b.susuQty.toLocaleString('id-ID')} gelas</small>
                      </td>
                      <td>
                        <strong>{rupiah(b.rotiRevenue)}</strong>
                        <small>{b.rotiQty.toLocaleString('id-ID')} buah</small>
                      </td>
                      <td className="num-cell">{rupiah(b.cash)}</td>
                      <td className="num-cell">{rupiah(b.qris)}</td>
                      <td className="total-cell">
                        <strong>{rupiah(b.total)}</strong>
                      </td>
                      <td className="col-action">
                        <button
                          type="button"
                          className="btn btn-ghost detail-btn"
                          onClick={e => {
                            e.stopPropagation();
                            setDetailReport(report);
                          }}
                        >
                          <Eye size={15} /> Detail
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="dash-empty">
            <strong>Belum ada aktivitas penjualan hari ini</strong>
            <p>
              {reports.length
                ? 'Laporan dari hari sebelumnya tetap tersimpan di menu Laporan. Tambahkan laporan baru untuk hari ini.'
                : 'Tambahkan laporan penjualan pertama untuk melihat ringkasan aktivitas di sini.'}
            </p>
            <div className="dash-empty-actions">
              {reports.length > 0 && onNavigateReports && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => onNavigateReports(null)}
                >
                  Lihat Menu Laporan <ChevronRight size={15} />
                </button>
              )}
              <button type="button" className="btn btn-primary" onClick={onAdd}>
                <Plus size={16} /> Tambah Laporan
              </button>
            </div>
          </div>
        )}
      </section>

      <ReportDetailModal
        report={detailReport}
        onClose={() => setDetailReport(null)}
        onEdit={onEdit}
        onOpenInReports={onNavigateReports}
      />
    </div>
  );
}
