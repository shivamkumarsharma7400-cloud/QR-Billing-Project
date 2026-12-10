import QRCode from 'qrcode';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { Invoice, PaperWidthMm } from '../types/pos';
import {
  amountInWordsINR,
  formatInvoiceTimestamp,
  formatPaymentMethodLabel,
  formatPlainAmount,
} from '../utils/money';
import { buildMerchantUpiUri, wrapReceiptText } from './printerAdapter';

/**
 * Generates a data URL for a real merchant UPI QR code, or null when UPI is unconfigured.
 */
export async function generateUpiQrDataUrl(invoice: Invoice, width = 180): Promise<string | null> {
  const uri = buildMerchantUpiUri(invoice);
  if (!uri) return null;
  try {
    return await QRCode.toDataURL(uri, {
      width,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#000000', light: '#FFFFFF' },
    });
  } catch {
    return null;
  }
}

async function renderReceiptCanvas(
  invoice: Invoice,
  paperWidthMm: PaperWidthMm = 58
): Promise<HTMLCanvasElement | null> {
  const canvasWidth = paperWidthMm === 80 ? 576 : 420;
  const cols = paperWidthMm === 80 ? 44 : 32;
  const padX = 24;
  const lineHeight = 20;
  const qrDataUrl = await generateUpiQrDataUrl(invoice, 156);

  type DrawOp =
    | { kind: 'center'; text: string; bold?: boolean; size?: number }
    | { kind: 'lr'; left: string; right: string; bold?: boolean; size?: number }
    | { kind: 'left'; text: string; bold?: boolean; size?: number }
    | { kind: 'hr'; style?: 'dashed' | 'solid' }
    | { kind: 'spacer'; h: number }
    | { kind: 'qr' };

  const ops: DrawOp[] = [];
  for (const l of wrapReceiptText(invoice.shopSnapshot.shopName.toUpperCase(), cols - 2)) {
    ops.push({ kind: 'center', text: l, bold: true, size: 15 });
  }
  if (invoice.shopSnapshot.address) {
    for (const l of wrapReceiptText(invoice.shopSnapshot.address, cols)) {
      ops.push({ kind: 'center', text: l, size: 11.5 });
    }
  }
  if (invoice.shopSnapshot.phone) {
    ops.push({ kind: 'center', text: `Phone: ${invoice.shopSnapshot.phone}`, size: 11.5 });
  }
  if (invoice.shopSnapshot.gstin) {
    ops.push({ kind: 'center', text: `GSTIN: ${invoice.shopSnapshot.gstin}`, size: 11.5 });
  }
  ops.push({ kind: 'hr', style: 'dashed' });
  ops.push({
    kind: 'lr',
    left: `Invoice: ${invoice.invoiceNumber}`,
    right: invoice.billingMode === 'invoice' ? 'TAX INVOICE' : 'RETAIL BILL',
    bold: true,
    size: 12,
  });
  ops.push({ kind: 'left', text: formatInvoiceTimestamp(invoice.createdAt), size: 11.5 });
  if (invoice.customer?.name) {
    ops.push({
      kind: 'left',
      text: `Customer: ${invoice.customer.name}${invoice.customer.phone ? ` (${invoice.customer.phone})` : ''}`,
      size: 11.5,
    });
  }
  ops.push({ kind: 'hr', style: 'dashed' });
  ops.push({ kind: 'lr', left: 'ITEM', right: 'QTY x RATE    AMT', bold: true, size: 11.5 });
  ops.push({ kind: 'hr', style: 'dashed' });

  for (const item of invoice.items) {
    for (const nl of wrapReceiptText(item.name, cols)) {
      ops.push({ kind: 'left', text: nl, bold: true, size: 12.5 });
    }
    ops.push({
      kind: 'lr',
      left: `  ${item.quantity} ${item.unit} x ${formatPlainAmount(item.unitPricePaise)}`,
      right: formatPlainAmount(item.lineTotalPaise),
      size: 12,
    });
  }

  ops.push({ kind: 'hr', style: 'dashed' });
  ops.push({
    kind: 'lr',
    left: `Items: ${invoice.totalItemsCount}  Qty: ${invoice.totalUnitsCount}`,
    right: `Subtotal: ${formatPlainAmount(invoice.itemsSubtotalPaise)}`,
    size: 12,
  });

  for (const chg of invoice.additionalCharges) {
    ops.push({ kind: 'lr', left: chg.label, right: formatPlainAmount(chg.amountPaise), size: 12 });
  }
  if (invoice.discountPaise > 0) {
    ops.push({
      kind: 'lr',
      left: 'Discount',
      right: `-${formatPlainAmount(invoice.discountPaise)}`,
      size: 12,
    });
  }

  if (invoice.taxBreakdown.length > 0) {
    ops.push({ kind: 'hr', style: 'dashed' });
    ops.push({
      kind: 'left',
      text: invoice.allTaxInclusive ? 'GST SUMMARY (INCLUDED IN TOTAL)' : 'GST SUMMARY',
      bold: true,
      size: 11,
    });
    for (const grp of invoice.taxBreakdown) {
      ops.push({
        kind: 'lr',
        left: `GST ${grp.taxRatePercentLabel} (CGST+SGST)`,
        right: formatPlainAmount(grp.totalTaxPaise),
        size: 11.5,
      });
    }
  }

  ops.push({ kind: 'hr', style: 'solid' });
  ops.push({
    kind: 'lr',
    left: 'TOTAL',
    right: `₹${formatPlainAmount(invoice.totalPaise)}`,
    bold: true,
    size: 16,
  });
  ops.push({ kind: 'hr', style: 'solid' });

  for (const wl of wrapReceiptText(amountInWordsINR(invoice.totalPaise), cols)) {
    ops.push({ kind: 'left', text: wl, size: 11 });
  }
  ops.push({
    kind: 'lr',
    left: 'Payment Method (Recorded)',
    right: formatPaymentMethodLabel(invoice.paymentMethod),
    bold: true,
    size: 12,
  });

  if (qrDataUrl) {
    ops.push({ kind: 'spacer', h: 8 });
    ops.push({ kind: 'qr' });
    ops.push({ kind: 'center', text: 'Scan to pay via UPI', bold: true, size: 11.5 });
    ops.push({ kind: 'center', text: invoice.shopSnapshot.upiId || '', size: 11 });
  }

  ops.push({ kind: 'hr', style: 'dashed' });
  for (const fl of wrapReceiptText(invoice.shopSnapshot.footerNote || 'Thank you!', cols)) {
    ops.push({ kind: 'center', text: fl, size: 12 });
  }

  let totalHeight = 32;
  for (const op of ops) {
    if (op.kind === 'hr') totalHeight += 14;
    else if (op.kind === 'spacer') totalHeight += op.h;
    else if (op.kind === 'qr') totalHeight += 168;
    else totalHeight += lineHeight + (op.size && op.size >= 15 ? 4 : 0);
  }
  totalHeight += 24;

  const dpr = 2;
  const canvas = document.createElement('canvas');
  canvas.width = canvasWidth * dpr;
  canvas.height = totalHeight * dpr;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.scale(dpr, dpr);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvasWidth, totalHeight);
  ctx.fillStyle = '#000000';
  ctx.textBaseline = 'top';

  let qrImg: HTMLImageElement | null = null;
  if (qrDataUrl) {
    qrImg = await new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = qrDataUrl;
    });
  }

  let y = 24;
  for (const op of ops) {
    if (op.kind === 'spacer') {
      y += op.h;
    } else if (op.kind === 'hr') {
      y += 6;
      ctx.save();
      ctx.strokeStyle = '#111111';
      ctx.lineWidth = op.style === 'solid' ? 1.5 : 1;
      if (op.style === 'dashed') ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(padX, y);
      ctx.lineTo(canvasWidth - padX, y);
      ctx.stroke();
      ctx.restore();
      y += 8;
    } else if (op.kind === 'qr') {
      if (qrImg) {
        const size = 156;
        ctx.drawImage(qrImg, (canvasWidth - size) / 2, y, size, size);
      }
      y += 168;
    } else {
      const size = op.size ?? 12;
      ctx.font = `${op.bold ? '600' : '400'} ${size}px "JetBrains Mono", monospace`;
      if (op.kind === 'center') {
        ctx.textAlign = 'center';
        ctx.fillText(op.text, canvasWidth / 2, y);
      } else if (op.kind === 'left') {
        ctx.textAlign = 'left';
        ctx.fillText(op.text, padX, y);
      } else if (op.kind === 'lr') {
        ctx.textAlign = 'left';
        ctx.fillText(op.left, padX, y);
        ctx.textAlign = 'right';
        ctx.fillText(op.right, canvasWidth - padX, y);
      }
      y += lineHeight + (size >= 15 ? 4 : 0);
    }
  }

  return canvas;
}

