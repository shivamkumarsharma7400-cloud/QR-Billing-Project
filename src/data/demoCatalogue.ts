import {
  GoogleSheetsConfig,
  PrinterConfig,
  Product,
  ScannerSettings,
  ShopProfile,
} from '../types/pos';

/**
 * Starts empty so shopkeepers add only their own real products
 * (or restore their inventory directly from Google Sheets).
 */
export const DEMO_PRODUCTS: Product[] = [];

export const DEFAULT_SHOP_PROFILE: ShopProfile = {
  appName: 'KartPOS',
  shopName: 'Shree Ganesh General Store',
  address: '14 Main Market Road, Indiranagar, Bengaluru 560038',
  phone: '+91 98450 11223',
  gstin: '29ABCDE1234F1Z5',
  /** Left blank until merchant enters a verified UPI VPA — never prints a fake decorative QR */
  upiId: '',
  upiPayeeName: 'Shree Ganesh General Store',
  operatorName: 'Ramesh K.',
  invoicePrefix: 'KRT',
  nextInvoiceSequence: 1,
  footerNote: 'Thank you for shopping with us!',
};

export const DEFAULT_SCANNER_SETTINGS: ScannerSettings = {
  soundEnabled: true,
  hapticEnabled: true,
  duplicateCooldownMs: 2200,
  scannerMode: 'continuous',
};

export const DEFAULT_PRINTER_CONFIG: PrinterConfig = {
  paperWidthMm: 58,
  adapterKind: 'browser_print',
  deviceName: null,
  deviceId: null,
  autoCut: true,
  showQrWhenConfigured: true,
};

export const DEFAULT_GOOGLE_SHEETS_CONFIG: GoogleSheetsConfig = {
  webAppUrl: '',
  connected: false,
  autoSync: true,
  lastSyncedAt: null,
  sheetTitle: undefined,
};
