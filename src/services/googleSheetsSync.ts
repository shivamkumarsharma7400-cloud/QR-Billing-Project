import {
  BillingMode,
  Invoice,
  InvoiceLineSnapshot,
  PaperWidthMm,
  PaymentMethod,
  PrinterConfig,
  Product,
  SavedCustomer,
  ShopProfile,
  TaxMode,
} from '../types/pos';
import { formatPaymentMethodLabel, formatPlainAmount } from '../utils/money';

/**
 * Copy-paste ready Google Apps Script (Code.gs) that any shopkeeper can paste into
 * Google Sheets -> Extensions -> Apps Script -> Deploy -> Web app (Anyone).
 * Automatically creates & syncs FIVE tabs:
 *   1. Products (with live stock)
 *   2. Customers (saved directory)
 *   3. Invoices (full lossless backup & restore)
 *   4. Business Analytics (KPIs + Daily Sales & Payment Breakdown with embedded charts)
 *   5. Business Details (shop name, address, phone, GSTIN, UPI ID, operator, footer)
 */
export const GOOGLE_APPS_SCRIPT_TEMPLATE = `/**
 * KartPOS — Google Sheets Sync Backend (Apps Script v3: 5 Tabs + Analytics Charts + Business Details)
 * 1. Open your Google Sheet -> Extensions -> Apps Script
 * 2. Delete existing code, paste this script, and click Save
 * 3. Click Deploy -> New deployment (or Manage deployments -> Edit -> New version) -> Web app
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 4. Copy the Web App URL and paste it in KartPOS -> Settings -> Sheet
 */

const SHEETS = {
  PRODUCTS: 'Products',
  CUSTOMERS: 'Customers',
  INVOICES: 'Invoices',
  ANALYTICS: 'Business Analytics',
  BUSINESS: 'Business Details',
};

const PRODUCT_HEADERS = [
  'id', 'name', 'barcode', 'alternateBarcodes', 'priceRupees',
  'taxRatePercent', 'taxMode', 'unit', 'hsnCode', 'category',
  'stockQty', 'lowStockThreshold', 'updatedAt'
];

const CUSTOMER_HEADERS = [
  'id', 'name', 'phone', 'gstin', 'address', 'notes',
  'totalBillsCount', 'totalSpentRupees', 'updatedAt'
];

const INVOICE_HEADERS = [
  'invoiceNumber', 'createdAt', 'billingMode', 'customerName', 'customerPhone',
  'paymentMethod', 'itemsCount', 'unitsCount', 'taxRupees', 'totalRupees',
  'itemsSummary', 'operatorName', 'invoiceJson'
];

const BUSINESS_HEADERS = ['field', 'value'];

function getOrCreateSheet(name, headers) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  if (headers && headers.length > 0) {
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(headers);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#ECECFA');
      sheet.setFrozenRows(1);
    } else {
      const existingWidth = sheet.getLastColumn();
      if (existingWidth < headers.length) {
        const missing = headers.slice(existingWidth);
        sheet.getRange(1, existingWidth + 1, 1, missing.length)
          .setValues([missing])
          .setFontWeight('bold')
          .setBackground('#ECECFA');
      }
    }
  }
  return sheet;
}

function readSheetObjects(sheet, headers) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];
  const colCount = Math.min(headers.length, Math.max(1, sheet.getLastColumn()));
  const values = sheet.getRange(2, 1, lastRow - 1, colCount).getValues();
  return values
    .filter(row => row.some(cell => String(cell).trim() !== ''))
    .map(row => {
      const obj = {};
      headers.forEach((h, i) => {
        const val = i < row.length ? row[i] : '';
        obj[h] = val instanceof Date ? val.toISOString() : val;
      });
      return obj;
    });
}

function writeSheetObjects(sheet, headers, rows) {
  const lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    sheet.getRange(2, 1, lastRow - 1, headers.length).clearContent();
  }
  if (!rows || rows.length === 0) return;
  const matrix = rows.map(item => headers.map(h => item[h] !== undefined && item[h] !== null ? item[h] : ''));
  sheet.getRange(2, 1, matrix.length, headers.length).setValues(matrix);
}

function readBusinessDetails(sheet) {
  const rows = readSheetObjects(sheet, BUSINESS_HEADERS);
  const details = {};
  rows.forEach(r => {
    const k = String(r.field || '').trim();
    if (k) details[k] = r.value !== undefined && r.value !== null ? String(r.value) : '';
  });
  return details;
}

function writeBusinessDetails(sheet, details) {
  if (!details || typeof details !== 'object') return;
  const rows = Object.keys(details).map(k => ({
    field: k,
    value: details[k] !== undefined && details[k] !== null ? String(details[k]) : '',
  }));
  writeSheetObjects(sheet, BUSINESS_HEADERS, rows);
}

function refreshBusinessAnalytics(ss, prodSheet, custSheet, invSheet) {
  let sheet = ss.getSheetByName(SHEETS.ANALYTICS);
  if (!sheet) {
    sheet = ss.insertSheet(SHEETS.ANALYTICS);
  }

  // Remove old charts before regenerating so charts never stack/duplicate
  sheet.getCharts().forEach(chart => sheet.removeChart(chart));
  sheet.clear();

  const products = readSheetObjects(prodSheet, PRODUCT_HEADERS);
  const customers = readSheetObjects(custSheet, CUSTOMER_HEADERS);
  const invoices = readSheetObjects(invSheet, INVOICE_HEADERS);

  let totalRevenue = 0;
  let totalTax = 0;
  const paymentStats = {
    'Cash': { bills: 0, sales: 0 },
    'Card': { bills: 0, sales: 0 },
    'UPI / QR': { bills: 0, sales: 0 },
  };
  const dailyMap = {};

  invoices.forEach(inv => {
    const amt = Number(inv.totalRupees) || 0;
    const tax = Number(inv.taxRupees) || 0;
    totalRevenue += amt;
    totalTax += tax;

    const pmRaw = String(inv.paymentMethod || 'Cash').toLowerCase();
    const pmKey = pmRaw.indexOf('card') >= 0 ? 'Card' : (pmRaw.indexOf('upi') >= 0 || pmRaw.indexOf('qr') >= 0 ? 'UPI / QR' : 'Cash');
    paymentStats[pmKey].bills += 1;
    paymentStats[pmKey].sales += amt;

    const dt = new Date(inv.createdAt);
    const dayKey = isNaN(dt.getTime())
      ? String(inv.createdAt || '').slice(0, 10) || 'Unknown'
      : Utilities.formatDate(dt, ss.getSpreadsheetTimeZone() || 'Asia/Kolkata', 'yyyy-MM-dd');
    if (!dailyMap[dayKey]) dailyMap[dayKey] = { bills: 0, sales: 0 };
    dailyMap[dayKey].bills += 1;
    dailyMap[dayKey].sales += amt;
  });

  let lowStockCount = 0;
  products.forEach(p => {
    const qty = Number(p.stockQty) || 0;
    const thr = Number(p.lowStockThreshold) || 5;
    if (qty <= thr) lowStockCount += 1;
  });

  const avgBill = invoices.length > 0 ? totalRevenue / invoices.length : 0;

  // Title Banner
  sheet.getRange('A1:C1').merge()
    .setValue('KartPOS — Business Analytics')
    .setFontWeight('bold')
    .setFontSize(14)
    .setFontColor('#FFFFFF')
    .setBackground('#3546FF');

  sheet.getRange('A2:C2').merge()
    .setValue('Updated: ' + new Date().toLocaleString())
    .setFontSize(9)
    .setFontColor('#5D5E6E')
    .setBackground('#F7F7FC');

  // KPI Summary Table
  sheet.getRange('A4:B4').setValues([['Business Metric', 'Value']])
    .setFontWeight('bold')
    .setBackground('#ECECFA');

  const kpiRows = [
    ['Total Sales (₹)', Number(totalRevenue.toFixed(2))],
    ['Total Invoices', invoices.length],
    ['Average Bill Value (₹)', Number(avgBill.toFixed(2))],
    ['Total GST Collected (₹)', Number(totalTax.toFixed(2))],
    ['Total Products', products.length],
    ['Low / Out-of-Stock Items', lowStockCount],
    ['Saved Customers', customers.length],
  ];
  sheet.getRange(5, 1, kpiRows.length, 2).setValues(kpiRows);

  // Payment Method Breakdown Table (Rows 13-16)
  sheet.getRange('A13:C13').setValues([['Payment Method', 'Bills', 'Sales (₹)']])
    .setFontWeight('bold')
    .setBackground('#ECECFA');

  const paymentRows = ['Cash', 'Card', 'UPI / QR'].map(m => [
    m,
    paymentStats[m].bills,
    Number(paymentStats[m].sales.toFixed(2)),
  ]);
  sheet.getRange(14, 1, paymentRows.length, 3).setValues(paymentRows);

  // Daily Sales Table (Row 19+)
  const dailyHeaderRow = 19;
  sheet.getRange(dailyHeaderRow, 1, 1, 3)
    .setValues([['Date', 'Bills', 'Sales (₹)']])
    .setFontWeight('bold')
    .setBackground('#ECECFA');

  const sortedDays = Object.keys(dailyMap).sort().slice(-30);
  const dailyRows = sortedDays.length > 0
    ? sortedDays.map(d => [d, dailyMap[d].bills, Number(dailyMap[d].sales.toFixed(2))])
    : [['No sales yet', 0, 0]];

  sheet.getRange(dailyHeaderRow + 1, 1, dailyRows.length, 3).setValues(dailyRows);

  // Column sizing
  sheet.setColumnWidth(1, 210);
  sheet.setColumnWidth(2, 110);
  sheet.setColumnWidth(3, 120);

  // Chart 1: Daily Sales Column Graph
  const dailyChart = sheet.newChart()
    .setChartType(Charts.ChartType.COLUMN)
    .addRange(sheet.getRange(dailyHeaderRow, 1, dailyRows.length + 1, 1))
    .addRange(sheet.getRange(dailyHeaderRow, 3, dailyRows.length + 1, 1))
    .setPosition(2, 5, 10, 0)
    .setOption('title', 'Daily Sales Trend (₹)')
    .setOption('colors', ['#3546FF'])
    .setOption('legend', { position: 'none' })
    .setOption('width', 520)
    .setOption('height', 290)
    .build();
  sheet.insertChart(dailyChart);

  // Chart 2: Sales by Payment Method Pie/Donut Graph
  const paymentChart = sheet.newChart()
    .setChartType(Charts.ChartType.PIE)
    .addRange(sheet.getRange('A13:A16'))
    .addRange(sheet.getRange('C13:C16'))
    .setPosition(18, 5, 10, 0)
    .setOption('title', 'Sales by Payment Method (₹)')
    .setOption('pieHole', 0.42)
    .setOption('colors', ['#3546FF', '#16A34A', '#7C3AED'])
    .setOption('width', 520)
    .setOption('height', 280)
    .build();
  sheet.insertChart(paymentChart);
}

function jsonOut(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const action = (e && e.parameter && e.parameter.action) ? e.parameter.action : 'ping';
    const prodSheet = getOrCreateSheet(SHEETS.PRODUCTS, PRODUCT_HEADERS);
    const custSheet = getOrCreateSheet(SHEETS.CUSTOMERS, CUSTOMER_HEADERS);
    const invSheet = getOrCreateSheet(SHEETS.INVOICES, INVOICE_HEADERS);
    const bizSheet = getOrCreateSheet(SHEETS.BUSINESS, BUSINESS_HEADERS);
    refreshBusinessAnalytics(ss, prodSheet, custSheet, invSheet);

    if (action === 'pull') {
      return jsonOut({
        ok: true,
        scriptVersion: 3,
        sheetTitle: ss.getName(),
        products: readSheetObjects(prodSheet, PRODUCT_HEADERS),
        customers: readSheetObjects(custSheet, CUSTOMER_HEADERS),
        invoices: readSheetObjects(invSheet, INVOICE_HEADERS),
        businessDetails: readBusinessDetails(bizSheet),
        counts: {
          products: Math.max(0, prodSheet.getLastRow() - 1),
          customers: Math.max(0, custSheet.getLastRow() - 1),
          invoices: Math.max(0, invSheet.getLastRow() - 1),
        },
      });
    }

    return jsonOut({
      ok: true,
      scriptVersion: 3,
      sheetTitle: ss.getName(),
      counts: {
        products: Math.max(0, prodSheet.getLastRow() - 1),
        customers: Math.max(0, custSheet.getLastRow() - 1),
        invoices: Math.max(0, invSheet.getLastRow() - 1),
      },
    });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const body = JSON.parse((e && e.postData && e.postData.contents) ? e.postData.contents : '{}');
    const action = body.action || 'sync_all';

    const prodSheet = getOrCreateSheet(SHEETS.PRODUCTS, PRODUCT_HEADERS);
    const custSheet = getOrCreateSheet(SHEETS.CUSTOMERS, CUSTOMER_HEADERS);
    const invSheet = getOrCreateSheet(SHEETS.INVOICES, INVOICE_HEADERS);
    const bizSheet = getOrCreateSheet(SHEETS.BUSINESS, BUSINESS_HEADERS);

    if (Array.isArray(body.products)) {
      writeSheetObjects(prodSheet, PRODUCT_HEADERS, body.products);
    }

    if (Array.isArray(body.customers)) {
      writeSheetObjects(custSheet, CUSTOMER_HEADERS, body.customers);
    }

    if (body.businessDetails && typeof body.businessDetails === 'object') {
      writeBusinessDetails(bizSheet, body.businessDetails);
    }

    if (body.invoice) {
      const inv = body.invoice;
      invSheet.appendRow(INVOICE_HEADERS.map(h => inv[h] !== undefined && inv[h] !== null ? inv[h] : ''));
    } else if (action === 'sync_all' && Array.isArray(body.invoices) && body.invoices.length > 0) {
      const existing = readSheetObjects(invSheet, INVOICE_HEADERS);
      const rowIndexByNum = {};
      existing.forEach((r, idx) => {
        rowIndexByNum[String(r.invoiceNumber)] = { rowNum: idx + 2, hasJson: String(r.invoiceJson || '').trim() !== '' };
      });
      body.invoices.forEach(inv => {
        const key = String(inv.invoiceNumber);
        const match = rowIndexByNum[key];
        if (!match) {
          invSheet.appendRow(INVOICE_HEADERS.map(h => inv[h] !== undefined && inv[h] !== null ? inv[h] : ''));
        } else if (!match.hasJson && inv.invoiceJson) {
          invSheet.getRange(match.rowNum, INVOICE_HEADERS.length).setValue(inv.invoiceJson);
        }
      });
    }

    refreshBusinessAnalytics(ss, prodSheet, custSheet, invSheet);

    return jsonOut({
      ok: true,
      scriptVersion: 3,
      sheetTitle: ss.getName(),
      syncedAt: new Date().toISOString(),
      counts: {
        products: Math.max(0, prodSheet.getLastRow() - 1),
        customers: Math.max(0, custSheet.getLastRow() - 1),
        invoices: Math.max(0, invSheet.getLastRow() - 1),
      },
    });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  }
}
`;

