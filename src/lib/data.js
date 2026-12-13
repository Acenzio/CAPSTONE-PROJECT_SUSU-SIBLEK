export const rupiah = (value = 0) => new Intl.NumberFormat('id-ID', {
  style: 'currency', currency: 'IDR', maximumFractionDigits: 0
}).format(Number(value) || 0);

export const compactRupiah = (value = 0) => {
  const n = Number(value) || 0;
  if (n >= 1_000_000) return `Rp${(n / 1_000_000).toFixed(1).replace('.', ',')} jt`;
  if (n >= 1000) return `Rp${Math.round(n / 1000)} rb`;
  return rupiah(n);
};

export const formatDate = (date) => {
  if (!date) return '-';
  const d = new Date(`${date}T00:00:00`);
  return new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }).format(d);
};

export const dateISO = (d = new Date()) => {
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};

export const createReportId = () => {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `report-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
};


export const getProductSalesLines = (report = {}) => {
  const dynamicLines = Array.isArray(report.productSales) ? report.productSales : [];
  const lines = dynamicLines.length ? dynamicLines.map(line => {
    const cashQty = Number(line.cashQty || 0);
    const qrisQty = Number(line.qrisQty || 0);
    const price = Number(line.price || 0);
    return {
      productId: line.productId || line.id || '',
      productName: line.productName || line.name || 'Produk',
      unit: line.unit || 'unit',
      price,
      cashQty,
      qrisQty,
      quantity: cashQty + qrisQty,
      cashAmount: cashQty * price,
      qrisAmount: qrisQty * price,
      revenue: (cashQty + qrisQty) * price
    };
  }) : [
    {
      productId: 'susu', productName: 'Susu Siblek', unit: 'gelas',
      price: Number(report.susuCashPrice ?? report.susuQrisPrice ?? 10000),
      cashQty: Number(report.susuCashQty || 0), qrisQty: Number(report.susuQrisQty || 0)
    },
    {
      productId: 'roti', productName: 'Roti', unit: 'buah',
      price: Number(report.rotiCashPrice ?? report.rotiQrisPrice ?? 5000),
      cashQty: Number(report.rotiCashQty || 0), qrisQty: Number(report.rotiQrisQty || 0)
    }
  ].map(line => ({
    ...line,
    quantity: line.cashQty + line.qrisQty,
    cashAmount: line.cashQty * line.price,
    qrisAmount: line.qrisQty * line.price,
    revenue: (line.cashQty + line.qrisQty) * line.price
  }));

  // Penjualan susu RSU tetap dicatat sebagai bagian dari produk susu.
  const rsuQuantity = report.susuRsuMode === 'QTY' ? Number(report.susuRsuQty || 0) : 0;
  const rsuAmount = report.susuRsuMode === 'NOMINAL'
    ? Number(report.susuRsuNominal || 0)
    : rsuQuantity * Number(report.susuRsuPrice ?? 10000);
  if (rsuAmount || rsuQuantity) {
    const milk = lines.find(line => line.productId === 'susu' || line.productName.toLocaleLowerCase('id-ID').includes('susu'));
    if (milk) {
      milk.quantity += rsuQuantity;
      milk.revenue += rsuAmount;
      if (report.susuRsuPaymentMethod === 'QRIS') {
        milk.qrisAmount += rsuAmount;
      } else {
        milk.cashAmount += rsuAmount;
      }
    }
  }
  return lines;
};

export const getTotals = (r = {}) => {
  const rsu = r.susuRsuMode === 'NOMINAL'
    ? Number(r.susuRsuNominal || 0)
    : Number(r.susuRsuQty || 0) * Number(r.susuRsuPrice ?? 10000);
  const rsuCash = r.susuRsuPaymentMethod === 'CASH' ? rsu : 0;
  const rsuQris = r.susuRsuPaymentMethod === 'QRIS' ? rsu : 0;

  if (Array.isArray(r.productSales) && r.productSales.length) {
    const lines = r.productSales.map(line => {
      const price = Number(line.price || 0);
      const cashQty = Number(line.cashQty || 0);
      const qrisQty = Number(line.qrisQty || 0);
      return { productId: line.productId, productName: line.productName, unit: line.unit, price, cashQty, qrisQty,
        cash: cashQty * price, qris: qrisQty * price, quantity: cashQty + qrisQty };
    });
    const cash = lines.reduce((sum, line) => sum + line.cash, 0) + rsuCash;
    const qris = lines.reduce((sum, line) => sum + line.qris, 0) + rsuQris;
    const milkLine = lines.find(line => line.productId === 'susu' || String(line.productName || '').toLocaleLowerCase('id-ID').includes('susu'));
    const breadLine = lines.find(line => line.productId === 'roti' || String(line.productName || '').toLocaleLowerCase('id-ID').includes('roti'));
    return {
      cash, qris, total: cash + qris, rsu,
      milkQty: Number(milkLine?.quantity || 0) + (r.susuRsuMode === 'QTY' ? Number(r.susuRsuQty || 0) : 0),
      breadQty: Number(breadLine?.quantity || 0),
      items: lines.reduce((sum, line) => sum + line.quantity, 0) + (r.susuRsuMode === 'QTY' ? Number(r.susuRsuQty || 0) : (rsu > 0 ? 1 : 0)),
      productLines: lines
    };
  }

  const susuCash = Number(r.susuCashQty || 0) * Number(r.susuCashPrice ?? 10000);
  const susuQris = Number(r.susuQrisQty || 0) * Number(r.susuQrisPrice ?? 10000);
  const rotiCash = Number(r.rotiCashQty || 0) * Number(r.rotiCashPrice ?? 5000);
  const rotiQris = Number(r.rotiQrisQty || 0) * Number(r.rotiQrisPrice ?? 5000);
  return {
    susuCash, susuQris, rsu, rotiCash, rotiQris,
    cash: susuCash + rotiCash + rsuCash,
    qris: susuQris + rotiQris + rsuQris,
    total: susuCash + susuQris + rsu + rotiCash + rotiQris,
    milkQty: Number(r.susuCashQty || 0) + Number(r.susuQrisQty || 0) + (r.susuRsuMode === 'QTY' ? Number(r.susuRsuQty || 0) : 0),
    breadQty: Number(r.rotiCashQty || 0) + Number(r.rotiQrisQty || 0),
    items: Number(r.susuCashQty || 0) + Number(r.susuQrisQty || 0) + Number(r.rotiCashQty || 0) + Number(r.rotiQrisQty || 0) + (r.susuRsuMode === 'QTY' ? Number(r.susuRsuQty || 0) : (rsu > 0 ? 1 : 0))
  };
};

export const monthBounds = (date = new Date()) => {
  const start = new Date(date.getFullYear(), date.getMonth(), 1);
  const end = new Date(date.getFullYear(), date.getMonth() + 1, 0);
  return { start: dateISO(start), end: dateISO(end) };
};

export const toCsv = (rows) => {
  // Kumpulkan semua jenis produk yang ada di data laporan sebagai kolom terpisah
  const productColumns = [];
  const seenKeys = new Set();

  rows.forEach(r => {
    getProductSalesLines(r).forEach(line => {
      const key = `${line.productId || line.productName}::${line.unit || 'unit'}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        productColumns.push({
          key,
          productId: line.productId,
          productName: line.productName,
          unit: line.unit || 'unit',
          header: `${line.productName} (${line.unit || 'unit'})`
        });
      }
    });
  });

  const headers = [
    'No',
    'Tanggal',
    'Jam Input',
    'Karyawan',
    ...productColumns.map(col => col.header),
    'Stok Awal Susu (Liter)',
    'Sisa Susu (Liter)',
    'Pendapatan Cash',
    'Pendapatan QRIS',
    'Total Pendapatan',
    'Catatan'
  ];

  const values = rows.map((r, index) => {
    const t = getTotals(r);
    const lines = getProductSalesLines(r);
    const productValues = productColumns.map(col => {
      const match = lines.find(
        line => `${line.productId || line.productName}::${line.unit || 'unit'}` === col.key
      );
      return match ? Number(match.quantity || 0) : 0;
    });

    const timeLabel = r.createdAt
      ? new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' }).format(new Date(r.createdAt))
      : '-';

    return [
      index + 1,
      r.tanggal,
      timeLabel,
      (r.employeeNames || []).join(', ') || '-',
      ...productValues,
      r.stokAwalSusu || 0,
      r.sisaSusu || 0,
      t.cash,
      t.qris,
      t.total,
      r.catatan || '-'
    ];
  });

  return [headers, ...values]
    .map(row => row.map(v => `"${String(v ?? '').replaceAll('"', '""')}"`).join(','))
    .join('\r\n');
};

