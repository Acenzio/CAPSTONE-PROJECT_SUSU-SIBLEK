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
  const headers = ['ID Laporan', 'Tanggal', 'Waktu input', 'Karyawan', 'Detail produk', 'Susu Cash (qty)', 'Susu QRIS (qty)', 'Susu RSU (mode)', 'Susu RSU (qty)', 'Susu RSU (nominal)', 'Roti Cash (qty)', 'Roti QRIS (qty)', 'Stok awal susu (liter)', 'Sisa susu (liter)', 'Pendapatan cash', 'Pendapatan QRIS', 'Total pendapatan', 'Catatan'];
  const values = rows.map(r => {
    const t = getTotals(r);
    const productDetails = getProductSalesLines(r).filter(line => line.quantity > 0 || line.revenue > 0).map(line => `${line.productName}: ${line.quantity} ${line.unit} @ ${line.price}`).join(' | ');
    return [r.id || '', r.tanggal, r.createdAt ? new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' }).format(new Date(r.createdAt)) : '', (r.employeeNames || []).join('; '), productDetails, r.susuCashQty || 0, r.susuQrisQty || 0, r.susuRsuMode || 'QTY', r.susuRsuQty || 0, r.susuRsuNominal || 0, r.rotiCashQty || 0, r.rotiQrisQty || 0, r.stokAwalSusu || 0, r.sisaSusu || 0, t.cash, t.qris, t.total, r.catatan || ''];
  });
  return [headers, ...values].map(row => row.map(v => `"${String(v ?? '').replaceAll('"', '""')}"`).join(',')).join('\r\n');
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