export async function renderReceiptToDataUrl(
  invoice: Invoice,
  paperWidthMm: PaperWidthMm = 58
): Promise<string | null> {
  const canvas = await renderReceiptCanvas(invoice, paperWidthMm);
  if (!canvas) return null;
  return canvas.toDataURL('image/png');
}

export async function renderReceiptToPngBlob(
  invoice: Invoice,
  paperWidthMm: PaperWidthMm = 58
): Promise<Blob | null> {
  const canvas = await renderReceiptCanvas(invoice, paperWidthMm);
  if (!canvas) return null;
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}

export function buildPlainReceiptText(invoice: Invoice): string {
  const lines = [
    `*${invoice.shopSnapshot.shopName}*`,
    `Invoice: ${invoice.invoiceNumber}`,
    `Date: ${formatInvoiceTimestamp(invoice.createdAt)}`,
    invoice.customer?.name ? `Customer: ${invoice.customer.name}` : '',
    '------------------------',
    ...invoice.items.map(
      (i) =>
        `${i.name}\n  ${i.quantity} ${i.unit} × ₹${formatPlainAmount(i.unitPricePaise)} = ₹${formatPlainAmount(i.lineTotalPaise)}`
    ),
    '------------------------',
    `*Total: ₹${formatPlainAmount(invoice.totalPaise)}*`,
    `Payment: ${formatPaymentMethodLabel(invoice.paymentMethod)}`,
    invoice.shopSnapshot.footerNote || 'Thank you!',
  ].filter(Boolean);
  return lines.join('\n');
}

