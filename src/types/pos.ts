export type TaxMode = 'inclusive' | 'exclusive';

export type PaymentMethod = 'cash' | 'card' | 'upi_qr';

export type BillingMode = 'retail' | 'invoice';

export type PaperWidthMm = 58 | 80;

export type PrinterAdapterKind = 'bluetooth' | 'serial' | 'usb' | 'browser_print';

export interface Product {
  id: string;
  name: string;
  /** Primary barcode mapped to this product (never fabricated manufacturer codes) */
  barcode: string;
  /** Optional alternate barcodes mapped to the same catalogue product */
  alternateBarcodes?: string[];
  /** Unit price stored strictly in integer paise (INR * 100) */
  pricePaise: number;
  /** Tax rate in basis points (e.g., 500 = 5.00%, 1200 = 12.00%, 1800 = 18.00%) */
  taxRateBps: number;
  /** Explicit per-product tax inclusion rule */
  taxMode: TaxMode;
  unit: string;
  hsnCode?: string;
  category?: string;
  /** Current inventory count on hand (deducted automatically on sale, editable anytime) */
  stockQty: number;
  /** Threshold at or below which the product is highlighted as low stock */
  lowStockThreshold?: number;
  /** Clearly flags demo fixture entries */
  isDemoFixture?: boolean;
  updatedAt: string;
}

export interface SavedCustomer {
  id: string;
  name: string;
  phone: string;
  gstin?: string;
  address?: string;
  notes?: string;
  totalBillsCount: number;
  totalSpentPaise: number;
  updatedAt: string;
}

export interface GoogleSheetsConfig {
  webAppUrl: string;
  connected: boolean;
  autoSync: boolean;
  lastSyncedAt: string | null;
  sheetTitle?: string;
}

export interface CartLine {
  productId: string;
  quantity: number;
  /** Snapshot fallback if product is later deleted while in a held cart */
  fallbackName?: string;
  fallbackPricePaise?: number;
  fallbackTaxRateBps?: number;
  fallbackTaxMode?: TaxMode;
  fallbackUnit?: string;
  fallbackBarcode?: string;
  fallbackHsnCode?: string;
}

export interface AdditionalCharge {
  id: string;
  label: string;
  amountPaise: number;
}

export interface CustomerInfo {
  id?: string;
  name: string;
  phone?: string;
  gstin?: string;
}

export interface ActiveCart {
  lines: CartLine[];
  billingMode: BillingMode;
  customer: CustomerInfo | null;
  additionalCharges: AdditionalCharge[];
  discountPaise: number;
  paymentMethod: PaymentMethod;
  notes?: string;
  /** Tracks whether this active cart originated from a held bill */
  resumedFromHoldId?: string;
  updatedAt: string;
}

export interface HeldCart {
  id: string;
  label: string;
  cart: ActiveCart;
  heldAt: string;
  totalPaise: number;
  itemCount: number;
}

export interface InvoiceLineSnapshot {
  productId: string;
  name: string;
  barcode: string;
  unit: string;
  hsnCode?: string;
  quantity: number;
  unitPricePaise: number;
  taxRateBps: number;
  taxMode: TaxMode;
  taxableValuePaise: number;
  taxAmountPaise: number;
  lineTotalPaise: number;
}

export interface TaxGroupBreakdown {
  taxRateBps: number;
  taxRatePercentLabel: string;
  taxableValuePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  totalTaxPaise: number;
}

export interface InvoiceHistoryEntry {
  id: string;
  action: string;
  operator: string;
  timestamp: string;
  amountPaise?: number;
  note?: string;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  billingMode: BillingMode;
  createdAt: string;
  operatorName: string;
  customer: CustomerInfo | null;
  items: InvoiceLineSnapshot[];
  additionalCharges: AdditionalCharge[];
  discountPaise: number;
  /** Sum of line taxable values (pre-tax) */
  taxableSubtotalPaise: number;
  /** Sum of line displayed amounts before additional charges/discount */
  itemsSubtotalPaise: number;
  taxBreakdown: TaxGroupBreakdown[];
  totalTaxPaise: number;
  /** True when all taxed items in the invoice used tax-inclusive pricing */
  allTaxInclusive: boolean;
  totalPaise: number;
  totalItemsCount: number;
  totalUnitsCount: number;
  paymentMethod: PaymentMethod;
  /** Clearly distinguishes recorded method vs bank-verified payment */
  paymentStatusNote: 'recorded_manually';
  /** Immutable snapshot of shop profile at sale time */
  shopSnapshot: {
    appName: string;
    shopName: string;
    address: string;
    phone: string;
    gstin?: string;
    upiId?: string;
    upiPayeeName?: string;
    footerNote: string;
  };
  history: InvoiceHistoryEntry[];
  isDemoFixture?: boolean;
}

export interface ShopProfile {
  appName: string;
  shopName: string;
  address: string;
  phone: string;
  gstin: string;
  upiId: string;
  upiPayeeName: string;
  operatorName: string;
  invoicePrefix: string;
  nextInvoiceSequence: number;
  footerNote: string;
}

export interface ScannerSettings {
  soundEnabled: boolean;
  hapticEnabled: boolean;
  /** Prevents continuous duplicate scans while barcode remains in camera frame */
  duplicateCooldownMs: number;
  /** Implementation assumption for the "Scanner" circular control on Scan screen */
  scannerMode: 'continuous' | 'single_pause';
}

export interface PrinterConfig {
  paperWidthMm: PaperWidthMm;
  adapterKind: PrinterAdapterKind;
  deviceName: string | null;
  deviceId: string | null;
  autoCut: boolean;
  showQrWhenConfigured: boolean;
}

export type AppScreen =
  | 'scan'
  | 'cart'
  | 'invoice'
  | 'home'
  | 'catalogue'
  | 'customers'
  | 'history'
  | 'held'
  | 'printer'
  | 'settings';
