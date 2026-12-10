import {
  ActiveCart,
  AdditionalCharge,
  InvoiceLineSnapshot,
  Product,
  TaxGroupBreakdown,
  TaxMode,
} from '../types/pos';

/**
 * Formats integer paise to crisp Indian Rupee representation: ₹230.00
 */
export function formatINR(paise: number): string {
  const isNegative = paise < 0;
  const abs = Math.abs(Math.round(paise));
  const rupees = Math.floor(abs / 100);
  const remPaise = abs % 100;
  const formattedRupees = rupees.toLocaleString('en-IN');
  const formattedPaise = remPaise.toString().padStart(2, '0');
  return `${isNegative ? '-' : ''}₹${formattedRupees}.${formattedPaise}`;
}

/**
 * Formats plain decimal without currency symbol (e.g. "230.00") for thermal receipt columns.
 */
export function formatPlainAmount(paise: number): string {
  const isNegative = paise < 0;
  const abs = Math.abs(Math.round(paise));
  const rupees = Math.floor(abs / 100);
  const remPaise = abs % 100;
  return `${isNegative ? '-' : ''}${rupees}.${remPaise.toString().padStart(2, '0')}`;
}

/**
 * Parses a decimal Rupee string (e.g., "50", "50.5", "100.00") safely into integer paise.
 */
export function parseRupeesToPaise(input: string): number {
  const cleaned = input.replace(/[^\d.]/g, '');
  if (!cleaned) return 0;
  const [wholePart = '0', fracPart = ''] = cleaned.split('.');
  const whole = parseInt(wholePart || '0', 10) || 0;
  const paddedFrac = (fracPart + '00').slice(0, 2);
  const frac = parseInt(paddedFrac, 10) || 0;
  return whole * 100 + frac;
}

export function formatTaxRatePercent(taxRateBps: number): string {
  const pct = taxRateBps / 100;
  return Number.isInteger(pct) ? `${pct}%` : `${pct.toFixed(2)}%`;
}

/**
 * Computes exact line financials in integer paise for inclusive vs exclusive tax.
 * - Inclusive: lineTotal === unitPricePaise * quantity (tax is extracted from inside price, never added on top).
 * - Exclusive: taxableValue === unitPricePaise * quantity; tax is added on top.
 */
export function computeLineSnapshot(params: {
  productId: string;
  name: string;
  barcode: string;
  unit: string;
  hsnCode?: string;
  quantity: number;
  unitPricePaise: number;
  taxRateBps: number;
  taxMode: TaxMode;
}): InvoiceLineSnapshot {
  const grossBase = Math.round(params.unitPricePaise) * Math.max(0, Math.round(params.quantity));
  const rateBps = Math.max(0, Math.round(params.taxRateBps));

  let taxableValuePaise: number;
  let taxAmountPaise: number;
  let lineTotalPaise: number;

  if (params.taxMode === 'inclusive') {
    lineTotalPaise = grossBase;
    if (rateBps === 0) {
      taxableValuePaise = grossBase;
      taxAmountPaise = 0;
    } else {
      // taxable = round(gross * 10000 / (10000 + rateBps))
      taxableValuePaise = Math.round((grossBase * 10000) / (10000 + rateBps));
      taxAmountPaise = lineTotalPaise - taxableValuePaise;
    }
  } else {
    taxableValuePaise = grossBase;
    taxAmountPaise = rateBps === 0 ? 0 : Math.round((grossBase * rateBps) / 10000);
    lineTotalPaise = taxableValuePaise + taxAmountPaise;
  }

  return {
    productId: params.productId,
    name: params.name,
    barcode: params.barcode,
    unit: params.unit,
    hsnCode: params.hsnCode,
    quantity: Math.round(params.quantity),
    unitPricePaise: Math.round(params.unitPricePaise),
    taxRateBps: rateBps,
    taxMode: params.taxMode,
    taxableValuePaise,
    taxAmountPaise,
    lineTotalPaise,
  };
}

export interface CartTotals {
  items: InvoiceLineSnapshot[];
  taxableSubtotalPaise: number;
  itemsSubtotalPaise: number;
  taxBreakdown: TaxGroupBreakdown[];
  totalTaxPaise: number;
  additionalChargesTotalPaise: number;
  discountPaise: number;
  totalPaise: number;
  totalItemsCount: number;
  totalUnitsCount: number;
  allTaxInclusive: boolean;
}

/**
 * Single deterministic calculation engine shared by Scanner, Cart, Invoice, Shared Receipt, and Thermal Printer.
 */