export function isValidAppsScriptUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl.trim());
    return (
      u.protocol === 'https:' &&
      (u.hostname === 'script.google.com' || u.hostname === 'script.googleusercontent.com')
    );
  } catch {
    return false;
  }
}

function serializeProductRow(p: Product) {
  return {
    id: p.id,
    name: p.name,
    barcode: String(p.barcode),
    alternateBarcodes: (p.alternateBarcodes || []).join(', '),
    priceRupees: Number((p.pricePaise / 100).toFixed(2)),
    taxRatePercent: Number((p.taxRateBps / 100).toFixed(2)),
    taxMode: p.taxMode,
    unit: p.unit,
    hsnCode: p.hsnCode || '',
    category: p.category || '',
    stockQty: Math.max(0, Math.round(p.stockQty ?? 0)),
    lowStockThreshold: Math.max(0, Math.round(p.lowStockThreshold ?? 5)),
    updatedAt: p.updatedAt,
  };
}

function deserializeProductRow(row: Record<string, unknown>, idx: number): Product | null {
  const name = String(row.name ?? '').trim();
  const barcode = String(row.barcode ?? '').trim();
  if (!name || !barcode) return null;

  const priceNum = Number(row.priceRupees);
  const pricePaise = Number.isFinite(priceNum) ? Math.max(0, Math.round(priceNum * 100)) : 0;
  const taxNum = Number(row.taxRatePercent);
  const taxRateBps = Number.isFinite(taxNum) ? Math.max(0, Math.round(taxNum * 100)) : 0;
  const taxMode: TaxMode =
    String(row.taxMode).toLowerCase() === 'exclusive' ? 'exclusive' : 'inclusive';
  const stockNum = Number(row.stockQty);
  const lowNum = Number(row.lowStockThreshold);
  const alts = String(row.alternateBarcodes ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  return {
    id: String(row.id || `sheet-prod-${idx}-${barcode}`),
    name,
    barcode,
    alternateBarcodes: alts,
    pricePaise,
    taxRateBps,
    taxMode,
    unit: String(row.unit || 'pc').trim() || 'pc',
    hsnCode: String(row.hsnCode || '').trim() || undefined,
    category: String(row.category || '').trim() || undefined,
    stockQty: Number.isFinite(stockNum) ? Math.max(0, Math.round(stockNum)) : 0,
    lowStockThreshold: Number.isFinite(lowNum) ? Math.max(0, Math.round(lowNum)) : 5,
    isDemoFixture: false,
    updatedAt: String(row.updatedAt || new Date().toISOString()),
  };
}

function serializeCustomerRow(c: SavedCustomer) {
  return {
    id: c.id,
    name: c.name,
    phone: String(c.phone || ''),
    gstin: c.gstin || '',
    address: c.address || '',
    notes: c.notes || '',
    totalBillsCount: c.totalBillsCount || 0,
    totalSpentRupees: Number(((c.totalSpentPaise || 0) / 100).toFixed(2)),
    updatedAt: c.updatedAt,
  };
}

function deserializeCustomerRow(row: Record<string, unknown>, idx: number): SavedCustomer | null {
  const name = String(row.name ?? '').trim();
  if (!name) return null;
  const spentNum = Number(row.totalSpentRupees);
  const billsNum = Number(row.totalBillsCount);
  return {
    id: String(row.id || `sheet-cust-${idx}-${Date.now()}`),
    name,
    phone: String(row.phone ?? '').trim(),
    gstin: String(row.gstin ?? '').trim() || undefined,
    address: String(row.address ?? '').trim() || undefined,
    notes: String(row.notes ?? '').trim() || undefined,
    totalBillsCount: Number.isFinite(billsNum) ? Math.max(0, Math.round(billsNum)) : 0,
    totalSpentPaise: Number.isFinite(spentNum) ? Math.max(0, Math.round(spentNum * 100)) : 0,
    updatedAt: String(row.updatedAt || new Date().toISOString()),
  };
}

function serializeBusinessDetails(
  shopProfile?: ShopProfile,
  printerConfig?: PrinterConfig
): Record<string, string | number> | undefined {
  if (!shopProfile) return undefined;
  return {
    shopName: shopProfile.shopName,
    address: shopProfile.address,
    phone: shopProfile.phone,
    gstin: shopProfile.gstin,
    upiId: shopProfile.upiId,
    upiPayeeName: shopProfile.upiPayeeName,
    operatorName: shopProfile.operatorName,
    invoicePrefix: shopProfile.invoicePrefix,
    nextInvoiceSequence: shopProfile.nextInvoiceSequence,
    footerNote: shopProfile.footerNote,
    paperWidthMm: printerConfig?.paperWidthMm ?? 58,
  };
}

function deserializeBusinessDetails(raw: unknown): {
  shopPatch?: Partial<ShopProfile>;
  paperWidthMm?: PaperWidthMm;
} {
  if (!raw || typeof raw !== 'object') return {};
  const obj = raw as Record<string, unknown>;
  const keys = Object.keys(obj);
  if (keys.length === 0) return {};

  const shopPatch: Partial<ShopProfile> = {};
  if (typeof obj.shopName === 'string' && obj.shopName.trim()) {
    shopPatch.shopName = obj.shopName.trim();
  }
  if (typeof obj.address === 'string') shopPatch.address = obj.address.trim();
  if (typeof obj.phone === 'string') shopPatch.phone = obj.phone.trim();
  if (typeof obj.gstin === 'string') shopPatch.gstin = obj.gstin.trim().toUpperCase();
  if (typeof obj.upiId === 'string') shopPatch.upiId = obj.upiId.trim();
  if (typeof obj.upiPayeeName === 'string' && obj.upiPayeeName.trim()) {
    shopPatch.upiPayeeName = obj.upiPayeeName.trim();
  }
  if (typeof obj.operatorName === 'string' && obj.operatorName.trim()) {
    shopPatch.operatorName = obj.operatorName.trim();
  }
  if (typeof obj.invoicePrefix === 'string' && obj.invoicePrefix.trim()) {
    shopPatch.invoicePrefix = obj.invoicePrefix.trim().toUpperCase();
  }
  const seqNum = Number(obj.nextInvoiceSequence);
  if (Number.isFinite(seqNum) && seqNum >= 1) {
    shopPatch.nextInvoiceSequence = Math.round(seqNum);
  }
  if (typeof obj.footerNote === 'string') shopPatch.footerNote = obj.footerNote.trim();

  const paperNum = Number(obj.paperWidthMm);
  const paperWidthMm: PaperWidthMm | undefined =
    paperNum === 80 ? 80 : paperNum === 58 ? 58 : undefined;

  return {
    shopPatch: Object.keys(shopPatch).length > 0 ? shopPatch : undefined,
    paperWidthMm,
  };
}

function serializeInvoiceRow(inv: Invoice) {
  return {
    invoiceNumber: inv.invoiceNumber,
    createdAt: inv.createdAt,
    billingMode: inv.billingMode,
    customerName: inv.customer?.name || 'Walk-in',
    customerPhone: inv.customer?.phone || '',
    paymentMethod: formatPaymentMethodLabel(inv.paymentMethod),
    itemsCount: inv.totalItemsCount,
    unitsCount: inv.totalUnitsCount,
    taxRupees: Number(formatPlainAmount(inv.totalTaxPaise)),
    totalRupees: Number(formatPlainAmount(inv.totalPaise)),
    itemsSummary: inv.items.map((i) => `${i.name} x${i.quantity}`).join('; '),
    operatorName: inv.operatorName,
    invoiceJson: JSON.stringify(inv),
  };
}

function parsePaymentMethod(raw: unknown): PaymentMethod {
  const s = String(raw || '').toLowerCase();
  if (s.includes('card')) return 'card';
  if (s.includes('upi') || s.includes('qr')) return 'upi_qr';
  return 'cash';
}

function deserializeInvoiceRow(
  row: Record<string, unknown>,
  idx: number,
  fallbackShop?: ShopProfile
): Invoice | null {
  // 1. Prefer exact full JSON snapshot saved by Apps Script v2+
  const rawJson = String(row.invoiceJson ?? '').trim();
  if (rawJson.startsWith('{')) {
    try {
      const parsed = JSON.parse(rawJson) as Partial<Invoice>;
      if (parsed && typeof parsed.invoiceNumber === 'string' && Array.isArray(parsed.items)) {
        return {
          ...parsed,
          id: parsed.id || `sheet-inv-${idx}-${parsed.invoiceNumber}`,
          isDemoFixture: false,
        } as Invoice;
      }
    } catch {
      // Fall through to summary reconstruction
    }
  }

  // 2. Fallback reconstruction for legacy 12-column invoice rows already in Google Sheets
  const invoiceNumber = String(row.invoiceNumber ?? '').trim();
  if (!invoiceNumber) return null;

  const rawDate = String(row.createdAt ?? '').trim();
  const parsedDate = rawDate ? new Date(rawDate) : new Date();
  const createdAt = Number.isNaN(parsedDate.getTime())
    ? new Date().toISOString()
    : parsedDate.toISOString();

  const billingMode: BillingMode =
    String(row.billingMode ?? '').toLowerCase() === 'invoice' ? 'invoice' : 'retail';
  const paymentMethod = parsePaymentMethod(row.paymentMethod);

  const totalNum = Number(row.totalRupees);
  const totalPaise = Number.isFinite(totalNum) ? Math.max(0, Math.round(totalNum * 100)) : 0;
  const taxNum = Number(row.taxRupees);
  const totalTaxPaise = Number.isFinite(taxNum) ? Math.max(0, Math.round(taxNum * 100)) : 0;
  const taxableSubtotalPaise = Math.max(0, totalPaise - totalTaxPaise);

  const customerNameRaw = String(row.customerName ?? '').trim();
  const customerPhoneRaw = String(row.customerPhone ?? '').trim();
  const hasCustomer =
    customerNameRaw.length > 0 && customerNameRaw.toLowerCase() !== 'walk-in';

  const summaryRaw = String(row.itemsSummary ?? '').trim();
  const summaryParts = summaryRaw
    ? summaryRaw
        .split(';')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  let items: InvoiceLineSnapshot[] = [];
  if (summaryParts.length === 1) {
    const match = summaryParts[0].match(/^(.*?)\s+x(\d+)$/i);
    const name = match ? match[1].trim() : summaryParts[0];
    const qty = match
      ? Math.max(1, parseInt(match[2], 10))
      : Math.max(1, Number(row.unitsCount) || 1);
    const unitPricePaise = Math.round(totalPaise / qty);
    items = [
      {
        productId: `sheet-item-${idx}-0`,
        name: name || 'Billed item',
        barcode: '',
        unit: 'pc',
        quantity: qty,
        unitPricePaise,
        taxRateBps: 0,
        taxMode: 'inclusive',
        taxableValuePaise: taxableSubtotalPaise,
        taxAmountPaise: totalTaxPaise,
        lineTotalPaise: totalPaise,
      },
    ];
  } else if (summaryParts.length > 1) {
    items = summaryParts.map((part, pIdx) => {
      const match = part.match(/^(.*?)\s+x(\d+)$/i);
      const name = match ? match[1].trim() : part;
      const qty = match ? Math.max(1, parseInt(match[2], 10)) : 1;
      const isLast = pIdx === summaryParts.length - 1;
      return {
        productId: `sheet-item-${idx}-${pIdx}`,
        name: name || 'Item',
        barcode: '',
        unit: 'pc',
        quantity: qty,
        unitPricePaise: isLast ? Math.round(totalPaise / qty) : 0,
        taxRateBps: 0,
        taxMode: 'inclusive',
        taxableValuePaise: isLast ? taxableSubtotalPaise : 0,
        taxAmountPaise: isLast ? totalTaxPaise : 0,
        lineTotalPaise: isLast ? totalPaise : 0,
      };
    });
  } else {
    const unitsFallback = Math.max(1, Number(row.unitsCount) || 1);
    items = [
      {
        productId: `sheet-item-${idx}-0`,
        name: 'Restored bill items',
        barcode: '',
        unit: 'pc',
        quantity: unitsFallback,
        unitPricePaise: Math.round(totalPaise / unitsFallback),
        taxRateBps: 0,
        taxMode: 'inclusive',
        taxableValuePaise: taxableSubtotalPaise,
        taxAmountPaise: totalTaxPaise,
        lineTotalPaise: totalPaise,
      },
    ];
  }

  const totalItemsCount = Math.max(1, Number(row.itemsCount) || items.length);
  const totalUnitsCount = Math.max(
    1,
    Number(row.unitsCount) || items.reduce((acc, i) => acc + i.quantity, 0)
  );
  const operatorName = String(row.operatorName || fallbackShop?.operatorName || 'Operator').trim();

  return {
    id: `sheet-inv-${idx}-${invoiceNumber}`,
    invoiceNumber,
    billingMode,
    createdAt,
    operatorName,
    customer: hasCustomer
      ? {
          name: customerNameRaw,
          phone: customerPhoneRaw || undefined,
        }
      : null,
    items,
    additionalCharges: [],
    discountPaise: 0,
    taxableSubtotalPaise,
    itemsSubtotalPaise: totalPaise,
    taxBreakdown:
      totalTaxPaise > 0
        ? [
            {
              taxRateBps: 0,
              taxRatePercentLabel: 'GST',
              taxableValuePaise: taxableSubtotalPaise,
              cgstPaise: Math.floor(totalTaxPaise / 2),
              sgstPaise: totalTaxPaise - Math.floor(totalTaxPaise / 2),
              totalTaxPaise,
            },
          ]
        : [],
    totalTaxPaise,
    allTaxInclusive: true,
    totalPaise,
    totalItemsCount,
    totalUnitsCount,
    paymentMethod,
    paymentStatusNote: 'recorded_manually',
    shopSnapshot: {
      appName: fallbackShop?.appName || 'KartPOS',
      shopName: fallbackShop?.shopName || 'Shop',
      address: fallbackShop?.address || '',
      phone: fallbackShop?.phone || '',
      gstin: fallbackShop?.gstin || undefined,
      upiId: fallbackShop?.upiId || undefined,
      upiPayeeName: fallbackShop?.upiPayeeName || fallbackShop?.shopName || 'Shop',
      footerNote: fallbackShop?.footerNote || 'Thank you for shopping with us!',
    },
    history: [
      {
        id: `hist-sheet-${idx}`,
        action: 'Restored from Google Sheet',
        operator: operatorName,
        timestamp: createdAt,
        amountPaise: totalPaise,
      },
    ],
    isDemoFixture: false,
  };
}

export interface SheetSyncResult {
  ok: boolean;
  sheetTitle?: string;
  counts?: { products: number; customers: number; invoices: number };
  products?: Product[];
  customers?: SavedCustomer[];
  invoices?: Invoice[];
  businessDetails?: Partial<ShopProfile>;
  paperWidthMm?: PaperWidthMm;
  scriptUpdateNeeded?: boolean;
  message: string;
}

export async function testGoogleSheetConnection(url: string): Promise<SheetSyncResult> {
  const cleanUrl = url.trim();
  if (!isValidAppsScriptUrl(cleanUrl)) {
    return {
      ok: false,
      message:
        'Enter a valid Google Apps Script Web App URL (https://script.google.com/macros/s/.../exec).',
    };
  }
  try {
    const sep = cleanUrl.includes('?') ? '&' : '?';
    const res = await fetch(`${cleanUrl}${sep}action=ping`, { method: 'GET' });
    if (!res.ok) {
      return { ok: false, message: `Google Sheet responded with HTTP ${res.status}.` };
    }
    const data = await res.json();
    if (!data?.ok) {
      return { ok: false, message: data?.error || 'Apps Script returned an error.' };
    }
    return {
      ok: true,
      sheetTitle: data.sheetTitle,
      counts: data.counts,
      message: `Connected to "${data.sheetTitle || 'Google Sheet'}" (${data.counts?.products ?? 0} products, ${data.counts?.customers ?? 0} customers, ${data.counts?.invoices ?? 0} invoices).`,
    };
  } catch (err) {
    return {
      ok: false,
      message: `Could not reach Google Sheet. Verify deployment is set to "Anyone". (${err instanceof Error ? err.message : 'Network error'})`,
    };
  }
}

export async function pullFromGoogleSheet(
  url: string,
  fallbackShop?: ShopProfile
): Promise<SheetSyncResult> {
  const cleanUrl = url.trim();
  if (!isValidAppsScriptUrl(cleanUrl)) {
    return { ok: false, message: 'Invalid Google Apps Script URL.' };
  }
  try {
    const sep = cleanUrl.includes('?') ? '&' : '?';
    const res = await fetch(`${cleanUrl}${sep}action=pull`, { method: 'GET' });
    if (!res.ok) {
      return { ok: false, message: `Pull failed with HTTP ${res.status}.` };
    }
    const data = await res.json();
    if (!data?.ok) {
      return { ok: false, message: data?.error || 'Could not read Google Sheet data.' };
    }

    const { shopPatch, paperWidthMm } = deserializeBusinessDetails(data.businessDetails);
    const effectiveShop: ShopProfile | undefined =
      fallbackShop && shopPatch ? { ...fallbackShop, ...shopPatch } : fallbackShop;

    const products = Array.isArray(data.products)
      ? (data.products as Record<string, unknown>[])
          .map(deserializeProductRow)
          .filter((p): p is Product => Boolean(p))
      : [];
    const customers = Array.isArray(data.customers)
      ? (data.customers as Record<string, unknown>[])
          .map(deserializeCustomerRow)
          .filter((c): c is SavedCustomer => Boolean(c))
      : [];
    const hasInvoicesArray = Array.isArray(data.invoices);
    const invoices = hasInvoicesArray
      ? (data.invoices as Record<string, unknown>[])
          .map((row, idx) => deserializeInvoiceRow(row, idx, effectiveShop))
          .filter((inv): inv is Invoice => Boolean(inv))
      : [];

    const scriptVersion = Number(data.scriptVersion ?? 1);
    const scriptUpdateNeeded = scriptVersion < 3;
    const bizRestored = Boolean(shopPatch && Object.keys(shopPatch).length > 0);

    return {
      ok: true,
      sheetTitle: data.sheetTitle,
      counts: data.counts,
      products,
      customers,
      invoices,
      businessDetails: shopPatch,
      paperWidthMm,
      scriptUpdateNeeded,
      message: scriptUpdateNeeded
        ? `Restored ${products.length} products, ${customers.length} customers${hasInvoicesArray ? `, & ${invoices.length} invoices` : ''}. Paste the updated v3 script from Step 1 and re-deploy a New version to enable Business Analytics charts & Business Details auto-restore.`
        : `Restored ${products.length} products, ${customers.length} customers, ${invoices.length} invoices${bizRestored ? ', & Business Details' : ''} from "${data.sheetTitle || 'Google Sheet'}".`,
    };
  } catch (err) {
    return {
      ok: false,
      message: `Restore failed: ${err instanceof Error ? err.message : 'Network error'}`,
    };
  }
}

export async function pushAllToGoogleSheet(
  url: string,
  payload: {
    products: Product[];
    customers: SavedCustomer[];
    invoices?: Invoice[];
    singleInvoice?: Invoice;
    shopProfile?: ShopProfile;
    printerConfig?: PrinterConfig;
  }
): Promise<SheetSyncResult> {
  const cleanUrl = url.trim();
  if (!isValidAppsScriptUrl(cleanUrl)) {
    return { ok: false, message: 'Invalid Google Apps Script URL.' };
  }
  try {
    // Use text/plain to bypass CORS preflight on Google Apps Script Web Apps
    const res = await fetch(cleanUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: payload.singleInvoice ? 'append_invoice' : 'sync_all',
        products: payload.products.map(serializeProductRow),
        customers: payload.customers.map(serializeCustomerRow),
        invoice: payload.singleInvoice ? serializeInvoiceRow(payload.singleInvoice) : undefined,
        invoices: payload.invoices ? payload.invoices.map(serializeInvoiceRow) : undefined,
        businessDetails: serializeBusinessDetails(payload.shopProfile, payload.printerConfig),
      }),
    });
    if (!res.ok) {
      return { ok: false, message: `Backup failed with HTTP ${res.status}.` };
    }
    const data = await res.json();
    if (!data?.ok) {
      return { ok: false, message: data?.error || 'Apps Script sync error.' };
    }
    const syncedInvCount = payload.invoices?.length ?? (payload.singleInvoice ? 1 : 0);
    return {
      ok: true,
      sheetTitle: data.sheetTitle,
      counts: data.counts,
      message: `Backed up ${payload.products.length} products, ${payload.customers.length} customers, ${syncedInvCount} invoices, Business Details & Analytics charts to "${data.sheetTitle || 'Google Sheet'}".`,
    };
  } catch (err) {
    return {
      ok: false,
      message: `Sync failed: ${err instanceof Error ? err.message : 'Network error'}`,
    };
  }
}