export const downloadCsv = (rows, filename = 'laporan-susu-siblek.csv') => {
  const blob = new Blob(['\ufeff', toCsv(rows)], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
};

export const normalizeReport = (row = {}) => {
  const tanggal = row.tanggal || row.date || '';
  const suppliedId = row.id || row.reportId || row.report_id;
  return {
  ...row,
  id: suppliedId || `legacy-${tanggal}`,
  tanggal,
  susuCashPrice: Number(row.susuCashPrice ?? 10000),
  susuQrisPrice: Number(row.susuQrisPrice ?? 10000),
  susuRsuMode: row.susuRsuMode || 'QTY',
  susuRsuPrice: Number(row.susuRsuPrice ?? 10000),
  susuRsuPaymentMethod: row.susuRsuPaymentMethod || 'CASH',
  rotiCashPrice: Number(row.rotiCashPrice ?? 5000),
  rotiQrisPrice: Number(row.rotiQrisPrice ?? 5000),
  source: row.source || 'android',
  syncStatus: 'synced'
  };
};

const isMilkLine = (line = {}) => {
  const id = String(line.productId || '').toLocaleLowerCase('id-ID');
  const name = String(line.productName || '').toLocaleLowerCase('id-ID');
  return id === 'susu' || name.includes('susu');
};

const isBreadLine = (line = {}) => {
  const id = String(line.productId || '').toLocaleLowerCase('id-ID');
  const name = String(line.productName || '').toLocaleLowerCase('id-ID');
  return id === 'roti' || name.includes('roti');
};

/**
 * Compute per-report revenue and quantity breakdown for dashboard cards, charts, and activity tables.
 */
export const getReportBreakdown = (report = {}) => {
  const totals = getTotals(report);
  const lines = getProductSalesLines(report);

  let susuRevenue = 0;
  let susuQty = 0;
  let rotiRevenue = 0;
  let rotiQty = 0;
  let otherRevenue = 0;
  let otherQty = 0;

  lines.forEach(line => {
    const rev = Number(line.revenue || 0);
    const qty = Number(line.quantity || 0);
    if (isMilkLine(line)) {
      susuRevenue += rev;
      susuQty += qty;
    } else if (isBreadLine(line)) {
      rotiRevenue += rev;
      rotiQty += qty;
    } else {
      otherRevenue += rev;
      otherQty += qty;
    }
  });

  // Fallback for legacy RSU-only reports where no milk line matched
  const accounted = susuRevenue + rotiRevenue + otherRevenue;
  if (totals.total > accounted) {
    susuRevenue += totals.total - accounted;
  }

  return {
    total: totals.total,
    cash: totals.cash,
    qris: totals.qris,
    susuRevenue,
    susuQty,
    rotiRevenue,
    rotiQty,
    otherRevenue,
    otherQty,
    items: totals.items,
  };
};

const shiftDateISO = (isoDate, deltaDays) => {
  const d = new Date(`${isoDate}T00:00:00`);
  d.setDate(d.getDate() + deltaDays);
  return dateISO(d);
};

const getExtendedEndDate = (referenceDate, reports = [], maxForwardDays = 31) => {
  const maxAllowed = shiftDateISO(referenceDate, maxForwardDays);
  return reports.reduce((end, report) => {
    const date = report?.tanggal;
    if (date && date > end && date <= maxAllowed) return date;
    return end;
  }, referenceDate);
};

/**
 * Resolve start and end ISO dates (inclusive) for a dashboard period filter.
 */
export const getPeriodRange = (period, customStart, customEnd, referenceDate = dateISO(), reports = []) => {
  if (period === 'today') {
    return { start: referenceDate, end: referenceDate, label: 'Hari Ini' };
  }
  if (period === '7d') {
    return {
      start: shiftDateISO(referenceDate, -6),
      end: getExtendedEndDate(referenceDate, reports),
      label: '7 Hari Terakhir'
    };
  }
  if (period === '30d') {
    return {
      start: shiftDateISO(referenceDate, -29),
      end: getExtendedEndDate(referenceDate, reports),
      label: '30 Hari Terakhir'
    };
  }
  if (period === 'month') {
    const ref = new Date(`${referenceDate}T00:00:00`);
    const monthStart = dateISO(new Date(ref.getFullYear(), ref.getMonth(), 1));
    const monthPrefix = referenceDate.slice(0, 7);
    const monthEnd = reports.reduce((end, report) => {
      const date = report?.tanggal;
      if (date && date.startsWith(monthPrefix) && date > end) return date;
      return end;
    }, referenceDate);
    return { start: monthStart, end: monthEnd, label: 'Bulan Ini' };
  }
  const start = customStart || referenceDate;
  const end = customEnd || start;
  return start <= end
    ? { start, end, label: start === end ? formatDate(start) : `${formatDate(start)} – ${formatDate(end)}` }
    : { start: end, end: start, label: `${formatDate(end)} – ${formatDate(start)}` };
};

/**
 * Aggregate reports into a continuous daily series between startDate and endDate (inclusive).
 */
export const buildSalesSeries = (reports = [], startDate, endDate) => {
  if (!startDate || !endDate || startDate > endDate) return [];

  const byDate = new Map();
  reports.forEach(report => {
    const key = report.tanggal;
    if (!key || key < startDate || key > endDate) return;
    const b = getReportBreakdown(report);
    const prev = byDate.get(key) || {
      total: 0, susu: 0, susuQty: 0, roti: 0, rotiQty: 0,
      other: 0, cash: 0, qris: 0, transactions: 0,
    };
    prev.total += b.total;
    prev.susu += b.susuRevenue;
    prev.susuQty += b.susuQty;
    prev.roti += b.rotiRevenue;
    prev.rotiQty += b.rotiQty;
    prev.other += b.otherRevenue;
    prev.cash += b.cash;
    prev.qris += b.qris;
    prev.transactions += 1;
    byDate.set(key, prev);
  });

  const series = [];
  const cursor = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  const shortFmt = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' });
  const fullFmt = new Intl.DateTimeFormat('id-ID', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
  let guard = 0;

  while (cursor <= end && guard < 366) {
    const key = dateISO(cursor);
    const agg = byDate.get(key) || {
      total: 0, susu: 0, susuQty: 0, roti: 0, rotiQty: 0,
      other: 0, cash: 0, qris: 0, transactions: 0,
    };
    series.push({
      date: key,
      shortDate: shortFmt.format(cursor),
      dayNumber: String(cursor.getDate()),
      fullDate: fullFmt.format(cursor),
      ...agg,
    });
    cursor.setDate(cursor.getDate() + 1);
    guard += 1;
  }

  return series;
};

/**
 * Summarize an array of reports for the 4 dashboard KPI cards.
 */
export const summarizeReports = (reports = []) => reports.reduce((acc, report) => {
  const b = getReportBreakdown(report);
  acc.totalSales += b.total;
  acc.susuSales += b.susuRevenue;
  acc.susuQty += b.susuQty;
  acc.rotiSales += b.rotiRevenue;
  acc.rotiQty += b.rotiQty;
  acc.otherSales += b.otherRevenue;
  acc.cashSales += b.cash;
  acc.qrisSales += b.qris;
  acc.transactionCount += 1;
  return acc;
}, {
  totalSales: 0,
  susuSales: 0,
  susuQty: 0,
  rotiSales: 0,
  rotiQty: 0,
  otherSales: 0,
  cashSales: 0,
  qrisSales: 0,
  transactionCount: 0,
});

export const DEFAULT_PAYROLL_SETTINGS = {
  dailySalary: 30000,
  mealAllowance: 7000,
  bonusPerBottle: 500,
};

const toNonNegativeInt = (value, fallback) => {
  if (value === '' || value === null || value === undefined) return fallback;
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? Math.trunc(num) : fallback;
};

export const normalizePayrollSettings = (settings = {}) => ({
  dailySalary: toNonNegativeInt(settings?.dailySalary, DEFAULT_PAYROLL_SETTINGS.dailySalary),
  mealAllowance: toNonNegativeInt(settings?.mealAllowance, DEFAULT_PAYROLL_SETTINGS.mealAllowance),
  bonusPerBottle: toNonNegativeInt(settings?.bonusPerBottle, DEFAULT_PAYROLL_SETTINGS.bonusPerBottle),
});

export const reportMatchesEmployee = (report = {}, employee = {}) => {
  const empId = String(employee.id || '').trim();
  const empName = String(employee.name || '').trim().toLocaleLowerCase('id-ID');
  const ids = Array.isArray(report.employeeIds) ? report.employeeIds : [];
  const names = Array.isArray(report.employeeNames) ? report.employeeNames : [];
  if (empId && ids.includes(empId)) return true;
  if (!empName) return false;
  return names.some(name => String(name || '').trim().toLocaleLowerCase('id-ID') === empName);
};

/**
 * Calculate automatic daily salary, meal allowance, and per-bottle bonus for an employee.
 */
export const calculateEmployeePayroll = ({
  employee,
  reports = [],
  startDate = '',
  endDate = '',
  settings = DEFAULT_PAYROLL_SETTINGS,
}) => {
  const rates = normalizePayrollSettings(settings);
  const daysMap = new Map();

  reports.forEach(report => {
    const tanggal = report?.tanggal || '';
    if (!tanggal) return;
    if (startDate && tanggal < startDate) return;
    if (endDate && tanggal > endDate) return;
    if (!reportMatchesEmployee(report, employee)) return;

    const bottles = Math.max(0, Number(getReportBreakdown(report).susuQty || 0));
    const prev = daysMap.get(tanggal) || { date: tanggal, reportCount: 0, bottlesSold: 0 };
    prev.reportCount += 1;
    prev.bottlesSold += bottles;
    daysMap.set(tanggal, prev);
  });

  const dailyDetails = [...daysMap.values()].sort((a, b) => b.date.localeCompare(a.date));
  const workDays = dailyDetails.length;
  const reportCount = dailyDetails.reduce((sum, day) => sum + day.reportCount, 0);
  const bottlesSold = dailyDetails.reduce((sum, day) => sum + day.bottlesSold, 0);

  const baseSalary = workDays * rates.dailySalary;
  const mealTotal = workDays * rates.mealAllowance;
  const bonusTotal = bottlesSold * rates.bonusPerBottle;
  const totalSalary = baseSalary + mealTotal + bonusTotal;

  return {
    employee,
    workDays,
    reportCount,
    bottlesSold,
    baseSalary,
    mealTotal,
    bonusTotal,
    totalSalary,
    dailyDetails,
    rates,
  };
};

export const downloadPayrollCsv = (payrolls = [], periodLabel = '', filename = 'gaji-karyawan.csv') => {
  const headers = [
    'Periode',
    'Karyawan',
    'Hari Kerja',
    'Jumlah Laporan',
    'Botol Terjual',
    'Gaji Harian (Rp)',
    'Total Gaji Harian (Rp)',
    'Upah Makan/Hari (Rp)',
    'Total Upah Makan (Rp)',
    'Bonus/Botol (Rp)',
    'Total Bonus (Rp)',
    'Total Gaji (Rp)',
  ];
  const values = payrolls.map(item => [
    periodLabel,
    item.employee?.name || '',
    item.workDays,
    item.reportCount,
    item.bottlesSold,
    item.rates.dailySalary,
    item.baseSalary,
    item.rates.mealAllowance,
    item.mealTotal,
    item.rates.bonusPerBottle,
    item.bonusTotal,
    item.totalSalary,
  ]);
  const csv = [headers, ...values]
    .map(row => row.map(v => `"${String(v ?? '').replaceAll('"', '""')}"`).join(','))
    .join('\r\n');
  const blob = new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};