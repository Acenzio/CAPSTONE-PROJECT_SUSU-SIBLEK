import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar, Check, CheckSquare, Coins, Download,
  RotateCcw, Square, Users, Wallet
} from 'lucide-react';
import {
  calculateEmployeePayroll, dateISO, DEFAULT_PAYROLL_SETTINGS,
  downloadPayrollCsv, formatDate, getPeriodRange,
  normalizePayrollSettings, rupiah
} from '../lib/data';

const PAYROLL_PERIODS = [
  { id: 'month', label: 'Bulan Ini' },
  { id: '7d', label: '7 Hari Terakhir' },
  { id: '30d', label: '30 Hari Terakhir' },
  { id: 'all', label: 'Semua Tanggal' },
  { id: 'custom', label: 'Pilih Tanggal' }
];

const sanitizeWholeNumber = raw => {
  const digits = String(raw ?? '').replace(/\D/g, '');
  return digits.replace(/^0+(?=\d)/, '');
};

function RateField({ label, suffix, value, onChange }) {
  const handleFocus = event => event.target.select();
  const handleMouseUp = event => {
    if (event.target.value === '0') event.target.select();
  };
  const handleBlur = () => {
    if (value === '' || value === null || value === undefined) onChange(0);
  };
  return (
    <label className="field">
      <span>{label}</span>
      <div className="input-wrap">
        <input
          type="text"
          inputMode="numeric"
          value={value ?? ''}
          onFocus={handleFocus}
          onMouseUp={handleMouseUp}
          onBlur={handleBlur}
          onChange={event => onChange(sanitizeWholeNumber(event.target.value))}
        />
      </div>
      {suffix && <small>{suffix}</small>}
    </label>
  );
}

