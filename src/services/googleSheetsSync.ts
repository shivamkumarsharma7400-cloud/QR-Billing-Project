import { Invoice, Product, SavedCustomer, TaxMode } from '../types/pos';
import { formatPaymentMethodLabel, formatPlainAmount } from '../utils/money';

/**
 * Copy-paste ready Google Apps Script (Code.gs) that any shopkeeper can paste into
 * Google Sheets -> Extensions -> Apps Script -> Deploy -> New deployment -> Web app (Anyone).
 * Automatically creates & syncs three tabs: Products (with Stock), Customers, and Invoices.
 */
export const GOOGLE_APPS_SCRIPT_TEMPLATE = `/**
 * KoshPOS — Google Sheets Sync Backend (Apps Script)
 * 1. Open your Google Sheet -> Extensions -> Apps Script
 * 2. Delete existing code, paste this script, and click Save
 * 3. Click Deploy -> New deployment -> Web app
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 4. Copy the Web App URL and paste it in KoshPOS -> Settings -> Cloud Sheet
 */

const SHEETS = {
  PRODUCTS: 'Products',
  CUSTOMERS: 'Customers',
  INVOICES: 'Invoices',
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
  'itemsSummary', 'operatorName'
];

function getOrCreateSheet(name, headers) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function readSheetObjects(sheet, headers) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];
  const values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  return values
    .filter(row => row.some(cell => String(cell).trim() !== ''))
    .map(row => {
      const obj = {};
      headers.forEach((h, i) => { obj[h] = row[i]; });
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

    if (action === 'pull') {
      return jsonOut({
        ok: true,
        sheetTitle: ss.getName(),
        products: readSheetObjects(prodSheet, PRODUCT_HEADERS),
        customers: readSheetObjects(custSheet, CUSTOMER_HEADERS),
        counts: {
          products: Math.max(0, prodSheet.getLastRow() - 1),
          customers: Math.max(0, custSheet.getLastRow() - 1),
          invoices: Math.max(0, invSheet.getLastRow() - 1),
        },
      });
    }

    return jsonOut({
      ok: true,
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

    if (Array.isArray(body.products)) {
      writeSheetObjects(prodSheet, PRODUCT_HEADERS, body.products);
    }

    if (Array.isArray(body.customers)) {
      writeSheetObjects(custSheet, CUSTOMER_HEADERS, body.customers);
    }

    if (body.invoice) {
      const inv = body.invoice;
      invSheet.appendRow(INVOICE_HEADERS.map(h => inv[h] !== undefined && inv[h] !== null ? inv[h] : ''));
    } else if (action === 'sync_all' && Array.isArray(body.invoices) && body.invoices.length > 0) {
      const existing = readSheetObjects(invSheet, INVOICE_HEADERS);
      const seen = {};
      existing.forEach(r => { seen[String(r.invoiceNumber)] = true; });
      body.invoices.forEach(inv => {
        if (!seen[String(inv.invoiceNumber)]) {
          invSheet.appendRow(INVOICE_HEADERS.map(h => inv[h] !== undefined && inv[h] !== null ? inv[h] : ''));
        }
      });
    }

    return jsonOut({
      ok: true,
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
  const taxMode: TaxMode = String(row.taxMode).toLowerCase() === 'exclusive' ? 'exclusive' : 'inclusive';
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
  };
}

export interface SheetSyncResult {
  ok: boolean;
  sheetTitle?: string;
  counts?: { products: number; customers: number; invoices: number };
  products?: Product[];
  customers?: SavedCustomer[];
  message: string;
}

export async function testGoogleSheetConnection(url: string): Promise<SheetSyncResult> {
  const cleanUrl = url.trim();
  if (!isValidAppsScriptUrl(cleanUrl)) {
    return {
      ok: false,
      message: 'Enter a valid Google Apps Script Web App URL (https://script.google.com/macros/s/.../exec).',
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
      message: `Connected to "${data.sheetTitle || 'Google Sheet'}" (${data.counts?.products ?? 0} products, ${data.counts?.customers ?? 0} customers).`,
    };
  } catch (err) {
    return {
      ok: false,
      message: `Could not reach Google Sheet. Verify deployment is set to "Anyone". (${err instanceof Error ? err.message : 'Network error'})`,
    };
  }
}

export async function pullFromGoogleSheet(url: string): Promise<SheetSyncResult> {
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
    return {
      ok: true,
      sheetTitle: data.sheetTitle,
      counts: data.counts,
      products,
      customers,
      message: `Restored ${products.length} products (with stock) and ${customers.length} customers from "${data.sheetTitle || 'Google Sheet'}".`,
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
  payload: { products: Product[]; customers: SavedCustomer[]; invoices?: Invoice[]; singleInvoice?: Invoice }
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
      }),
    });
    if (!res.ok) {
      return { ok: false, message: `Backup failed with HTTP ${res.status}.` };
    }
    const data = await res.json();
    if (!data?.ok) {
      return { ok: false, message: data?.error || 'Apps Script sync error.' };
    }
    return {
      ok: true,
      sheetTitle: data.sheetTitle,
      counts: data.counts,
      message: `Synced ${payload.products.length} products & ${payload.customers.length} customers to "${data.sheetTitle || 'Google Sheet'}".`,
    };
  } catch (err) {
    return {
      ok: false,
      message: `Sync failed: ${err instanceof Error ? err.message : 'Network error'}`,
    };
  }
}
