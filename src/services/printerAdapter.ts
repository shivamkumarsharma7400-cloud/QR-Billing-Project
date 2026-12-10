import { Invoice, PaperWidthMm, PrinterAdapterKind, PrinterConfig } from '../types/pos';
import {
  amountInWordsINR,
  formatInvoiceTimestamp,
  formatPaymentMethodLabel,
  formatPlainAmount,
} from '../utils/money';

export interface PrintDispatchResult {
  dispatched: boolean;
  /** True only when the physical transport confirms completion; false for print dialogs / blind BLE writes */
  hardwareConfirmed: boolean;
  adapterUsed: PrinterAdapterKind;
  message: string;
}

export interface PrinterCapabilities {
  bluetoothAvailable: boolean;
  serialAvailable: boolean;
  usbAvailable: boolean;
  browserPrintAvailable: boolean;
}

export function detectPrinterCapabilities(): PrinterCapabilities {
  const nav = typeof navigator !== 'undefined' ? (navigator as unknown as Record<string, unknown>) : {};
  return {
    bluetoothAvailable: typeof nav.bluetooth !== 'undefined',
    serialAvailable: typeof nav.serial !== 'undefined',
    usbAvailable: typeof nav.usb !== 'undefined',
    browserPrintAvailable: typeof window !== 'undefined' && typeof window.print === 'function',
  };
}

/**
 * Validates Indian UPI VPA format (e.g., merchant@upi, shop.pay@okhdfcbank).
 * Used to ensure a real payment QR is only generated when valid merchant UPI details exist.
 */
export function isValidUpiId(upiId?: string): boolean {
  if (!upiId) return false;
  return /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,32}$/.test(upiId.trim());
}

/**
 * Builds standard NPCI UPI deep-link URI from saved invoice and configured merchant VPA.
 * Returns null if merchant UPI is not configured — never generates a fake/decorative QR.
 */
export function buildMerchantUpiUri(invoice: Invoice): string | null {
  const upiId = invoice.shopSnapshot.upiId?.trim();
  if (!isValidUpiId(upiId)) return null;
  const pn = encodeURIComponent((invoice.shopSnapshot.upiPayeeName || invoice.shopSnapshot.shopName).slice(0, 50));
  const am = formatPlainAmount(invoice.totalPaise);
  const tn = encodeURIComponent(`Invoice ${invoice.invoiceNumber}`);
  return `upi://pay?pa=${encodeURIComponent(upiId!)}&pn=${pn}&am=${am}&cu=INR&tn=${tn}`;
}

/**
 * Wraps a long string into lines of at most `maxCols` characters cleanly on word boundaries.
 */
export function wrapReceiptText(text: string, maxCols: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (!current) {
      if (word.length <= maxCols) {
        current = word;
      } else {
        for (let i = 0; i < word.length; i += maxCols) {
          lines.push(word.slice(i, i + maxCols));
        }
      }
    } else if (current.length + 1 + word.length <= maxCols) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      if (word.length <= maxCols) {
        current = word;
      } else {
        for (let i = 0; i < word.length; i += maxCols) {
          const chunk = word.slice(i, i + maxCols);
          if (i + maxCols < word.length) lines.push(chunk);
          else current = chunk;
        }
      }
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [''];
}

function padLeftRight(left: string, right: string, cols: number): string {
  const trimmedRight = right.slice(0, cols);
  const maxLeft = Math.max(1, cols - trimmedRight.length - 1);
  const trimmedLeft = left.slice(0, maxLeft);
  const spaces = Math.max(1, cols - trimmedLeft.length - trimmedRight.length);
  return `${trimmedLeft}${' '.repeat(spaces)}${trimmedRight}`;
}

function centerLine(text: string, cols: number): string {
  const t = text.trim().slice(0, cols);
  const leftPad = Math.max(0, Math.floor((cols - t.length) / 2));
  return `${' '.repeat(leftPad)}${t}`;
}

/**
 * Formats an immutable saved invoice into deterministic plain-text receipt lines
 * suited to 58mm (32 columns) or 80mm (48 columns) thermal paper.
 */
