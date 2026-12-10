import { PrinterConfig, Product, ScannerSettings, ShopProfile } from '../types/pos';

/**
 * Explicitly labelled GS1-200 in-store test barcodes (prefix 200 is reserved for
 * restricted-circulation internal/testing use — we never fabricate official manufacturer EANs).
 * Users can map real physical package barcodes onto any catalogue entry at any time.
 */
export const DEMO_PRODUCTS: Product[] = [
  {
    id: 'demo-dabur-honey',
    name: 'Dabur Honey 100g',
    barcode: '2000000000501',
    alternateBarcodes: ['TEST-HONEY-50'],
    pricePaise: 5000, // ₹50.00
    taxRateBps: 500, // Demo fixture: 5% GST included in MRP
    taxMode: 'inclusive',
    unit: 'pc',
    hsnCode: '0409',
    category: 'Groceries',
    isDemoFixture: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'demo-dukes-waffy',
    name: 'Dukes Waffy Choco Wafer Roll',
    barcode: '2000000001003',
    alternateBarcodes: ['TEST-WAFFY-100'],
    pricePaise: 10000, // ₹100.00
    taxRateBps: 1800, // Demo fixture: 18% GST included in MRP
    taxMode: 'inclusive',
    unit: 'pack',
    hsnCode: '1905',
    category: 'Snacks',
    isDemoFixture: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'demo-nescafe-sunrise',
    name: 'Nescafe Sunrise Coffee',
    barcode: '2000000000808',
    alternateBarcodes: ['TEST-COFFEE-80'],
    pricePaise: 8000, // ₹80.00
    taxRateBps: 500, // Demo fixture: 5% GST included in MRP
    taxMode: 'inclusive',
    unit: 'pack',
    hsnCode: '2101',
    category: 'Beverages',
    isDemoFixture: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'demo-tata-salt',
    name: 'Tata Iodised Salt 1kg',
    barcode: '2000000000280',
    alternateBarcodes: ['TEST-SALT-28'],
    pricePaise: 2800, // ₹28.00
    taxRateBps: 0, // Demo fixture: 0% exempt
    taxMode: 'inclusive',
    unit: 'pack',
    hsnCode: '2501',
    category: 'Staples',
    isDemoFixture: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'demo-good-day',
    name: 'Britannia Good Day Butter',
    barcode: '2000000000303',
    alternateBarcodes: ['TEST-BISCUIT-30'],
    pricePaise: 3000, // ₹30.00
    taxRateBps: 1800, // Demo fixture: 18% GST included
    taxMode: 'inclusive',
    unit: 'pack',
    hsnCode: '1905',
    category: 'Snacks',
    isDemoFixture: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

export const REFERENCE_THREE_PRODUCT_IDS = [
  'demo-dabur-honey',
  'demo-dukes-waffy',
  'demo-nescafe-sunrise',
] as const;

export const DEFAULT_SHOP_PROFILE: ShopProfile = {
  appName: 'KoshPOS',
  shopName: 'Shree Ganesh General Store',
  address: '14 Main Market Road, Indiranagar, Bengaluru 560038',
  phone: '+91 98450 11223',
  gstin: '29ABCDE1234F1Z5',
  /** Left blank until merchant enters a verified UPI VPA — never prints a fake decorative QR */
  upiId: '',
  upiPayeeName: 'Shree Ganesh General Store',
  operatorName: 'Ramesh K.',
  invoicePrefix: 'KHZ',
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