export function calculateCartTotals(
  cart: ActiveCart,
  catalogueById: Map<string, Product>
): CartTotals {
  const items: InvoiceLineSnapshot[] = [];

  for (const line of cart.lines) {
    if (line.quantity <= 0) continue;
    const prod = catalogueById.get(line.productId);
    const snapshot = computeLineSnapshot({
      productId: line.productId,
      name: prod?.name ?? line.fallbackName ?? 'Unknown Item',
      barcode: prod?.barcode ?? line.fallbackBarcode ?? '',
      unit: prod?.unit ?? line.fallbackUnit ?? 'pc',
      hsnCode: prod?.hsnCode ?? line.fallbackHsnCode,
      quantity: line.quantity,
      unitPricePaise: prod?.pricePaise ?? line.fallbackPricePaise ?? 0,
      taxRateBps: prod?.taxRateBps ?? line.fallbackTaxRateBps ?? 0,
      taxMode: prod?.taxMode ?? line.fallbackTaxMode ?? 'inclusive',
    });
    items.push(snapshot);
  }

  // Group tax by rate
  const taxGroupMap = new Map<number, { taxable: number; tax: number }>();
  let taxableSubtotalPaise = 0;
  let itemsSubtotalPaise = 0;
  let totalTaxPaise = 0;
  let totalUnitsCount = 0;
  let allTaxInclusive = true;

  for (const item of items) {
    taxableSubtotalPaise += item.taxableValuePaise;
    itemsSubtotalPaise += item.lineTotalPaise;
    totalTaxPaise += item.taxAmountPaise;
    totalUnitsCount += item.quantity;
    if (item.taxRateBps > 0 && item.taxMode !== 'inclusive') {
      allTaxInclusive = false;
    }

    if (item.taxRateBps > 0) {
      const existing = taxGroupMap.get(item.taxRateBps) ?? { taxable: 0, tax: 0 };
      existing.taxable += item.taxableValuePaise;
      existing.tax += item.taxAmountPaise;
      taxGroupMap.set(item.taxRateBps, existing);
    }
  }

  const taxBreakdown: TaxGroupBreakdown[] = Array.from(taxGroupMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([rateBps, vals]) => {
      // Split tax evenly between CGST and SGST without losing 1 paisa
      const cgstPaise = Math.floor(vals.tax / 2);
      const sgstPaise = vals.tax - cgstPaise;
      return {
        taxRateBps: rateBps,
        taxRatePercentLabel: formatTaxRatePercent(rateBps),
        taxableValuePaise: vals.taxable,
        cgstPaise,
        sgstPaise,
        totalTaxPaise: vals.tax,
      };
    });

  const additionalChargesTotalPaise = (cart.additionalCharges || []).reduce(
    (sum: number, c: AdditionalCharge) => sum + Math.round(c.amountPaise),
    0
  );
  const rawTotal = itemsSubtotalPaise + additionalChargesTotalPaise;
  const discountPaise = Math.min(Math.max(0, Math.round(cart.discountPaise || 0)), rawTotal);
  const totalPaise = Math.max(0, rawTotal - discountPaise);

  return {
    items,
    taxableSubtotalPaise,
    itemsSubtotalPaise,
    taxBreakdown,
    totalTaxPaise,
    additionalChargesTotalPaise,
    discountPaise,
    totalPaise,
    totalItemsCount: items.length,
    totalUnitsCount,
    allTaxInclusive,
  };
}

/**
 * Converts integer paise into Indian Rupee words for monochrome thermal receipts.
 * Example: 23000 -> "Rupees Two Hundred Thirty Only"
 */
export function amountInWordsINR(paise: number): string {
  const abs = Math.abs(Math.round(paise));
  const rupees = Math.floor(abs / 100);
  const remPaise = abs % 100;

  if (rupees === 0 && remPaise === 0) {
    return 'Rupees Zero Only';
  }

  const ones = [
    '',
    'One',
    'Two',
    'Three',
    'Four',
    'Five',
    'Six',
    'Seven',
    'Eight',
    'Nine',
    'Ten',
    'Eleven',
    'Twelve',
    'Thirteen',
    'Fourteen',
    'Fifteen',
    'Sixteen',
    'Seventeen',
    'Eighteen',
    'Nineteen',
  ];
  const tens = [
    '',
    '',
    'Twenty',
    'Thirty',
    'Forty',
    'Fifty',
    'Sixty',
    'Seventy',
    'Eighty',
    'Ninety',
  ];

  const twoDigits = (n: number): string => {
    if (n === 0) return '';
    if (n < 20) return ones[n];
    const t = Math.floor(n / 10);
    const o = n % 10;
    return `${tens[t]}${o ? ' ' + ones[o] : ''}`;
  };

  const threeDigits = (n: number): string => {
    const h = Math.floor(n / 100);
    const rem = n % 100;
    if (h && rem) return `${ones[h]} Hundred ${twoDigits(rem)}`;
    if (h) return `${ones[h]} Hundred`;
    return twoDigits(rem);
  };

  const convertIndian = (n: number): string => {
    if (n === 0) return '';
    const parts: string[] = [];
    const crore = Math.floor(n / 10000000);
    const lakh = Math.floor((n % 10000000) / 100000);
    const thousand = Math.floor((n % 100000) / 1000);
    const rest = n % 1000;

    if (crore) parts.push(`${convertIndian(crore)} Crore`);
    if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
    if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
    if (rest) parts.push(threeDigits(rest));
    return parts.join(' ');
  };

  const parts: string[] = [];
  if (rupees > 0) {
    parts.push(`Rupees ${convertIndian(rupees)}`);
  }
  if (remPaise > 0) {
    parts.push(`${rupees > 0 ? 'and ' : ''}${twoDigits(remPaise)} Paise`);
  }
  return `${parts.join(' ')} Only`;
}

export function formatPaymentMethodLabel(method: 'cash' | 'card' | 'upi_qr'): string {
  switch (method) {
    case 'cash':
      return 'Cash';
    case 'card':
      return 'Card';
    case 'upi_qr':
      return 'UPI / QR';
  }
}

export function formatInvoiceTimestamp(iso: string): string {
  const date = new Date(iso);
  const day = date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const time = date.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return `${day}, ${time}`;
}