export function formatReceiptTextLines(invoice: Invoice, paperWidthMm: PaperWidthMm): string[] {
  const cols = paperWidthMm === 80 ? 48 : 32;
  const divider = '-'.repeat(cols);
  const doubleDivider = '='.repeat(cols);
  const out: string[] = [];

  // Centered shop header
  for (const l of wrapReceiptText(invoice.shopSnapshot.shopName.toUpperCase(), cols)) {
    out.push(centerLine(l, cols));
  }
  if (invoice.shopSnapshot.address) {
    for (const l of wrapReceiptText(invoice.shopSnapshot.address, cols)) {
      out.push(centerLine(l, cols));
    }
  }
  if (invoice.shopSnapshot.phone) {
    out.push(centerLine(`Tel: ${invoice.shopSnapshot.phone}`, cols));
  }
  if (invoice.shopSnapshot.gstin) {
    out.push(centerLine(`GSTIN: ${invoice.shopSnapshot.gstin}`, cols));
  }

  out.push(divider);
  out.push(padLeftRight(`Inv: ${invoice.invoiceNumber}`, invoice.billingMode === 'invoice' ? 'TAX INV' : 'RETAIL', cols));
  out.push(formatInvoiceTimestamp(invoice.createdAt).slice(0, cols));
  if (invoice.customer?.name) {
    out.push(`Cust: ${invoice.customer.name}`.slice(0, cols));
  }
  out.push(divider);

  // Item column header
  out.push(padLeftRight('ITEM', 'QTY x RATE   AMT', cols));
  out.push(divider);

  for (const item of invoice.items) {
    const wrappedName = wrapReceiptText(item.name, cols);
    for (const nl of wrappedName) {
      out.push(nl);
    }
    const qtyRate = `  ${item.quantity} ${item.unit} x ${formatPlainAmount(item.unitPricePaise)}`;
    const amt = formatPlainAmount(item.lineTotalPaise);
    out.push(padLeftRight(qtyRate, amt, cols));
  }

  out.push(divider);
  out.push(
    padLeftRight(
      `Items: ${invoice.totalItemsCount}  Qty: ${invoice.totalUnitsCount}`,
      `Sub: ${formatPlainAmount(invoice.itemsSubtotalPaise)}`,
      cols
    )
  );

  for (const chg of invoice.additionalCharges) {
    out.push(padLeftRight(chg.label, formatPlainAmount(chg.amountPaise), cols));
  }
  if (invoice.discountPaise > 0) {
    out.push(padLeftRight('Discount', `-${formatPlainAmount(invoice.discountPaise)}`, cols));
  }

  if (invoice.taxBreakdown.length > 0) {
    out.push(divider);
    out.push(invoice.allTaxInclusive ? 'TAX BREAKDOWN (INCL. IN TOTAL)' : 'TAX BREAKDOWN (ADDED)');
    for (const grp of invoice.taxBreakdown) {
      const halfRate = (grp.taxRateBps / 200).toFixed(grp.taxRateBps % 200 === 0 ? 0 : 1);
      out.push(
        padLeftRight(
          `GST ${grp.taxRatePercentLabel} (CGST ${halfRate}%+SGST ${halfRate}%)`,
          formatPlainAmount(grp.totalTaxPaise),
          cols
        )
      );
    }
  }

  out.push(doubleDivider);
  out.push(padLeftRight('TOTAL (INR)', `Rs.${formatPlainAmount(invoice.totalPaise)}`, cols));
  out.push(doubleDivider);

  for (const wl of wrapReceiptText(amountInWordsINR(invoice.totalPaise), cols)) {
    out.push(wl);
  }
  out.push(padLeftRight('Payment (Recorded)', formatPaymentMethodLabel(invoice.paymentMethod), cols));

  const upiUri = buildMerchantUpiUri(invoice);
  if (upiUri) {
    out.push(divider);
    out.push(centerLine('SCAN TO PAY VIA UPI', cols));
    out.push(centerLine(invoice.shopSnapshot.upiId || '', cols));
  }

  out.push(divider);
  for (const fl of wrapReceiptText(invoice.shopSnapshot.footerNote || 'Thank you! Visit again.', cols)) {
    out.push(centerLine(fl, cols));
  }
  out.push('');
  out.push('');

  return out;
}

/**
 * Encodes an invoice into raw ESC/POS commands (standard 58mm / 80mm thermal printers).
 * Includes ESC/POS native QR command (GS ( k) when a valid merchant UPI ID is configured.
 */
