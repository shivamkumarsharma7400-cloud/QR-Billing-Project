import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Clock,
  Copy,
  Image as ImageIcon,
  MessageCircle,
  Printer,
  ReceiptText,
  Settings2,
  Share2,
} from 'lucide-react';
import { Invoice } from '../../types/pos';
import { usePos } from '../../store/posStore';
import {
  formatINR,
  formatInvoiceTimestamp,
  formatPaymentMethodLabel,
} from '../../utils/money';
import {
  getActiveHardwareConnectionLabel,
  printInvoiceWithAdapter,
} from '../../services/printerAdapter';
import {
  buildPlainReceiptText,
  buildWhatsAppBillUrl,
  renderReceiptToDataUrl,
  shareSavedInvoiceReceipt,
} from '../../services/receiptRenderer';
import { ProductBadge } from './ProductBadge';
import { ThermalReceiptView } from './ThermalReceiptView';
import { ModalSheet } from './ModalSheet';

interface InvoiceDetailScreenProps {
  invoice: Invoice;
  onBack: () => void;
  onOpenPrinterSettings: () => void;
  onOpenShopSettings: () => void;
}

export const InvoiceDetailScreen: React.FC<InvoiceDetailScreenProps> = ({
  invoice,
  onBack,
  onOpenPrinterSettings,
  onOpenShopSettings,
}) => {
  const { printerConfig, appendInvoiceHistory } = usePos();
  const [moreActionsOpen, setMoreActionsOpen] = useState(false);
  const [receiptPreviewOpen, setReceiptPreviewOpen] = useState(false);
  const [shareSheetOpen, setShareSheetOpen] = useState(false);
  const [receiptImageUrl, setReceiptImageUrl] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<{
    tone: 'neutral' | 'warning';
    text: string;
  } | null>(null);
  const [printing, setPrinting] = useState(false);
  const [sharing, setSharing] = useState(false);

  const handlePrint = async () => {
    if (printing) return;
    setPrinting(true);
    setStatusNotice(null);

    const res = await printInvoiceWithAdapter(invoice, printerConfig);
    setPrinting(false);

    if (res.dispatched) {
      appendInvoiceHistory(
        invoice.id,
        'Receipt print dispatched',
        `${printerConfig.paperWidthMm}mm · ${res.adapterUsed}`
      );
      setStatusNotice({ tone: 'neutral', text: res.message });
    } else {
      setStatusNotice({ tone: 'warning', text: res.message });
    }
  };

  const handleOpenShareSheet = async () => {
    setShareSheetOpen(true);
    if (!receiptImageUrl) {
      const url = await renderReceiptToDataUrl(invoice, printerConfig.paperWidthMm);
      if (url) setReceiptImageUrl(url);
    }
  };

  const handleShareReceiptImage = async () => {
    if (sharing) return;
    setSharing(true);
    setStatusNotice(null);
    const res = await shareSavedInvoiceReceipt(invoice, printerConfig.paperWidthMm);
    setSharing(false);
    if (res.ok) {
      appendInvoiceHistory(invoice.id, 'Receipt image shared', res.method);
      setStatusNotice({ tone: 'neutral', text: res.message });
      setShareSheetOpen(false);
    } else if (res.message !== 'Share cancelled.') {
      setStatusNotice({ tone: 'warning', text: res.message });
    }
  };

  const handleWhatsAppTextShare = () => {
    const waUrl = buildWhatsAppBillUrl(invoice);
    appendInvoiceHistory(invoice.id, 'Opened WhatsApp bill share');
    window.location.href = waUrl;
    setShareSheetOpen(false);
  };

  const handleCopySummary = async () => {
    const text = buildPlainReceiptText(invoice);
    try {
      await navigator.clipboard.writeText(text);
      setStatusNotice({ tone: 'neutral', text: 'Invoice text copied to clipboard.' });
    } catch {
      setStatusNotice({ tone: 'warning', text: 'Clipboard unavailable in this browser.' });
    }
  };

  const activeHw = getActiveHardwareConnectionLabel();

  return (
    <div className="flex flex-col h-full w-full bg-white overflow-hidden relative">
      {/* Safe-area Top Bar — cleanly below status bar */}
      <header className="shrink-0 bg-white border-b border-[#ECEEF5] pt-[env(safe-area-inset-top,0px)]">
        <div className="px-3 h-[54px] flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="min-h-[40px] min-w-[36px] -ml-1 flex items-center justify-center text-[#20212B] active:opacity-70"
              aria-label="Back"
            >
              <ChevronLeft className="w-[22px] h-[22px]" strokeWidth={2} />
            </button>
            <h1 className="text-[16.5px] font-semibold text-[#20212B] tabular-nums tracking-[-0.01em] truncate">
              {invoice.invoiceNumber}
            </h1>
          </div>

          <button
            type="button"
            onClick={() => setReceiptPreviewOpen(true)}
            className="px-2.5 py-1.5 rounded-lg text-[12.5px] font-medium text-[#3546FF] hover:bg-[#F7F7FC] flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <ReceiptText className="w-3.5 h-3.5" strokeWidth={1.9} />
            Receipt
          </button>
        </div>
      </header>

      {/* Scrollable Invoice Content */}
      <div className="flex-1 overflow-y-auto px-4 pb-28">
        <div className="pt-5 pb-5 text-center border-b border-[#ECEEF5]">
          <p className="text-[28px] font-bold text-[#20212B] tabular-nums tracking-[-0.025em] leading-tight">
            {formatINR(invoice.totalPaise)}
          </p>
          <p className="text-[12.5px] text-[#6B6D7E] mt-1.5">
            {formatInvoiceTimestamp(invoice.createdAt)}
          </p>
          <div className="mt-1.5 flex items-center justify-center flex-wrap gap-x-2 gap-y-0.5 text-[12px] text-[#5D5E6E]">
            <span className="font-medium text-[#20212B]">
              {formatPaymentMethodLabel(invoice.paymentMethod)}
            </span>
            <span aria-hidden="true" className="text-[#C7C9D9]">
              ·
            </span>
            <span className="tabular-nums">
              {invoice.totalItemsCount}{' '}
              {invoice.totalItemsCount === 1 ? 'item' : 'items'} ({invoice.totalUnitsCount}{' '}
              {invoice.totalUnitsCount === 1 ? 'unit' : 'units'})
            </span>
            {invoice.customer?.name && (
              <>
                <span aria-hidden="true" className="text-[#C7C9D9]">
                  ·
                </span>
                <span className="truncate max-w-[140px]">{invoice.customer.name}</span>
              </>
            )}
          </div>
        </div>

        {statusNotice && (
          <div
            className={`mt-3 px-3 py-2.5 rounded-[10px] text-[12.5px] flex items-start gap-2 ${
              statusNotice.tone === 'warning'
                ? 'bg-[#FFF7ED] text-[#9A3412] border border-[#FED7AA]'
                : 'bg-[#F7F7FC] text-[#20212B] border border-[#ECEEF5]'
            }`}
          >
            <CheckCircle2
              className={`w-4 h-4 shrink-0 mt-0.5 ${
                statusNotice.tone === 'warning' ? 'text-[#EA580C]' : 'text-[#3546FF]'
              }`}
              strokeWidth={1.9}
            />
            <span className="leading-snug">{statusNotice.text}</span>
          </div>
        )}

        {/* Purchased Products Vertical List */}
        <section className="pt-3">
          <div className="divide-y divide-[#ECEEF5]">
            {invoice.items.map((item) => (
              <div
                key={`${item.productId}-${item.barcode}`}
                className="py-3 flex items-start gap-3"
              >
                <ProductBadge name={item.name} size="md" variant="initial" />
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-medium text-[#20212B] leading-[1.3] break-words">
                    {item.name}
                  </p>
                  <p className="text-[12px] text-[#6B6D7E] tabular-nums mt-0.5">
                    {item.quantity} × {formatINR(item.unitPricePaise)}
                    {item.taxRateBps > 0
                      ? ` · GST ${item.taxRateBps / 100}% ${
                          item.taxMode === 'inclusive' ? 'incl.' : 'excl.'
                        }`
                      : ''}
                  </p>
                  {item.hsnCode && (
                    <p className="text-[11px] text-[#6B6D7E] mt-0.5">HSN {item.hsnCode}</p>
                  )}
                </div>
                <span className="text-[14px] font-semibold text-[#20212B] tabular-nums shrink-0 pt-0.5">
                  {formatINR(item.lineTotalPaise)}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Subtotal & Grouped Tax Breakdown */}
        <section className="mt-2 pt-3 border-t border-[#ECEEF5] space-y-2 text-[13px]">
          <div className="flex items-center justify-between text-[#5D5E6E]">
            <span>Subtotal</span>
            <span className="tabular-nums font-medium text-[#20212B]">
              {formatINR(invoice.itemsSubtotalPaise)}
            </span>
          </div>

          {invoice.additionalCharges.map((chg) => (
            <div key={chg.id} className="flex items-center justify-between text-[#5D5E6E]">
              <span>{chg.label}</span>
              <span className="tabular-nums text-[#20212B]">+{formatINR(chg.amountPaise)}</span>
            </div>
          ))}

          {invoice.discountPaise > 0 && (
            <div className="flex items-center justify-between text-[#15803D]">
              <span>Discount</span>
              <span className="tabular-nums">-{formatINR(invoice.discountPaise)}</span>
            </div>
          )}

          {invoice.taxBreakdown.length > 0 && (
            <div className="pt-1.5 border-t border-dashed border-[#ECEEF5] space-y-1">
              <div className="flex items-center justify-between text-[11.5px] font-medium text-[#6B6D7E]">
                <span>
                  {invoice.allTaxInclusive
                    ? 'Tax breakdown (included in total)'
                    : 'Tax breakdown'}
                </span>
                <span className="tabular-nums">{formatINR(invoice.totalTaxPaise)}</span>
              </div>
              {invoice.taxBreakdown.map((grp) => {
                const half = (grp.taxRateBps / 200).toFixed(grp.taxRateBps % 200 === 0 ? 0 : 1);
                return (
                  <div
                    key={grp.taxRateBps}
                    className="flex items-center justify-between text-[12px] text-[#6B6D7E]"
                  >
                    <span>
                      CGST {half}% + SGST {half}% on {formatINR(grp.taxableValuePaise)}
                    </span>
                    <span className="tabular-nums">
                      {formatINR(grp.cgstPaise)} + {formatINR(grp.sgstPaise)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <div className="pt-2 border-t border-[#ECEEF5] flex items-center justify-between text-[14.5px] font-semibold text-[#20212B]">
            <span>Total</span>
            <span className="tabular-nums">{formatINR(invoice.totalPaise)}</span>
          </div>
        </section>

        {/* "More actions" Row */}
        <section className="mt-4 pt-3 border-t border-[#ECEEF5]">
          <button
            type="button"
            onClick={() => setMoreActionsOpen((o) => !o)}
            className="w-full py-2 flex items-center justify-between text-left"
          >
            <span className="text-[14px] font-medium text-[#20212B]">More actions</span>
            {moreActionsOpen ? (
              <ChevronUp className="w-4 h-4 text-[#6B6D7E]" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#6B6D7E]" />
            )}
          </button>

          {moreActionsOpen && (
            <div className="mt-1.5 space-y-1.5 pb-1">
              <button
                type="button"
                onClick={() => setReceiptPreviewOpen(true)}
                className="w-full px-3 py-2.5 rounded-[10px] bg-[#F7F7FC] hover:bg-[#ECECFA] flex items-center justify-between text-[13px] font-medium text-[#20212B] transition-colors"
              >
                <span className="flex items-center gap-2">
                  <ReceiptText className="w-4 h-4 text-[#3546FF]" strokeWidth={1.8} />
                  Preview {printerConfig.paperWidthMm}mm thermal receipt
                </span>
              </button>

              <button
                type="button"
                onClick={handleCopySummary}
                className="w-full px-3 py-2.5 rounded-[10px] bg-[#F7F7FC] hover:bg-[#ECECFA] flex items-center justify-between text-[13px] font-medium text-[#20212B] transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Copy className="w-4 h-4 text-[#5D5E6E]" strokeWidth={1.8} />
                  Copy plain-text summary
                </span>
              </button>

              <button
                type="button"
                onClick={onOpenPrinterSettings}
                className="w-full px-3 py-2.5 rounded-[10px] bg-[#F7F7FC] hover:bg-[#ECECFA] flex items-center justify-between text-[13px] font-medium text-[#20212B] transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Settings2 className="w-4 h-4 text-[#5D5E6E]" strokeWidth={1.8} />
                  Printer settings ({activeHw || `${printerConfig.paperWidthMm}mm System Print`})
                </span>
              </button>
            </div>
          )}
        </section>

        {/* "History" Section */}
        <section className="mt-3 pt-3 border-t border-[#ECEEF5]">
          <h2 className="text-[13px] font-semibold text-[#20212B] mb-2.5">History</h2>
          <div className="space-y-3">
            {invoice.history.map((entry) => (
              <div key={entry.id} className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-7 h-7 rounded-full bg-[#ECECFA] text-[#4854E8] flex items-center justify-center shrink-0 mt-0.5">
                    <Clock className="w-3.5 h-3.5" strokeWidth={1.9} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-medium text-[#20212B] leading-snug">
                      {entry.action}
                    </p>
                    <p className="text-[11.5px] text-[#6B6D7E] mt-0.5">
                      {entry.operator} · {formatInvoiceTimestamp(entry.timestamp)}
                    </p>
                    {entry.note && (
                      <p className="text-[11px] text-[#6B6D7E] mt-0.5">{entry.note}</p>
                    )}
                  </div>
                </div>
                {typeof entry.amountPaise === 'number' && (
                  <span className="text-[13.5px] font-semibold text-[#20212B] tabular-nums shrink-0">
                    {formatINR(entry.amountPaise)}
                  </span>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Fixed Bottom Action Area: "Share receipt" (left) & Filled Blue "Print" (right) */}
      <div className="absolute inset-x-0 bottom-0 bg-white/95 backdrop-blur-sm border-t border-[#ECEEF5] px-4 pt-3 pb-safe flex items-center gap-2.5 z-20">
        <button
          type="button"
          onClick={handleOpenShareSheet}
          className="flex-1 h-[48px] px-4 rounded-full bg-[#F3F4FA] hover:bg-[#ECECFA] text-[#20212B] text-[14px] font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
        >
          <Share2 className="w-[16px] h-[16px] text-[#3546FF]" strokeWidth={2} />
          <span>Share receipt</span>
        </button>

        <button
          type="button"
          onClick={handlePrint}
          disabled={printing}
          className="flex-1 h-[48px] px-4 rounded-full bg-[#3546FF] hover:bg-[#2838EB] active:bg-[#1F2ED6] text-white text-[14.5px] font-semibold flex items-center justify-center gap-2 transition-colors shadow-[0_6px_18px_-6px_rgba(53,70,255,0.45)] whitespace-nowrap"
        >
          <Printer className="w-[16px] h-[16px]" strokeWidth={2} />
          <span>{printing ? 'Sending…' : 'Print'}</span>
        </button>
      </div>

      {/* Dedicated Share Receipt Sheet (Native Android Image Share + Direct WhatsApp) */}
      <ModalSheet
        open={shareSheetOpen}
        title="Share receipt"
        subtitle="Send the receipt PNG image directly to WhatsApp or any installed app."
        onClose={() => setShareSheetOpen(false)}
      >
        <div className="space-y-3">
          {receiptImageUrl && (
            <div className="bg-[#F7F7FC] rounded-[12px] p-3 flex justify-center max-h-[260px] overflow-y-auto border border-[#ECEEF5]">
              <img
                src={receiptImageUrl}
                alt={`Receipt ${invoice.invoiceNumber}`}
                className="w-[210px] h-auto shadow-sm border border-[#E5E7EB]"
                referrerPolicy="no-referrer"
              />
            </div>
          )}

          <button
            type="button"
            disabled={sharing}
            onClick={handleShareReceiptImage}
            className="w-full h-11 rounded-full bg-[#3546FF] hover:bg-[#2838EB] text-white text-[14px] font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <ImageIcon className="w-4 h-4" />
            <span>{sharing ? 'Opening share sheet…' : 'Share receipt image (WhatsApp / Apps)'}</span>
          </button>

          <button
            type="button"
            onClick={handleWhatsAppTextShare}
            className="w-full h-11 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white text-[14px] font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <MessageCircle className="w-4 h-4" />
            <span>
              Send bill on WhatsApp
              {invoice.customer?.phone ? ` (${invoice.customer.phone})` : ''}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              handleCopySummary();
              setShareSheetOpen(false);
            }}
            className="w-full h-10 rounded-full bg-[#F3F4FA] text-[#20212B] text-[13px] font-medium flex items-center justify-center gap-1.5"
          >
            <Copy className="w-3.5 h-3.5" />
            Copy bill text
          </button>
        </div>
      </ModalSheet>

      {/* Thermal Receipt Preview Sheet */}
      <ModalSheet
        open={receiptPreviewOpen}
        title={`Thermal receipt (${printerConfig.paperWidthMm}mm)`}
        subtitle="Monochrome preview matching ESC/POS and thermal print output."
        onClose={() => setReceiptPreviewOpen(false)}
      >
        <div className="bg-[#F7F7FC] py-4 px-2 rounded-xl overflow-x-auto">
          <ThermalReceiptView
            invoice={invoice}
            paperWidthMm={printerConfig.paperWidthMm}
            showQrWhenConfigured={printerConfig.showQrWhenConfigured}
            onConfigureUpi={() => {
              setReceiptPreviewOpen(false);
              onOpenShopSettings();
            }}
          />
        </div>

        <div className="mt-3.5 flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenPrinterSettings}
            className="h-10 px-4 rounded-full bg-[#F3F4FA] text-[#20212B] text-[13px] font-medium"
          >
            Printer setup
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="flex-1 h-10 rounded-full bg-[#3546FF] text-white text-[13.5px] font-semibold hover:bg-[#2838EB]"
          >
            Print now
          </button>
        </div>
      </ModalSheet>

      {/* Dedicated Hidden DOM Root for Native Thermal Window Printing */}
      <div className="hidden print:block">
        <ThermalReceiptView
          printRootId="thermal-receipt-print-root"
          invoice={invoice}
          paperWidthMm={printerConfig.paperWidthMm}
          showQrWhenConfigured={printerConfig.showQrWhenConfigured}
        />
      </div>
    </div>
  );
};
