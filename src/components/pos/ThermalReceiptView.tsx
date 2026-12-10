import React, { useEffect, useState } from 'react';
import { Invoice, PaperWidthMm } from '../../types/pos';
import {
  amountInWordsINR,
  formatInvoiceTimestamp,
  formatPaymentMethodLabel,
  formatPlainAmount,
} from '../../utils/money';
import { generateUpiQrDataUrl } from '../../services/receiptRenderer';
import { isValidUpiId } from '../../services/printerAdapter';

interface ThermalReceiptViewProps {
  invoice: Invoice;
  paperWidthMm: PaperWidthMm;
  showQrWhenConfigured?: boolean;
  onConfigureUpi?: () => void;
  /** Used when rendering the dedicated hidden print DOM node */
  printRootId?: string;
}

/**
 * Monochrome, narrow thermal paper receipt faithful to 58mm / 80mm thermal output.
 * Product names wrap cleanly without pushing prices outside the printable width.
 */
export const ThermalReceiptView: React.FC<ThermalReceiptViewProps> = ({
  invoice,
  paperWidthMm,
  showQrWhenConfigured = true,
  onConfigureUpi,
  printRootId,
}) => {
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const hasValidUpi = isValidUpiId(invoice.shopSnapshot.upiId);

  useEffect(() => {
    let active = true;
    if (!showQrWhenConfigured || !hasValidUpi) {
      setQrUrl(null);
      return;
    }
    generateUpiQrDataUrl(invoice, 148).then((url) => {
      if (active) setQrUrl(url);
    });
    return () => {
      active = false;
    };
  }, [invoice, showQrWhenConfigured, hasValidUpi]);

  const widthClass = paperWidthMm === 80 ? 'w-[308px]' : 'w-[244px]';

  return (
    <div
      id={printRootId}
      className={`${widthClass} max-w-full mx-auto bg-white text-[#111111] font-receipt text-[11px] leading-[1.42] px-3.5 py-4 border border-[#E5E7EB] shadow-[0_2px_10px_rgba(0,0,0,0.05)]`}
    >
      {/* Centered Shop Header */}
      <div className="text-center space-y-0.5">
        <p className="text-[13px] font-semibold tracking-[0.02em] uppercase break-words">
          {invoice.shopSnapshot.shopName}
        </p>
        {invoice.shopSnapshot.address && (
          <p className="text-[10px] leading-[1.35] break-words">
            {invoice.shopSnapshot.address}
          </p>
        )}
        {invoice.shopSnapshot.phone && (
          <p className="text-[10px]">Tel: {invoice.shopSnapshot.phone}</p>
        )}
        {invoice.shopSnapshot.gstin && (
          <p className="text-[10px]">GSTIN: {invoice.shopSnapshot.gstin}</p>
        )}
      </div>

      <div className="my-2 border-t border-dashed border-[#111111]" />

      {/* Invoice Number & Timestamp */}
      <div className="space-y-0.5 text-[10.5px]">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold">Inv: {invoice.invoiceNumber}</span>
          <span>{invoice.billingMode === 'invoice' ? 'TAX INV' : 'RETAIL'}</span>
        </div>
        <div>{formatInvoiceTimestamp(invoice.createdAt)}</div>
        {invoice.customer?.name && (
          <div className="break-words">
            Cust: {invoice.customer.name}
            {invoice.customer.phone ? ` (${invoice.customer.phone})` : ''}
          </div>
        )}
      </div>

      <div className="my-2 border-t border-dashed border-[#111111]" />

      {/* Column Headers */}
      <div className="flex items-center justify-between text-[10px] font-semibold">
        <span>ITEM</span>
        <span>QTY × RATE &nbsp; AMT</span>
      </div>

      <div className="my-1.5 border-t border-dashed border-[#111111]" />

      {/* Itemized Product Rows (Name wraps cleanly on own line so amounts never clip) */}
      <div className="space-y-1.5">
        {invoice.items.map((item) => (
          <div key={`${item.productId}-${item.barcode}`}>
            <p className="font-medium break-words leading-[1.3]">{item.name}</p>
            <div className="flex items-center justify-between gap-2 text-[10.5px]">
              <span className="pl-1.5">
                {item.quantity} {item.unit} × {formatPlainAmount(item.unitPricePaise)}
              </span>
              <span className="font-medium shrink-0">
                {formatPlainAmount(item.lineTotalPaise)}
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className="my-2 border-t border-dashed border-[#111111]" />

      {/* Item & Quantity Counts + Subtotal */}
      <div className="space-y-0.5 text-[10.5px]">
        <div className="flex items-center justify-between gap-2">
          <span>
            Items: {invoice.totalItemsCount} · Qty: {invoice.totalUnitsCount}
          </span>
          <span>{formatPlainAmount(invoice.itemsSubtotalPaise)}</span>
        </div>
        {invoice.additionalCharges.map((chg) => (
          <div key={chg.id} className="flex items-center justify-between gap-2">
            <span className="truncate">{chg.label}</span>
            <span className="shrink-0">{formatPlainAmount(chg.amountPaise)}</span>
          </div>
        ))}
        {invoice.discountPaise > 0 && (
          <div className="flex items-center justify-between gap-2">
            <span>Discount</span>
            <span className="shrink-0">-{formatPlainAmount(invoice.discountPaise)}</span>
          </div>
        )}
      </div>

      {/* Included / Added GST Breakdown */}
      {invoice.taxBreakdown.length > 0 && (
        <>
          <div className="my-2 border-t border-dashed border-[#111111]" />
          <div className="space-y-0.5 text-[10px]">
            <p className="font-semibold">
              {invoice.allTaxInclusive
                ? 'TAX BREAKDOWN (INCL. IN TOTAL)'
                : 'TAX BREAKDOWN'}
            </p>
            {invoice.taxBreakdown.map((grp) => {
              const halfPct = (grp.taxRateBps / 200).toFixed(
                grp.taxRateBps % 200 === 0 ? 0 : 1
              );
              return (
                <div key={grp.taxRateBps} className="space-y-0.5">
                  <div className="flex items-center justify-between gap-1">
                    <span>
                      CGST {halfPct}% + SGST {halfPct}%
                    </span>
                    <span className="shrink-0">{formatPlainAmount(grp.totalTaxPaise)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Emphasized Total */}
      <div className="my-2 border-t-[1.5px] border-b-[1.5px] border-[#111111] py-1.5 flex items-center justify-between text-[13px] font-bold">
        <span>TOTAL</span>
        <span>₹{formatPlainAmount(invoice.totalPaise)}</span>
      </div>

      {/* Amount in Words & Recorded Payment Method */}
      <div className="space-y-1 text-[10px]">
        <p className="break-words leading-[1.35]">{amountInWordsINR(invoice.totalPaise)}</p>
        <div className="flex items-center justify-between pt-0.5 text-[10.5px]">
          <span>Payment (Recorded)</span>
          <span className="font-semibold">{formatPaymentMethodLabel(invoice.paymentMethod)}</span>
        </div>
      </div>

      {/* Real Merchant-Configured UPI QR Area (Never Decorative) */}
      {showQrWhenConfigured && (
        <div className="mt-2.5 pt-2.5 border-t border-dashed border-[#111111] text-center">
          {qrUrl ? (
            <div className="flex flex-col items-center">
              <img
                src={qrUrl}
                alt={`UPI payment QR for ${invoice.shopSnapshot.upiId}`}
                className="w-[122px] h-[122px] block"
                referrerPolicy="no-referrer"
              />
              <p className="text-[10px] font-semibold mt-1">Scan to pay via UPI</p>
              <p className="text-[9.5px] break-all">{invoice.shopSnapshot.upiId}</p>
            </div>
          ) : (
            <div className="py-1.5 px-2 border border-dashed border-[#888888] text-[9.5px] text-[#444444] space-y-1">
              <p className="font-semibold">UPI QR not printed</p>
              <p>Add a valid merchant UPI ID in Shop Profile to generate live payment QRs.</p>
              {onConfigureUpi && (
                <button
                  type="button"
                  onClick={onConfigureUpi}
                  className="underline font-semibold text-[#111111] print:hidden"
                >
                  Configure UPI ID
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Short Thank-You Footer */}
      <div className="mt-2.5 pt-2 border-t border-dashed border-[#111111] text-center text-[10.5px]">
        <p className="break-words">
          {invoice.shopSnapshot.footerNote || 'Thank you for shopping with us!'}
        </p>
      </div>
    </div>
  );
};