export function buildEscPosPayload(
  invoice: Invoice,
  config: PrinterConfig
): Uint8Array {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];

  // ESC @ (Initialize printer)
  chunks.push(new Uint8Array([0x1b, 0x40]));

  const lines = formatReceiptTextLines(invoice, config.paperWidthMm);
  chunks.push(encoder.encode(lines.join('\n') + '\n'));

  // Native ESC/POS QR Code if configured
  const upiUri = config.showQrWhenConfigured ? buildMerchantUpiUri(invoice) : null;
  if (upiUri) {
    const qrBytes = encoder.encode(upiUri);
    const storeLen = qrBytes.length + 3;
    const pL = storeLen & 0xff;
    const pH = (storeLen >> 8) & 0xff;

    chunks.push(new Uint8Array([0x1b, 0x61, 0x01])); // Center align
    chunks.push(new Uint8Array([0x1d, 0x28, 0x6b, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00])); // Model 2
    chunks.push(new Uint8Array([0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x43, 0x05])); // Module size 5
    chunks.push(new Uint8Array([0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x45, 0x31])); // Error correction M
    chunks.push(new Uint8Array([0x1d, 0x28, 0x6b, pL, pH, 0x31, 0x50, 0x30])); // Store data
    chunks.push(qrBytes);
    chunks.push(new Uint8Array([0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x51, 0x30])); // Print QR
    chunks.push(encoder.encode('\n\n'));
    chunks.push(new Uint8Array([0x1b, 0x61, 0x00])); // Left align
  }

  // Feed & partial cut if enabled
  chunks.push(new Uint8Array([0x1b, 0x64, 0x04])); // Feed 4 lines
  if (config.autoCut) {
    chunks.push(new Uint8Array([0x1d, 0x56, 0x42, 0x00])); // GS V B 0 partial cut
  }

  const totalLength = chunks.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

// Active runtime session handles (kept outside localStorage)
let connectedBleChar: { writeValue: (data: BufferSource) => Promise<void> } | null = null;
let connectedBleDeviceName: string | null = null;
let connectedSerialPort: {
  writable: WritableStream<Uint8Array> | null;
  open: (opts: { baudRate: number }) => Promise<void>;
} | null = null;

export function getActiveHardwareConnectionLabel(): string | null {
  if (connectedBleChar && connectedBleDeviceName) {
    return `Bluetooth: ${connectedBleDeviceName}`;
  }
  if (connectedSerialPort) {
    return 'Serial ESC/POS Port Connected';
  }
  return null;
}

const COMMON_THERMAL_BLE_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
];

/**
 * Initiates Web Bluetooth discovery for compatible BLE thermal printers.
 */
export async function pairBluetoothPrinter(): Promise<{
  ok: boolean;
  deviceName?: string;
  message: string;
}> {
  const nav = navigator as unknown as {
    bluetooth?: {
      requestDevice: (opts: unknown) => Promise<{
        name?: string;
        gatt?: {
          connect: () => Promise<{
            getPrimaryServices: () => Promise<
              Array<{
                getCharacteristics: () => Promise<
                  Array<{
                    properties: { write?: boolean; writeWithoutResponse?: boolean };
                    writeValue: (data: BufferSource) => Promise<void>;
                  }>
                >;
              }>
            >;
          }>;
        };
      }>;
    };
  };

  if (!nav.bluetooth) {
    return {
      ok: false,
      message: 'Web Bluetooth is not supported in this browser. Use Android Chrome or System Print.',
    };
  }

  try {
    const device = await nav.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: COMMON_THERMAL_BLE_SERVICES,
    });
    const server = await device.gatt?.connect();
    if (!server) {
      return { ok: false, message: 'Could not connect to printer GATT server.' };
    }
    const services = await server.getPrimaryServices();
    for (const svc of services) {
      const chars = await svc.getCharacteristics();
      const writable = chars.find((c) => c.properties.write || c.properties.writeWithoutResponse);
      if (writable) {
        connectedBleChar = writable;
        connectedBleDeviceName = device.name || 'BLE Thermal Printer';
        return {
          ok: true,
          deviceName: connectedBleDeviceName,
          message: `Connected to ${connectedBleDeviceName}. Run a test print to verify hardware ESC/POS compatibility.`,
        };
      }
    }
    return {
      ok: false,
      message: 'Connected device has no writable GATT print characteristic. Check printer protocol.',
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Bluetooth printer pairing cancelled.',
    };
  }
}