export default function PayrollSection({
  reports = [],
  employees = [],
  payrollSettings = DEFAULT_PAYROLL_SETTINGS,
  onSaveSettings
}) {
  const today = dateISO();
  const savedSettings = useMemo(
    () => normalizePayrollSettings(payrollSettings),
    [payrollSettings]
  );

  const [rateDraft, setRateDraft] = useState(() => ({
    dailySalary: String(savedSettings.dailySalary),
    mealAllowance: String(savedSettings.mealAllowance),
    bonusPerBottle: String(savedSettings.bonusPerBottle)
  }));

  useEffect(() => {
    setRateDraft({
      dailySalary: String(savedSettings.dailySalary),
      mealAllowance: String(savedSettings.mealAllowance),
      bonusPerBottle: String(savedSettings.bonusPerBottle)
    });
  }, [savedSettings.dailySalary, savedSettings.mealAllowance, savedSettings.bonusPerBottle]);

  const activeRates = useMemo(
    () => normalizePayrollSettings({
      dailySalary: rateDraft.dailySalary === '' ? 0 : rateDraft.dailySalary,
      mealAllowance: rateDraft.mealAllowance === '' ? 0 : rateDraft.mealAllowance,
      bonusPerBottle: rateDraft.bonusPerBottle === '' ? 0 : rateDraft.bonusPerBottle
    }),
    [rateDraft]
  );

  const ratesChanged = (
    activeRates.dailySalary !== savedSettings.dailySalary ||
    activeRates.mealAllowance !== savedSettings.mealAllowance ||
    activeRates.bonusPerBottle !== savedSettings.bonusPerBottle
  );

  const isDefaultRates = (
    activeRates.dailySalary === DEFAULT_PAYROLL_SETTINGS.dailySalary &&
    activeRates.mealAllowance === DEFAULT_PAYROLL_SETTINGS.mealAllowance &&
    activeRates.bonusPerBottle === DEFAULT_PAYROLL_SETTINGS.bonusPerBottle
  );

  const [period, setPeriod] = useState('month');
  const [customStart, setCustomStart] = useState(() => `${today.slice(0, 7)}-01`);
  const [customEnd, setCustomEnd] = useState(today);
  const [selectedIds, setSelectedIds] = useState([]);
  const [expandedIds, setExpandedIds] = useState({});

  const range = useMemo(() => {
    if (period === 'all') {
      return { start: '', end: '', label: 'Semua tanggal' };
    }
    return getPeriodRange(period, customStart, customEnd, today, reports);
  }, [period, customStart, customEnd, today, reports]);

  const allEmployees = useMemo(() => {
    const known = employees.map(emp => ({ ...emp }));
    const seenNames = new Set(
      known.map(emp => String(emp.name || '').trim().toLocaleLowerCase('id-ID')).filter(Boolean)
    );
    reports.forEach(report => {
      (report.employeeNames || []).forEach((rawName, idx) => {
        const clean = String(rawName || '').trim();
        const key = clean.toLocaleLowerCase('id-ID');
        if (!clean || seenNames.has(key)) return;
        seenNames.add(key);
        const fallbackId = Array.isArray(report.employeeIds) && report.employeeIds[idx]
          ? report.employeeIds[idx]
          : `report-emp-${key}`;
        known.push({ id: fallbackId, name: clean, active: true, fromReportOnly: true });
      });
    });
    return known.sort((a, b) => {
      const aActive = a.active !== false ? 0 : 1;
      const bActive = b.active !== false ? 0 : 1;
      if (aActive !== bActive) return aActive - bActive;
      return String(a.name || '').localeCompare(String(b.name || ''), 'id-ID');
    });
  }, [employees, reports]);

  const employeePayrolls = useMemo(
    () => allEmployees.map(employee => calculateEmployeePayroll({
      employee,
      reports,
      startDate: range.start,
      endDate: range.end,
      settings: activeRates
    })),
    [allEmployees, reports, range.start, range.end, activeRates]
  );

  useEffect(() => {
    const validIds = new Set(allEmployees.map(emp => emp.id));
    setSelectedIds(prev => prev.filter(id => validIds.has(id)));
  }, [allEmployees]);

  const toggleEmployee = id => {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]));
  };

  const selectAllEmployees = () => {
    setSelectedIds(allEmployees.map(emp => emp.id));
  };

  const clearSelection = () => {
    setSelectedIds([]);
  };

  const selectedPayrolls = useMemo(
    () => employeePayrolls.filter(item => selectedIds.includes(item.employee.id)),
    [employeePayrolls, selectedIds]
  );

  const totals = useMemo(() => selectedPayrolls.reduce((acc, item) => {
    acc.workDays += item.workDays;
    acc.bottlesSold += item.bottlesSold;
    acc.baseSalary += item.baseSalary;
    acc.mealTotal += item.mealTotal;
    acc.bonusTotal += item.bonusTotal;
    acc.totalSalary += item.totalSalary;
    return acc;
  }, {
    workDays: 0,
    bottlesSold: 0,
    baseSalary: 0,
    mealTotal: 0,
    bonusTotal: 0,
    totalSalary: 0
  }), [selectedPayrolls]);

  const handleSaveRates = () => {
    onSaveSettings?.(activeRates);
  };

  const handleResetRates = () => {
    setRateDraft({
      dailySalary: String(DEFAULT_PAYROLL_SETTINGS.dailySalary),
      mealAllowance: String(DEFAULT_PAYROLL_SETTINGS.mealAllowance),
      bonusPerBottle: String(DEFAULT_PAYROLL_SETTINGS.bonusPerBottle)
    });
    onSaveSettings?.({ ...DEFAULT_PAYROLL_SETTINGS });
  };

  const periodText = range.start && range.end
    ? (range.start === range.end ? formatDate(range.start) : `${formatDate(range.start)} – ${formatDate(range.end)}`)
    : 'Semua tanggal';

  const exportFilename = range.start && range.end
    ? `gaji-karyawan-${range.start}-${range.end}.csv`
    : 'gaji-karyawan-semua-tanggal.csv';

  const toggleDetails = id => {
    setExpandedIds(prev => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="payroll-layout">
      {/* Pengaturan Tarif Gaji (Dapat Diedit) */}
      <section className="panel payroll-settings-panel">
        <div className="payroll-panel-head">
          <div className="payroll-title-group">
            <div className="settings-icon green">
              <Coins size={20} />
            </div>
            <div>
              <h2>Tarif Gaji Karyawan</h2>
              <p>Ubah nominal gaji harian, upah makan, atau bonus penjualan per botol. Perhitungan otomatis menyesuaikan.</p>
            </div>
          </div>
          <div className="payroll-rate-actions">
            <button
              type="button"
              className="btn btn-ghost"
              disabled={isDefaultRates && !ratesChanged}
              onClick={handleResetRates}
            >
              <RotateCcw size={14} /> Reset default
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!ratesChanged}
              onClick={handleSaveRates}
            >
              <Check size={15} /> Simpan tarif
            </button>
          </div>
        </div>

        <div className="payroll-rate-grid">
          <RateField
            label="Gaji harian (Rp)"
            suffix={`Default: ${rupiah(DEFAULT_PAYROLL_SETTINGS.dailySalary)} / hari`}
            value={rateDraft.dailySalary}
            onChange={val => setRateDraft(prev => ({ ...prev, dailySalary: val }))}
          />
          <RateField
            label="Upah makan (Rp)"
            suffix={`Default: ${rupiah(DEFAULT_PAYROLL_SETTINGS.mealAllowance)} / hari`}
            value={rateDraft.mealAllowance}
            onChange={val => setRateDraft(prev => ({ ...prev, mealAllowance: val }))}
          />
          <RateField
            label="Bonus per botol (Rp)"
            suffix={`Default: ${rupiah(DEFAULT_PAYROLL_SETTINGS.bonusPerBottle)} / botol`}
            value={rateDraft.bonusPerBottle}
            onChange={val => setRateDraft(prev => ({ ...prev, bonusPerBottle: val }))}
          />
        </div>
      </section>

      {/* Pilih Periode & Karyawan yang Mau Digaji */}
      <section className="panel payroll-picker-panel">
        <div className="payroll-panel-head">
          <div className="payroll-title-group">
            <div className="settings-icon">
              <Users size={20} />
            </div>
            <div>
              <h2>Pilih Karyawan &amp; Periode</h2>
              <p>Pilih satu atau beberapa karyawan untuk mendeteksi hari kerja, jumlah botol terjual, dan total gaji otomatis.</p>
            </div>
          </div>
          {allEmployees.length > 0 && (
            <div className="payroll-rate-actions">
              <button type="button" className="btn btn-secondary" onClick={selectAllEmployees}>
                <CheckSquare size={14} /> Pilih semua
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={!selectedIds.length}
                onClick={clearSelection}
              >
                <Square size={14} /> Hapus pilihan
              </button>
            </div>
          )}
        </div>

        <div className="period-toolbar payroll-period-bar" aria-label="Filter periode gaji">
          <div className="period-pills">
            {PAYROLL_PERIODS.map(opt => (
              <button
                key={opt.id}
                type="button"
                className={`period-pill ${period === opt.id ? 'active' : ''}`}
                onClick={() => setPeriod(opt.id)}
              >
                {opt.id === 'custom' && <Calendar size={14} />}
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
                Periode: <strong>{periodText}</strong>
              </span>
            )}
          </div>
        </div>

        {employeePayrolls.length ? (
          <div className="payroll-employee-grid">
            {employeePayrolls.map(item => {
              const emp = item.employee;
              const checked = selectedIds.includes(emp.id);
              return (
                <label
                  key={emp.id}
                  className={`payroll-employee-card ${checked ? 'selected' : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleEmployee(emp.id)}
                  />
                  <span className="employee-choice-avatar">
                    {String(emp.name || '?').trim().charAt(0).toUpperCase()}
                  </span>
                  <div className="payroll-employee-meta">
                    <div className="payroll-employee-name-row">
                      <strong>{emp.name}</strong>
                      {emp.active === false && <span className="pill gray">Diarsipkan</span>}
                    </div>
                    <small>
                      {item.workDays > 0
                        ? `${item.workDays} hari · ${item.bottlesSold.toLocaleString('id-ID')} botol`
                        : 'Belum ada laporan di periode ini'}
                    </small>
                  </div>
                  <span className="payroll-employee-preview">
                    {rupiah(item.totalSalary)}
                  </span>
                </label>
              );
            })}
          </div>
        ) : (
          <div className="employee-empty">
            <Users size={18} />
            <span>Belum ada karyawan terdaftar. Tambahkan karyawan melalui menu Produk dan Karyawan.</span>
          </div>
        )}
      </section>

      {/* Hasil Perhitungan Gaji Otomatis */}
      <section className="panel payroll-results-panel">
        <div className="payroll-panel-head">
          <div className="payroll-title-group">
            <div className="settings-icon green">
              <Wallet size={20} />
            </div>
            <div>
              <h2>Rincian Gaji Karyawan</h2>
              <p>
                {selectedPayrolls.length
                  ? `${selectedPayrolls.length} karyawan dipilih · Periode ${periodText}`
                  : 'Pilih karyawan pada daftar di atas untuk melihat rincian gaji otomatis.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={!selectedPayrolls.length}
            onClick={() => downloadPayrollCsv(selectedPayrolls, periodText, exportFilename)}
          >
            <Download size={15} /> Ekspor CSV Gaji
          </button>
        </div>

        {selectedPayrolls.length ? (
          <>
            <div className="report-summary-grid payroll-summary-grid">
              <div className="summary-card">
                <span>Karyawan dipilih</span>
                <strong>{selectedPayrolls.length} orang</strong>
              </div>
              <div className="summary-card">
                <span>Total hari kerja</span>
                <strong>{totals.workDays.toLocaleString('id-ID')} hari</strong>
              </div>
              <div className="summary-card">
                <span>Total botol terjual</span>
                <strong>{totals.bottlesSold.toLocaleString('id-ID')} botol</strong>
              </div>
              <div className="summary-card payroll-grand-card">
                <span>Total gaji dibayarkan</span>
                <strong>{rupiah(totals.totalSalary)}</strong>
              </div>
            </div>

            <div className="payroll-breakdown-list">
              {selectedPayrolls.map(item => {
                const emp = item.employee;
                const isExpanded = Boolean(expandedIds[emp.id]);
                return (
                  <article className="payroll-breakdown-card" key={emp.id}>
                    <div className="payroll-breakdown-head">
                      <div className="payroll-breakdown-identity">
                        <span className="employee-choice-avatar">
                          {String(emp.name || '?').trim().charAt(0).toUpperCase()}
                        </span>
                        <div>
                          <strong>{emp.name}</strong>
                          <small>
                            {item.workDays} hari kerja · {item.reportCount} laporan · {item.bottlesSold.toLocaleString('id-ID')} botol terjual
                          </small>
                        </div>
                      </div>
                      <div className="payroll-breakdown-total">
                        <span>Total Gaji</span>
                        <strong>{rupiah(item.totalSalary)}</strong>
                      </div>
                    </div>

                    <div className="payroll-components-grid">
                      <div className="payroll-component-box">
                        <span>Gaji harian</span>
                        <strong>{rupiah(item.baseSalary)}</strong>
                        <small>{item.workDays} hari × {rupiah(item.rates.dailySalary)}</small>
                      </div>
                      <div className="payroll-component-box">
                        <span>Upah makan</span>
                        <strong>{rupiah(item.mealTotal)}</strong>
                        <small>{item.workDays} hari × {rupiah(item.rates.mealAllowance)}</small>
                      </div>
                      <div className="payroll-component-box">
                        <span>Bonus penjualan</span>
                        <strong>{rupiah(item.bonusTotal)}</strong>
                        <small>{item.bottlesSold.toLocaleString('id-ID')} botol × {rupiah(item.rates.bonusPerBottle)}</small>
                      </div>
                    </div>

                    {item.dailyDetails.length > 0 && (
                      <div className="payroll-days-wrap">
                        <button
                          type="button"
                          className="text-button payroll-days-toggle"
                          onClick={() => toggleDetails(emp.id)}
                        >
                          {isExpanded ? 'Sembunyikan rincian tanggal' : `Lihat rincian ${item.dailyDetails.length} hari bertugas`}
                        </button>
                        {isExpanded && (
                          <div className="payroll-days-list">
                            {item.dailyDetails.map(day => (
                              <div className="payroll-day-chip" key={day.date}>
                                <strong>{formatDate(day.date)}</strong>
                                <span>
                                  {day.bottlesSold.toLocaleString('id-ID')} botol
                                  {day.reportCount > 1 ? ` · ${day.reportCount} laporan` : ''}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </>
        ) : (
          <div className="dash-empty payroll-empty-state">
            <strong>Belum ada karyawan yang dipilih</strong>
            <p>Centang atau klik nama karyawan pada daftar di atas untuk menghitung gaji harian, uang makan, dan bonus per botol secara otomatis.</p>
          </div>
        )}
      </section>
    </div>
  );
}