/**
 * Builds a direct WhatsApp share link pre-filled with the formatted bill
 * (and customer's phone number when available).
 */
export function buildWhatsAppBillUrl(invoice: Invoice): string {
  const text = encodeURIComponent(buildPlainReceiptText(invoice));
  const rawPhone = (invoice.customer?.phone || '').replace(/\D/g, '');
  if (rawPhone.length === 10) {
    return `https://wa.me/91${rawPhone}?text=${text}`;
  }
  if (rawPhone.length > 10) {
    return `https://wa.me/${rawPhone}?text=${text}`;
  }
  return `https://wa.me/?text=${text}`;
}

/**
 * Shares the saved invoice receipt PNG image:
 * - On Android APK (Capacitor): writes PNG to Cache via @capacitor/filesystem and opens the
 *   native Android Share Sheet via @capacitor/share so the user can send the image directly to WhatsApp!
 * - On Web browsers: uses Web Share API (files) -> Web Share API (text) -> PNG download fallback.
 */
export async function shareSavedInvoiceReceipt(
  invoice: Invoice,
  paperWidthMm: PaperWidthMm
): Promise<{
  ok: boolean;
  method: 'capacitor_native_image' | 'native_share_file' | 'native_share_text' | 'download_png';
  message: string;
}> {
  const fileName = `${invoice.invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}-receipt.png`;
  const plainSummary = buildPlainReceiptText(invoice);

  // 1. Native Android / iOS Capacitor APK path — guaranteed WhatsApp image sharing!
  if (Capacitor.isNativePlatform()) {
    try {
      const dataUrl = await renderReceiptToDataUrl(invoice, paperWidthMm);
      if (dataUrl) {
        const base64Data = dataUrl.split(',')[1];
        const written = await Filesystem.writeFile({
          path: fileName,
          data: base64Data,
          directory: Directory.Cache,
        });
        await Share.share({
          title: `Receipt ${invoice.invoiceNumber}`,
          text: `${invoice.shopSnapshot.shopName} — Invoice ${invoice.invoiceNumber} (₹${formatPlainAmount(invoice.totalPaise)})`,
          files: [written.uri],
          dialogTitle: 'Share receipt to WhatsApp or apps',
        });
        return {
          ok: true,
          method: 'capacitor_native_image',
          message: 'Receipt image shared.',
        };
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.toLowerCase().includes('cancel')) {
        return { ok: false, method: 'capacitor_native_image', message: 'Share cancelled.' };
      }
      // Fall back to Capacitor text share if file share fails
      try {
        await Share.share({
          title: `Receipt ${invoice.invoiceNumber}`,
          text: plainSummary,
          dialogTitle: 'Share receipt',
        });
        return {
          ok: true,
          method: 'native_share_text',
          message: 'Receipt text shared.',
        };
      } catch {
        return {
          ok: false,
          method: 'capacitor_native_image',
          message: 'Could not open Android share sheet. Use WhatsApp button below.',
        };
      }
    }
  }

  // 2. Web Share API (Mobile Chrome / Safari)
  const blob = await renderReceiptToPngBlob(invoice, paperWidthMm);
  if (blob && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    const file = new File([blob], fileName, { type: 'image/png' });
    const canShareFiles =
      typeof navigator.canShare === 'function' ? navigator.canShare({ files: [file] }) : false;

    if (canShareFiles) {
      try {
        await navigator.share({
          title: `Receipt ${invoice.invoiceNumber}`,
          text: plainSummary,
          files: [file],
        });
        return {
          ok: true,
          method: 'native_share_file',
          message: 'Receipt image shared.',
        };
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return { ok: false, method: 'native_share_file', message: 'Share cancelled.' };
        }
      }
    }

    try {
      await navigator.share({
        title: `Receipt ${invoice.invoiceNumber}`,
        text: plainSummary,
      });
      return {
        ok: true,
        method: 'native_share_text',
        message: 'Receipt summary shared.',
      };
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return { ok: false, method: 'native_share_text', message: 'Share cancelled.' };
      }
    }
  }

  // 3. Desktop Browser Fallback: direct PNG download
  if (blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    return {
      ok: true,
      method: 'download_png',
      message: `Saved ${fileName} for sharing.`,
    };
  }

  return {
    ok: false,
    method: 'download_png',
    message: 'Unable to generate receipt image.',
  };
}