/**
 * Initiates Web Serial discovery for USB/SPP thermal printers.
 */
export async function pairSerialPrinter(): Promise<{
  ok: boolean;
  deviceName?: string;
  message: string;
}> {
  const nav = navigator as unknown as {
    serial?: {
      requestPort: () => Promise<{
        writable: WritableStream<Uint8Array> | null;
        open: (opts: { baudRate: number }) => Promise<void>;
      }>;
    };
  };
  if (!nav.serial) {
    return {
      ok: false,
      message: 'Web Serial is not supported in this browser. Use Chrome/Edge desktop or System Print.',
    };
  }
  try {
    const port = await nav.serial.requestPort();
    await port.open({ baudRate: 9600 });
    connectedSerialPort = port;
    return {
      ok: true,
      deviceName: 'Serial ESC/POS Printer',
      message: 'Serial port opened at 9600 baud. Run a test print to verify physical output.',
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Serial port selection cancelled.',
    };
  }
}

export function disconnectHardwarePrinters(): void {
  connectedBleChar = null;
  connectedBleDeviceName = null;
  connectedSerialPort = null;
}

/**
 * Dispatches an invoice to the selected printer adapter.
 * Never alters or deletes the saved invoice on failure, and clearly separates
 * job dispatch from verified physical paper output.
 */
export async function printInvoiceWithAdapter(
  invoice: Invoice,
  config: PrinterConfig
): Promise<PrintDispatchResult> {
  // 1. Bluetooth BLE ESC/POS
  if (config.adapterKind === 'bluetooth') {
    if (!connectedBleChar) {
      return {
        dispatched: false,
        hardwareConfirmed: false,
        adapterUsed: 'bluetooth',
        message: 'No Bluetooth printer connected. Pair a printer in Printer Settings or switch to System Print.',
      };
    }
    try {
      const payload = buildEscPosPayload(invoice, config);
      const chunkSize = 100;
      for (let i = 0; i < payload.length; i += chunkSize) {
        await connectedBleChar.writeValue(payload.slice(i, i + chunkSize));
      }
      return {
        dispatched: true,
        hardwareConfirmed: false,
        adapterUsed: 'bluetooth',
        message: `ESC/POS job sent to ${connectedBleDeviceName || 'Bluetooth printer'}. Hardware completion is not confirmed by BLE.`,
      };
    } catch (err) {
      return {
        dispatched: false,
        hardwareConfirmed: false,
        adapterUsed: 'bluetooth',
        message: `Bluetooth print failed: ${err instanceof Error ? err.message : 'Write error'}. Sale remains safely saved.`,
      };
    }
  }

  // 2. Serial ESC/POS
  if (config.adapterKind === 'serial') {
    if (!connectedSerialPort?.writable) {
      return {
        dispatched: false,
        hardwareConfirmed: false,
        adapterUsed: 'serial',
        message: 'No Serial printer connected. Connect a port in Printer Settings or use System Print.',
      };
    }
    try {
      const writer = connectedSerialPort.writable.getWriter();
      const payload = buildEscPosPayload(invoice, config);
      await writer.write(payload);
      writer.releaseLock();
      return {
        dispatched: true,
        hardwareConfirmed: false,
        adapterUsed: 'serial',
        message: 'ESC/POS bytes sent to Serial port. Physical print completion is not confirmed by device.',
      };
    } catch (err) {
      return {
        dispatched: false,
        hardwareConfirmed: false,
        adapterUsed: 'serial',
        message: `Serial print failed: ${err instanceof Error ? err.message : 'Port error'}. Sale remains safely saved.`,
      };
    }
  }

  // 3. System / Browser Thermal Print Dialog (works with Android Print Services & USB/LAN drivers)
  try {
    document.documentElement.style.setProperty('--print-paper-width', `${config.paperWidthMm}mm`);
    window.print();
    return {
      dispatched: true,
      hardwareConfirmed: false,
      adapterUsed: 'browser_print',
      message: `Sent ${config.paperWidthMm}mm receipt to system print service. Confirm physical output on printer.`,
    };
  } catch (err) {
    return {
      dispatched: false,
      hardwareConfirmed: false,
      adapterUsed: 'browser_print',
      message: `Print failed: ${err instanceof Error ? err.message : 'Print dialog blocked'}. Sale remains saved.`,
    };
  }
}
