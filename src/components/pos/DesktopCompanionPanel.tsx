import React, { useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Printer,
  ScanBarcode,
} from 'lucide-react';
import { usePos } from '../../store/posStore';
import { formatINR } from '../../utils/money';
import { Invoice } from '../../types/pos';
import { ThermalReceiptView } from './ThermalReceiptView';

interface DesktopCompanionPanelProps {
  activeInvoice: Invoice | null;
  onTriggerTestBarcode: (barcode: string) => void;
  onOpenShopSettings: () => void;
}

/**
 * Desktop-only companion workbench sitting beside the straight-on mobile POS screen.
 * Allows triggering quick barcode lookups from saved products and inspecting the live
 * 58mm/80mm monochrome thermal receipt without adding any chrome inside the mobile POS UI.
 */
export const DesktopCompanionPanel: React.FC<DesktopCompanionPanelProps> = ({
  activeInvoice,
  onTriggerTestBarcode,
  onOpenShopSettings,
}) => {
  const { products, invoices, printerConfig, updatePrinterConfig } = usePos();
  const [notesOpen, setNotesOpen] = useState(false);

  const previewInvoice = activeInvoice || invoices[0] || null;
  const quickProducts = products.slice(0, 3);

  return (
    <aside className="hidden lg:flex flex-col flex-1 min-w-0 max-w-[680px] gap-4 overflow-y-auto pr-1">
      {/* Quick Product Barcode Strip */}
      <section className="bg-white rounded-[16px] border border-[#ECEEF5] p-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="text-[14px] font-semibold text-[#20212B]">
              Quick product barcode lookup
            </h2>
            <p className="text-[12px] text-[#6B6D7E] mt-0.5">
              Tap any saved product below to trigger the live scanner lookup pipeline.
            </p>
          </div>
        </div>

        {quickProducts.length > 0 ? (
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-2.5">
            {quickProducts.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onTriggerTestBarcode(p.barcode)}
                className="p-3 rounded-[12px] bg-[#F7F7FC] hover:bg-[#ECECFA] border border-[#ECEEF5] text-left transition-colors group"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-[12.5px] font-semibold text-[#20212B] truncate">
                    {p.name}
                  </span>
                  <ScanBarcode className="w-3.5 h-3.5 text-[#3546FF] shrink-0" />
                </div>
                <div
                  className="my-2 h-6 w-full flex items-stretch gap-[1.5px] opacity-80"
                  aria-hidden="true"
                >
                  {p.barcode.split('').map((digit, idx) => {
                    const w = (parseInt(digit, 10) % 3) + 1;
                    return (
                      <span
                        key={idx}
                        className="bg-[#20212B] inline-block h-full"
                        style={{ width: `${w * 2}px`, flexGrow: idx % 2 === 0 ? 1 : 0 }}
                      />
                    );
                  })}
                </div>
                <div className="flex items-center justify-between text-[11.5px] tabular-nums">
                  <span className="font-mono text-[#6B6D7E]">{p.barcode}</span>
                  <span className="font-semibold text-[#3546FF]">{formatINR(p.pricePaise)}</span>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="py-5 px-3 rounded-[12px] bg-[#F7F7FC] text-center">
            <p className="text-[13px] font-medium text-[#20212B]">No products saved yet</p>
            <p className="text-[12px] text-[#6B6D7E] mt-0.5">
              Add products under Products, scan a barcode, or restore from Google Sheet.
            </p>
          </div>
        )}

        <div className="mt-2.5 flex items-center justify-between gap-2 pt-2.5 border-t border-[#ECEEF5]">
          <button
            type="button"
            onClick={() => onTriggerTestBarcode('8901234567890')}
            className="text-[12px] font-medium text-[#5D5E6E] hover:text-[#20212B] flex items-center gap-1.5"
          >
            <AlertCircle className="w-3.5 h-3.5 text-[#6B6D7E]" />
            Test scanning a new barcode (8901234567890)
          </button>
          <span className="text-[11.5px] text-[#6B6D7E]">
            Camera scans real physical EAN/UPC packages too
          </span>
        </div>
      </section>

      {/* Live Thermal Receipt Preview (58mm / 80mm) */}
      <section className="bg-white rounded-[16px] border border-[#ECEEF5] p-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <Printer className="w-4 h-4 text-[#3546FF]" />
            <h2 className="text-[14px] font-semibold text-[#20212B]">
              Thermal receipt preview
              {previewInvoice ? ` · ${previewInvoice.invoiceNumber}` : ''}
            </h2>
          </div>
          <div className="inline-flex p-[2px] rounded-lg bg-[#F3F4FA] text-[11.5px] font-medium">
            {([58, 80] as const).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => updatePrinterConfig({ paperWidthMm: w })}
                className={`px-2.5 py-1 rounded-[6px] transition-colors ${
                  printerConfig.paperWidthMm === w
                    ? 'bg-white text-[#20212B] shadow-xs'
                    : 'text-[#8C8D9D]'
                }`}
              >
                {w}mm
              </button>
            ))}
          </div>
        </div>

        {previewInvoice ? (
          <div className="bg-[#F7F7FC] rounded-[12px] py-4 px-3 overflow-x-auto">
            <ThermalReceiptView
              invoice={previewInvoice}
              paperWidthMm={printerConfig.paperWidthMm}
              showQrWhenConfigured={printerConfig.showQrWhenConfigured}
              onConfigureUpi={onOpenShopSettings}
            />
          </div>
        ) : (
          <p className="py-8 text-center text-[13px] text-[#8C8D9D]">
            Complete a sale to preview its thermal receipt.
          </p>
        )}
      </section>

      {/* Implementation & Verification Notes (Observed vs Assumed) */}
      <section className="bg-white rounded-[16px] border border-[#ECEEF5] px-4 py-3">
        <button
          type="button"
          onClick={() => setNotesOpen((v) => !v)}
          className="w-full flex items-center justify-between text-left"
        >
          <span className="text-[13px] font-semibold text-[#20212B]">
            Reference assumptions & hardware verification notes
          </span>
          {notesOpen ? (
            <ChevronUp className="w-4 h-4 text-[#8C8D9D]" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#8C8D9D]" />
          )}
        </button>
        {notesOpen && (
          <ul className="mt-2.5 space-y-1.5 text-[12px] text-[#5D5E6E] leading-relaxed list-disc pl-4">
            <li>
              <strong>Scanner circular button:</strong> Assumed to toggle continuous auto-scan vs.
              single-scan pause mode while preserving exact visual placement.
            </li>
            <li>
              <strong>Retail / Invoice toggle:</strong> Assumed to switch receipt header between
              RETAIL and TAX INV without changing tax math.
            </li>
            <li>
              <strong>Third payment chip:</strong> Labelled clearly as <code>UPI / QR</code>{' '}
              (records payment method locally; does not imply bank settlement verification).
            </li>
            <li>
              <strong>Hardware verification:</strong> Thermal BLE/Serial ESC/POS output requires
              testing on target physical printer hardware; System Print preview is active now.
            </li>
          </ul>
        )}
      </section>
    </aside>
  );
};
