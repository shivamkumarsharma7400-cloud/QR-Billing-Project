import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Printer,
  ScanBarcode,
  ShoppingCart,
  Store,
  X,
} from 'lucide-react';
import { usePos } from '../../store/posStore';

interface OnboardingGuideProps {
  open: boolean;
  onFinish: (goTo: 'scan' | 'settings') => void;
}

/**
 * First-time quick start guide shown on initial app launch (and replayable from Home/Settings).
 * Styled strictly in the reference white-and-royal-blue compact design language.
 */
export const OnboardingGuide: React.FC<OnboardingGuideProps> = ({ open, onFinish }) => {
  const { shopProfile, updateShopProfile } = usePos();
  const [step, setStep] = useState(0);
  const [shopName, setShopName] = useState(shopProfile.shopName);
  const [operatorName, setOperatorName] = useState(shopProfile.operatorName);

  if (!open) return null;

  const totalSteps = 4;

  const handleComplete = (target: 'scan' | 'settings' = 'scan') => {
    if (shopName.trim()) {
      updateShopProfile({
        shopName: shopName.trim(),
        operatorName: operatorName.trim() || shopProfile.operatorName,
      });
    }
    setStep(0);
    onFinish(target);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#14151F]/50 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Quick start guide"
    >
      <div className="w-full max-w-[384px] bg-white rounded-[20px] border border-[#ECEEF5] shadow-[0_20px_50px_-18px_rgba(20,21,34,0.3)] overflow-hidden flex flex-col">
        {/* Top Progress Bar & Skip */}
        <div className="px-4 pt-4 pb-2 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-1" aria-label={`Step ${step + 1} of ${totalSteps}`}>
            {Array.from({ length: totalSteps }).map((_, idx) => (
              <span
                key={idx}
                className={`h-1 rounded-full flex-1 transition-colors ${
                  idx <= step ? 'bg-[#3546FF]' : 'bg-[#ECECFA]'
                }`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => handleComplete('scan')}
            className="text-[12.5px] font-medium text-[#8C8D9D] hover:text-[#20212B] px-1.5 py-1 flex items-center gap-1 shrink-0"
          >
            <span>Skip</span>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Step Content */}
        <div className="px-5 pt-3 pb-5">
          {step === 0 && (
            <div>
              <div className="w-11 h-11 rounded-[12px] bg-[#ECECFA] text-[#3546FF] flex items-center justify-center mb-3.5">
                <ScanBarcode className="w-6 h-6" strokeWidth={1.8} />
              </div>
              <p className="text-[11.5px] font-semibold text-[#3546FF]">Step 1 of 4</p>
              <h2 className="text-[19px] font-semibold text-[#20212B] tracking-[-0.015em] mt-1">
                Scan barcodes to add items
              </h2>
              <p className="text-[13.5px] text-[#5D5E6E] mt-2 leading-[1.5]">
                Point your rear camera at packaged products to add them straight to the active
                cart. The camera stays open while you scan.
              </p>

              <div className="mt-4 space-y-2 bg-[#F7F7FC] rounded-[12px] p-3 text-[12.5px] text-[#20212B]">
                <div className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#3546FF] shrink-0 mt-0.5" strokeWidth={2.2} />
                  <span>
                    Use <strong>Type code</strong> for manual barcode entry or quick test items.
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#3546FF] shrink-0 mt-0.5" strokeWidth={2.2} />
                  <span>
                    Unknown barcodes open a prompt to map or create a new catalogue item.
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#3546FF] shrink-0 mt-0.5" strokeWidth={2.2} />
                  <span>
                    Toggle <strong>Torch</strong> and <strong>Zoom</strong> right over the preview.
                  </span>
                </div>
              </div>
            </div>
          )}

          {step === 1 && (
            <div>
              <div className="w-11 h-11 rounded-[12px] bg-[#ECECFA] text-[#3546FF] flex items-center justify-center mb-3.5">
                <ShoppingCart className="w-6 h-6" strokeWidth={1.8} />
              </div>
              <p className="text-[11.5px] font-semibold text-[#3546FF]">Step 2 of 4</p>
              <h2 className="text-[19px] font-semibold text-[#20212B] tracking-[-0.015em] mt-1">
                Adjust cart, hold, or charge
              </h2>
              <p className="text-[13.5px] text-[#5D5E6E] mt-2 leading-[1.5]">
                Tap the blue <strong>View cart</strong> bar to review quantities, switch between
                Retail and Invoice modes, or add an optional customer and extra charges.
              </p>

              <div className="mt-4 space-y-2 bg-[#F7F7FC] rounded-[12px] p-3 text-[12.5px] text-[#20212B]">
                <div className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#3546FF] shrink-0 mt-0.5" strokeWidth={2.2} />
                  <span>
                    Tap <strong>Hold</strong> to park an unfinished bill and serve the next buyer.
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#3546FF] shrink-0 mt-0.5" strokeWidth={2.2} />
                  <span>
                    Select <strong>Cash</strong>, <strong>Card</strong>, or <strong>UPI / QR</strong>{' '}
                    and tap <strong>Charge</strong> to finalize.
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#3546FF] shrink-0 mt-0.5" strokeWidth={2.2} />
                  <span>GST-inclusive prices never double-add tax on top of MRP.</span>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div>
              <div className="w-11 h-11 rounded-[12px] bg-[#ECECFA] text-[#3546FF] flex items-center justify-center mb-3.5">
                <Printer className="w-6 h-6" strokeWidth={1.8} />
              </div>
              <p className="text-[11.5px] font-semibold text-[#3546FF]">Step 3 of 4</p>
              <h2 className="text-[19px] font-semibold text-[#20212B] tracking-[-0.015em] mt-1">
                Print thermal receipts or share
              </h2>
              <p className="text-[13.5px] text-[#5D5E6E] mt-2 leading-[1.5]">
                Every finalized bill is saved persistently on your device and opens an invoice
                page ready for 58mm or 80mm thermal printing and PNG sharing.
              </p>

              <div className="mt-4 space-y-2 bg-[#F7F7FC] rounded-[12px] p-3 text-[12.5px] text-[#20212B]">
                <div className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#3546FF] shrink-0 mt-0.5" strokeWidth={2.2} />
                  <span>
                    Supports System Print, Bluetooth BLE ESC/POS, and Serial ESC/POS adapters.
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#3546FF] shrink-0 mt-0.5" strokeWidth={2.2} />
                  <span>
                    Add your merchant UPI ID in Shop Settings to print real payment QRs.
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#3546FF] shrink-0 mt-0.5" strokeWidth={2.2} />
                  <span>
                    Reprint any bill later from <strong>Invoices</strong> without duplicating sales.
                  </span>
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div>
              <div className="w-11 h-11 rounded-[12px] bg-[#ECECFA] text-[#3546FF] flex items-center justify-center mb-3.5">
                <Store className="w-6 h-6" strokeWidth={1.8} />
              </div>
              <p className="text-[11.5px] font-semibold text-[#3546FF]">Step 4 of 4</p>
              <h2 className="text-[19px] font-semibold text-[#20212B] tracking-[-0.015em] mt-1">
                Set up your counter
              </h2>
              <p className="text-[13px] text-[#5D5E6E] mt-1.5 leading-[1.45]">
                Confirm the shop name printed on receipts. You can update GSTIN, UPI ID, and
                printer settings anytime from Settings.
              </p>

              <div className="mt-4 space-y-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#8C8D9D] mb-1">
                    Shop name
                  </label>
                  <input
                    type="text"
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                    placeholder="Your Shop Name"
                    className="w-full h-10 px-3 rounded-[10px] border border-[#DCE0EC] text-[13.5px] text-[#20212B] focus:outline-none focus:border-[#3546FF]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#8C8D9D] mb-1">
                    Operator name
                  </label>
                  <input
                    type="text"
                    value={operatorName}
                    onChange={(e) => setOperatorName(e.target.value)}
                    placeholder="Cashier name"
                    className="w-full h-10 px-3 rounded-[10px] border border-[#DCE0EC] text-[13.5px] text-[#20212B] focus:outline-none focus:border-[#3546FF]"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Navigation */}
        <div className="px-5 py-3.5 border-t border-[#ECEEF5] bg-[#FAFAFD] flex items-center justify-between gap-2.5">
          {step > 0 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              className="h-10 px-3.5 rounded-full bg-white border border-[#DCE0EC] text-[#20212B] text-[13px] font-medium inline-flex items-center gap-1 hover:bg-[#F3F4FA]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back
            </button>
          ) : (
            <span className="text-[12px] text-[#8C8D9D]">1 / {totalSteps}</span>
          )}

          {step < totalSteps - 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(totalSteps - 1, s + 1))}
              className="h-10 px-5 rounded-full bg-[#3546FF] hover:bg-[#2838EB] text-white text-[13.5px] font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              Next
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleComplete('settings')}
                className="h-10 px-3.5 rounded-full bg-white border border-[#DCE0EC] text-[#20212B] text-[13px] font-medium hover:bg-[#F3F4FA] whitespace-nowrap"
              >
                Printer setup
              </button>
              <button
                type="button"
                onClick={() => handleComplete('scan')}
                className="h-10 px-5 rounded-full bg-[#3546FF] hover:bg-[#2838EB] text-white text-[13.5px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                Start billing
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
