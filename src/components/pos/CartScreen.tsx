import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Banknote,
  Check,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  FileText,
  Minus,
  PauseCircle,
  Plus,
  QrCode,
  ScanBarcode,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { usePos } from '../../store/posStore';
import {
  formatINR,
  formatPaymentMethodLabel,
  parseRupeesToPaise,
} from '../../utils/money';
import { Invoice, PaymentMethod, SavedCustomer } from '../../types/pos';
import { triggerPaymentSuccessFeedback } from '../../services/feedback';
import { ProductBadge } from './ProductBadge';
import { ModalSheet } from './ModalSheet';

interface CartScreenProps {
  onBack: () => void;
  onOpenScanner: () => void;
  onOpenCatalogue: () => void;
  onSaleFinalized: (invoice: Invoice) => void;
  onCartHeld: () => void;
}

export const CartScreen: React.FC<CartScreenProps> = ({
  onBack,
  onOpenScanner,
  onOpenCatalogue,
  onSaleFinalized,
  onCartHeld,
}) => {
  const {
    activeCart,
    cartTotals,
    customers,
    addSavedCustomer,
    updateLineQuantity,
    removeCartLine,
    setBillingMode,
    setCustomer,
    addAdditionalCharge,
    removeAdditionalCharge,
    setDiscountPaise,
    setPaymentMethod,
    holdActiveCart,
    finalizeSale,
    shopProfile,
    scannerSettings,
  } = usePos();

  const [customerOpen, setCustomerOpen] = useState(false);
  const [customerTab, setCustomerTab] = useState<'pick' | 'new'>('pick');
  const [customerQuery, setCustomerQuery] = useState('');
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custGstin, setCustGstin] = useState('');

  const [chargeOpen, setChargeOpen] = useState(false);
  const [chargeLabel, setChargeLabel] = useState('Packing charge');
  const [chargeAmount, setChargeAmount] = useState('');

  const [discountOpen, setDiscountOpen] = useState(false);
  const [discountInput, setDiscountInput] = useState(
    activeCart.discountPaise > 0 ? (activeCart.discountPaise / 100).toFixed(2) : ''
  );

  const [estimateOpen, setEstimateOpen] = useState(false);
  const [holdSheetOpen, setHoldSheetOpen] = useState(false);
  const [holdLabel, setHoldLabel] = useState('');
  const [charging, setCharging] = useState(false);
  const [completedInvoice, setCompletedInvoice] = useState<Invoice | null>(null);
  const transitionTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) {
        window.clearTimeout(transitionTimerRef.current);
      }
    };
  }, []);

  const isEmpty = cartTotals.items.length === 0 && !completedInvoice;

  const openCustomerPicker = () => {
    setCustomerQuery('');
    setCustName(activeCart.customer?.name || '');
    setCustPhone(activeCart.customer?.phone || '');
    setCustGstin(activeCart.customer?.gstin || '');
    setCustomerTab(customers.length > 0 ? 'pick' : 'new');
    setCustomerOpen(true);
  };

  const handleSelectExistingCustomer = (c: SavedCustomer) => {
    setCustomer({
      id: c.id,
      name: c.name,
      phone: c.phone || undefined,
      gstin: c.gstin || undefined,
    });
    setCustomerOpen(false);
  };

  const handleCreateAndAttachCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!custName.trim()) {
      setCustomer(null);
      setCustomerOpen(false);
      return;
    }
    const created = addSavedCustomer({
      name: custName.trim(),
      phone: custPhone.trim(),
      gstin: custGstin.trim() || undefined,
    });
    setCustomer({
      id: created.id,
      name: created.name,
      phone: created.phone || undefined,
      gstin: created.gstin || undefined,
    });
    setCustomerOpen(false);
  };

  const handleAddCharge = (e: React.FormEvent) => {
    e.preventDefault();
    const paise = parseRupeesToPaise(chargeAmount);
    if (paise <= 0) return;
    addAdditionalCharge(chargeLabel.trim() || 'Additional charge', paise);
    setChargeLabel('Packing charge');
    setChargeAmount('');
    setChargeOpen(false);
  };

  const handleSaveDiscount = (e: React.FormEvent) => {
    e.preventDefault();
    const paise = parseRupeesToPaise(discountInput);
    setDiscountPaise(paise);
    setDiscountOpen(false);
  };

  const handleConfirmHold = (e: React.FormEvent) => {
    e.preventDefault();
    const held = holdActiveCart(holdLabel);
    setHoldSheetOpen(false);
    setHoldLabel('');
    if (held) {
      onCartHeld();
    }
  };

  const handleCharge = () => {
    if (isEmpty || charging || completedInvoice) return;
    setCharging(true);
    const created = finalizeSale();
    if (created) {
      setCompletedInvoice(created);
      triggerPaymentSuccessFeedback(scannerSettings);
      transitionTimerRef.current = window.setTimeout(() => {
        setCharging(false);
        setCompletedInvoice(null);
        onSaleFinalized(created);
      }, 1050);
    } else {
      setCharging(false);
    }
  };

  const paymentOptions: Array<{ id: PaymentMethod; label: string; icon: React.ReactNode }> = [
    { id: 'cash', label: 'Cash', icon: <Banknote className="w-[15px] h-[15px]" strokeWidth={1.8} /> },
    { id: 'card', label: 'Card', icon: <CreditCard className="w-[15px] h-[15px]" strokeWidth={1.8} /> },
    { id: 'upi_qr', label: 'UPI / QR', icon: <QrCode className="w-[15px] h-[15px]" strokeWidth={1.8} /> },
  ];

  const filteredCustomers = customers.filter((c) => {
    const q = customerQuery.trim().toLowerCase();
    if (!q) return true;
    return c.name.toLowerCase().includes(q) || (c.phone || '').toLowerCase().includes(q);
  });

  const displayItems = completedInvoice ? completedInvoice.items : cartTotals.items;
  const displaySubtotalPaise = completedInvoice
    ? completedInvoice.itemsSubtotalPaise
    : cartTotals.itemsSubtotalPaise;
  const displayTotalPaise = completedInvoice
    ? completedInvoice.totalPaise
    : cartTotals.totalPaise;
  const displayUnitsCount = completedInvoice
    ? completedInvoice.totalUnitsCount
    : cartTotals.totalUnitsCount;

  return (
    <div className="relative flex flex-col h-full w-full bg-white overflow-hidden">
      {/* Safe-area Top Bar — cleanly below Android status bar with zero line overlap */}
      <header className="shrink-0 bg-white border-b border-[#ECEEF5] pt-[env(safe-area-inset-top,0px)]">
        <div className="px-3 h-[54px] flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="min-h-[40px] min-w-[36px] -ml-1 flex items-center justify-center text-[#20212B] active:opacity-70"
              aria-label="Back to scanner"
            >
              <ChevronLeft className="w-[22px] h-[22px]" strokeWidth={2} />
            </button>
            <h1 className="text-[17px] font-semibold text-[#20212B] tracking-[-0.01em]">Cart</h1>
            <span className="text-[12.5px] text-[#6B6D7E] tabular-nums ml-1.5 whitespace-nowrap">
              · {displayUnitsCount} {displayUnitsCount === 1 ? 'item' : 'items'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setEstimateOpen(true)}
            disabled={isEmpty}
            className="px-2.5 py-1.5 rounded-lg text-[13px] font-medium text-[#3546FF] hover:bg-[#F7F7FC] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
          >
            Estimate
          </button>
        </div>
      </header>

      {/* Compact Retail / Invoice Mode Selector directly below header */}
      <div className="shrink-0 px-4 py-2.5 bg-white border-b border-[#ECEEF5]/80 flex items-center justify-between gap-3">
        <div
          className="inline-flex items-center p-[3px] rounded-[10px] bg-[#F3F4FA] flex-1 max-w-[230px]"
          role="tablist"
          aria-label="Bill type"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeCart.billingMode === 'retail'}
            onClick={() => setBillingMode('retail')}
            className={`flex-1 h-[30px] rounded-[8px] text-[12.5px] font-medium transition-all whitespace-nowrap ${
              activeCart.billingMode === 'retail'
                ? 'bg-white text-[#20212B] shadow-[0_1px_2px_rgba(16,18,35,0.08)]'
                : 'text-[#6B6D7E] hover:text-[#20212B]'
            }`}
          >
            Retail
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeCart.billingMode === 'invoice'}
            onClick={() => setBillingMode('invoice')}
            className={`flex-1 h-[30px] rounded-[8px] text-[12.5px] font-medium transition-all whitespace-nowrap ${
              activeCart.billingMode === 'invoice'
                ? 'bg-white text-[#20212B] shadow-[0_1px_2px_rgba(16,18,35,0.08)]'
                : 'text-[#6B6D7E] hover:text-[#20212B]'
            }`}
          >
            Invoice
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenScanner}
          className="text-[12.5px] font-medium text-[#3546FF] flex items-center gap-1 py-1 px-2 rounded-lg hover:bg-[#F7F7FC] shrink-0 whitespace-nowrap"
        >
          <ScanBarcode className="w-[15px] h-[15px]" strokeWidth={1.8} />
          Scan more
        </button>
      </div>

      {/* Scrollable Cart Items + Customer + Breakdown */}
      <div className="flex-1 overflow-y-auto px-4 pb-6">
        {isEmpty ? (
          <div className="py-14 flex flex-col items-center text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#ECECFA] text-[#3546FF] flex items-center justify-center mb-3">
              <ScanBarcode className="w-6 h-6" strokeWidth={1.7} />
            </div>
            <p className="text-[15px] font-semibold text-[#20212B]">Your cart is empty</p>
            <p className="text-[13px] text-[#6B6D7E] mt-1 max-w-[240px]">
              Scan packaged barcodes or pick products from your catalogue to start billing.
            </p>
            <div className="mt-5 flex items-center gap-2.5">
              <button
                type="button"
                onClick={onOpenScanner}
                className="h-10 px-5 rounded-full bg-[#3546FF] text-white text-[13.5px] font-semibold hover:bg-[#2838EB] transition-colors"
              >
                Open scanner
              </button>
              <button
                type="button"
                onClick={onOpenCatalogue}
                className="h-10 px-4 rounded-full bg-[#F7F7FC] text-[#20212B] text-[13.5px] font-medium hover:bg-[#ECECFA] transition-colors"
              >
                Catalogue
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Product Line Items */}
            <div className="divide-y divide-[#ECEEF5]">
              {displayItems.map((item) => (
                <div key={item.productId} className="py-3 flex items-center gap-2.5">
                  <ProductBadge name={item.name} size="md" variant="icon" />

                  <div className="min-w-0 flex-1 pr-1">
                    <p className="text-[14px] font-medium text-[#20212B] leading-[1.3] line-clamp-2 break-words">
                      {item.name}
                    </p>
                    <div className="flex items-center gap-1.5 mt-0.5 text-[12px] text-[#6B6D7E] tabular-nums">
                      <span className="font-semibold text-[#20212B]">
                        {formatINR(item.lineTotalPaise)}
                      </span>
                      {item.quantity > 1 && (
                        <span>· {formatINR(item.unitPricePaise)} each</span>
                      )}
                      {item.taxRateBps > 0 && (
                        <span className="truncate">
                          · GST {item.taxRateBps / 100}%{' '}
                          {item.taxMode === 'inclusive' ? 'incl.' : 'excl.'}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Compact Minus / Qty / Plus + Delete Controls */}
                  <div className="flex items-center gap-1 shrink-0">
                    <div className="flex items-center rounded-[9px] bg-[#F7F7FC] border border-[#ECEEF5]">
                      <button
                        type="button"
                        onClick={() => updateLineQuantity(item.productId, -1, 'delta')}
                        className="w-8 h-8 flex items-center justify-center text-[#20212B] hover:text-[#3546FF] active:bg-[#ECECFA] rounded-l-[8px] transition-colors"
                        aria-label={`Decrease ${item.name} quantity`}
                      >
                        <Minus className="w-3.5 h-3.5" strokeWidth={2} />
                      </button>
                      <span className="min-w-[24px] text-center text-[13.5px] font-semibold text-[#20212B] tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateLineQuantity(item.productId, 1, 'delta')}
                        className="w-8 h-8 flex items-center justify-center text-[#20212B] hover:text-[#3546FF] active:bg-[#ECECFA] rounded-r-[8px] transition-colors"
                        aria-label={`Increase ${item.name} quantity`}
                      >
                        <Plus className="w-3.5 h-3.5" strokeWidth={2} />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => removeCartLine(item.productId)}
                      className="w-8 h-8 flex items-center justify-center rounded-lg text-[#6B6D7E] hover:text-[#E11D48] hover:bg-[#FFF1F2] transition-colors"
                      aria-label={`Remove ${item.name}`}
                    >
                      <Trash2 className="w-[15px] h-[15px]" strokeWidth={1.75} />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Add / Pick Saved Customer Row */}
            <div className="mt-2 pt-2 border-t border-[#ECEEF5]">
              <button
                type="button"
                onClick={openCustomerPicker}
                className="w-full py-2.5 px-3 rounded-[11px] bg-[#F7F7FC] hover:bg-[#F0F1FA] flex items-center justify-between gap-2 transition-colors"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-[#ECECFA] text-[#4854E8] flex items-center justify-center shrink-0">
                    <UserPlus className="w-[14px] h-[14px]" strokeWidth={1.85} />
                  </span>
                  <span className="text-[13.5px] font-medium text-[#20212B] truncate">
                    {activeCart.customer?.name ? activeCart.customer.name : 'Add customer'}
                  </span>
                </span>
                <span className="flex items-center gap-1 text-[12px] text-[#6B6D7E] shrink-0">
                  {activeCart.customer?.phone
                    ? activeCart.customer.phone
                    : customers.length > 0
                    ? `${customers.length} saved`
                    : 'Optional'}
                  <ChevronRight className="w-4 h-4" />
                </span>
              </button>
            </div>

            {/* Pricing Summary, Tax Breakdown & Add Charge / Discount Controls */}
            <div className="mt-3 pt-3 border-t border-[#ECEEF5] space-y-2 text-[13.5px]">
              <div className="flex items-center justify-between text-[#5D5E6E]">
                <span>Subtotal</span>
                <span className="tabular-nums font-medium text-[#20212B]">
                  {formatINR(displaySubtotalPaise)}
                </span>
              </div>

              {cartTotals.taxBreakdown.length > 0 && (
                <div className="space-y-1">
                  {cartTotals.taxBreakdown.map((grp) => (
                    <div
                      key={grp.taxRateBps}
                      className="flex items-center justify-between text-[12.5px] text-[#6B6D7E]"
                    >
                      <span>
                        GST {grp.taxRatePercentLabel}{' '}
                        {cartTotals.allTaxInclusive ? '(included)' : '(added)'}
                      </span>
                      <span className="tabular-nums">{formatINR(grp.totalTaxPaise)}</span>
                    </div>
                  ))}
                </div>
              )}

              {activeCart.additionalCharges.map((chg) => (
                <div
                  key={chg.id}
                  className="flex items-center justify-between text-[13px] text-[#5D5E6E]"
                >
                  <span className="flex items-center gap-1.5 min-w-0 truncate">
                    <span className="truncate">{chg.label}</span>
                    <button
                      type="button"
                      onClick={() => removeAdditionalCharge(chg.id)}
                      className="text-[#6B6D7E] hover:text-[#E11D48]"
                      aria-label={`Remove ${chg.label}`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                  <span className="tabular-nums text-[#20212B]">
                    +{formatINR(chg.amountPaise)}
                  </span>
                </div>
              ))}

              {cartTotals.discountPaise > 0 && (
                <div className="flex items-center justify-between text-[13px] text-[#15803D]">
                  <span className="flex items-center gap-1.5">
                    <span>Discount</span>
                    <button
                      type="button"
                      onClick={() => setDiscountPaise(0)}
                      className="text-[#6B6D7E] hover:text-[#E11D48]"
                      aria-label="Remove discount"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                  <span className="tabular-nums">-{formatINR(cartTotals.discountPaise)}</span>
                </div>
              )}

              <div className="flex items-center gap-3 pt-0.5">
                <button
                  type="button"
                  onClick={() => setChargeOpen(true)}
                  className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#3546FF] hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={2.2} />
                  Add charge
                </button>
                <span className="text-[#DCE0EC]" aria-hidden="true">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setDiscountInput(
                      cartTotals.discountPaise > 0
                        ? (cartTotals.discountPaise / 100).toFixed(2)
                        : ''
                    );
                    setDiscountOpen(true);
                  }}
                  className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#5D5E6E] hover:text-[#20212B]"
                >
                  {cartTotals.discountPaise > 0 ? 'Edit discount' : 'Discount'}
                </button>
              </div>

              <div className="pt-2.5 mt-1 border-t border-[#ECEEF5] flex items-baseline justify-between">
                <div>
                  <span className="text-[15px] font-semibold text-[#20212B]">Total</span>
                  {cartTotals.totalTaxPaise > 0 && cartTotals.allTaxInclusive && (
                    <span className="block text-[11px] text-[#6B6D7E]">
                      Incl. {formatINR(cartTotals.totalTaxPaise)} GST
                    </span>
                  )}
                </div>
                <span className="text-[20px] font-bold text-[#20212B] tabular-nums tracking-[-0.02em]">
                  {formatINR(displayTotalPaise)}
                </span>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Fixed Bottom Payment Method Chips + Hold / Charge Actions */}
      <div className="shrink-0 bg-white border-t border-[#ECEEF5] px-4 pt-3 pb-safe space-y-3">
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11.5px] font-medium text-[#6B6D7E]">Payment method</span>
            <span className="text-[11px] text-[#6B6D7E]">Recorded on bill</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {paymentOptions.map((opt) => {
              const selected = activeCart.paymentMethod === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPaymentMethod(opt.id)}
                  className={`h-[38px] px-2.5 rounded-[10px] text-[13px] font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                    selected
                      ? 'bg-[#3546FF] text-white shadow-[0_2px_8px_-2px_rgba(53,70,255,0.45)]'
                      : 'bg-[#F7F7FC] text-[#20212B] hover:bg-[#ECECFA]'
                  }`}
                >
                  {opt.icon}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={isEmpty || Boolean(completedInvoice)}
            onClick={() => {
              setHoldLabel(activeCart.customer?.name || '');
              setHoldSheetOpen(true);
            }}
            className="h-[48px] px-4 rounded-full bg-[#F3F4FA] hover:bg-[#ECECFA] disabled:opacity-40 text-[#20212B] text-[14px] font-medium flex items-center justify-center gap-1.5 transition-colors shrink-0"
          >
            <PauseCircle className="w-[16px] h-[16px] text-[#5D5E6E]" strokeWidth={1.85} />
            Hold
          </button>

          <motion.button
            type="button"
            disabled={isEmpty || charging}
            onClick={handleCharge}
            animate={
              completedInvoice
                ? { scale: [1, 1.035, 1] }
                : { scale: 1 }
            }
            transition={{ duration: 0.32, ease: 'easeOut' }}
            className={`flex-1 h-[48px] px-5 rounded-full text-white text-[15px] font-semibold flex items-center justify-center gap-2 transition-colors duration-300 ${
              completedInvoice
                ? 'bg-[#16A34A] shadow-[0_8px_22px_-6px_rgba(22,163,74,0.6)]'
                : 'bg-[#3546FF] hover:bg-[#2838EB] active:bg-[#1F2ED6] disabled:opacity-45 shadow-[0_6px_18px_-6px_rgba(53,70,255,0.45)]'
            }`}
          >
            {completedInvoice ? (
              <motion.span
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex items-center gap-2"
              >
                <span className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center">
                  <Check className="w-3.5 h-3.5 text-white" strokeWidth={3} />
                </span>
                <span>Payment Complete</span>
              </motion.span>
            ) : (
              <>
                <span>Charge</span>
                {!isEmpty && (
                  <span className="tabular-nums">{formatINR(displayTotalPaise)}</span>
                )}
              </>
            )}
          </motion.button>
        </div>
      </div>

      {/* Purchase Complete Confirmation Overlay — gives customer & cashier clear psychological closure */}
      <AnimatePresence>
        {completedInvoice && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="absolute inset-0 z-40 bg-white/88 backdrop-blur-[3px] flex items-center justify-center px-6"
            aria-live="polite"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.88, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 360, damping: 24 }}
              className="w-full max-w-[300px] bg-white rounded-[24px] border border-[#DCFCE7] shadow-[0_22px_54px_-16px_rgba(22,163,74,0.28)] px-6 pt-7 pb-6 text-center overflow-hidden relative"
            >
              {/* Animated Emerald Ripple + Checkmark Circle */}
              <div className="relative mx-auto w-[76px] h-[76px] flex items-center justify-center">
                <motion.span
                  initial={{ scale: 0.7, opacity: 0.7 }}
                  animate={{ scale: 1.55, opacity: 0 }}
                  transition={{ duration: 0.85, ease: 'easeOut' }}
                  className="absolute inset-0 rounded-full bg-[#22C55E]/30"
                />
                <motion.div
                  initial={{ scale: 0.4, rotate: -10 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 20 }}
                  className="relative w-[68px] h-[68px] rounded-full bg-[#16A34A] flex items-center justify-center shadow-[0_10px_24px_-6px_rgba(22,163,74,0.55)]"
                >
                  <svg
                    width="34"
                    height="34"
                    viewBox="0 0 36 36"
                    fill="none"
                    aria-hidden="true"
                  >
                    <motion.path
                      d="M8.5 18.5L15 25L27.5 11.5"
                      stroke="#FFFFFF"
                      strokeWidth="3.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      initial={{ pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ duration: 0.34, delay: 0.12, ease: 'easeOut' }}
                    />
                  </svg>
                </motion.div>
              </div>

              <motion.p
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.16, duration: 0.22 }}
                className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#15803D] mt-4"
              >
                Payment Received
              </motion.p>

              <motion.p
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.22, duration: 0.24 }}
                className="text-[28px] font-bold text-[#20212B] tabular-nums tracking-[-0.025em] mt-0.5 leading-tight"
              >
                {formatINR(completedInvoice.totalPaise)}
              </motion.p>

              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.28, duration: 0.22 }}
                className="text-[12.5px] text-[#5D5E6E] mt-1.5"
              >
                Paid via {formatPaymentMethodLabel(completedInvoice.paymentMethod)} ·{' '}
                <span className="font-medium text-[#20212B] tabular-nums">
                  {completedInvoice.invoiceNumber}
                </span>
              </motion.p>

              {/* Subtle auto-advancing green confirmation bar */}
              <div className="absolute inset-x-0 bottom-0 h-[3.5px] bg-[#DCFCE7]">
                <motion.div
                  initial={{ width: '0%' }}
                  animate={{ width: '100%' }}
                  transition={{ duration: 1.0, ease: 'linear' }}
                  className="h-full bg-[#16A34A]"
                />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Customer Picker & Quick-Create Sheet (select existing or save new once!) */}
      <ModalSheet
        open={customerOpen}
        title="Select or add customer"
        subtitle="Pick a saved customer with one tap, or add a new one for future bills."
        onClose={() => setCustomerOpen(false)}
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 p-[3px] rounded-[10px] bg-[#F3F4FA]">
            <button
              type="button"
              onClick={() => setCustomerTab('pick')}
              className={`h-8 rounded-[8px] text-[12.5px] font-medium transition-all ${
                customerTab === 'pick'
                  ? 'bg-white text-[#20212B] shadow-xs'
                  : 'text-[#6B6D7E]'
              }`}
            >
              Saved ({customers.length})
            </button>
            <button
              type="button"
              onClick={() => setCustomerTab('new')}
              className={`h-8 rounded-[8px] text-[12.5px] font-medium transition-all ${
                customerTab === 'new'
                  ? 'bg-white text-[#20212B] shadow-xs'
                  : 'text-[#6B6D7E]'
              }`}
            >
              + New customer
            </button>
          </div>

          {customerTab === 'pick' ? (
            <div className="space-y-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-[#6B6D7E] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={customerQuery}
                  onChange={(e) => setCustomerQuery(e.target.value)}
                  placeholder="Search saved name or phone…"
                  className="w-full h-10 pl-9 pr-3 rounded-[10px] border border-[#DCE0EC] text-[13.5px] focus:outline-none focus:border-[#3546FF]"
                />
              </div>

              <div className="divide-y divide-[#ECEEF5] max-h-[240px] overflow-y-auto">
                {filteredCustomers.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleSelectExistingCustomer(c)}
                    className="w-full py-2.5 px-1.5 flex items-center justify-between gap-2 text-left hover:bg-[#F7F7FC] rounded-lg"
                  >
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-semibold text-[#20212B] truncate">
                        {c.name}
                      </p>
                      <p className="text-[11.5px] text-[#6B6D7E] tabular-nums">
                        {c.phone || 'No phone'}
                        {c.totalBillsCount > 0 ? ` · ${c.totalBillsCount} bills` : ''}
                      </p>
                    </div>
                    <span className="text-[12px] font-semibold text-[#3546FF] shrink-0">
                      Select
                    </span>
                  </button>
                ))}
                {filteredCustomers.length === 0 && (
                  <div className="py-6 text-center space-y-2">
                    <p className="text-[13px] text-[#6B6D7E]">No saved customer found.</p>
                    <button
                      type="button"
                      onClick={() => {
                        setCustName(customerQuery.trim());
                        setCustomerTab('new');
                      }}
                      className="text-[13px] font-semibold text-[#3546FF]"
                    >
                      + Create new customer
                    </button>
                  </div>
                )}
              </div>

              {activeCart.customer && (
                <button
                  type="button"
                  onClick={() => {
                    setCustomer(null);
                    setCustomerOpen(false);
                  }}
                  className="w-full h-9 rounded-full border border-[#FECDD3] text-[#E11D48] text-[12.5px] font-medium"
                >
                  Remove selected customer
                </button>
              )}
            </div>
          ) : (
            <form onSubmit={handleCreateAndAttachCustomer} className="space-y-3">
              <div>
                <label className="block text-[12px] font-medium text-[#6B6D7E] mb-1">
                  Customer name
                </label>
                <input
                  type="text"
                  required
                  value={custName}
                  onChange={(e) => setCustName(e.target.value)}
                  placeholder="Customer full name"
                  className="w-full h-10 px-3 rounded-[10px] border border-[#DCE0EC] text-[14px] focus:outline-none focus:border-[#3546FF]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#6B6D7E] mb-1">
                  Phone / WhatsApp (optional)
                </label>
                <input
                  type="tel"
                  value={custPhone}
                  onChange={(e) => setCustPhone(e.target.value)}
                  placeholder="9876543210"
                  className="w-full h-10 px-3 rounded-[10px] border border-[#DCE0EC] text-[14px] focus:outline-none focus:border-[#3546FF]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#6B6D7E] mb-1">
                  Customer GSTIN (optional)
                </label>
                <input
                  type="text"
                  value={custGstin}
                  onChange={(e) => setCustGstin(e.target.value.toUpperCase())}
                  placeholder="29XXXXX1234X1Z5"
                  className="w-full h-10 px-3 rounded-[10px] border border-[#DCE0EC] text-[14px] font-mono uppercase focus:outline-none focus:border-[#3546FF]"
                />
              </div>
              <button
                type="submit"
                className="w-full h-10 rounded-full bg-[#3546FF] text-white text-[13.5px] font-semibold hover:bg-[#2838EB]"
              >
                Save &amp; attach to bill
              </button>
            </form>
          )}
        </div>
      </ModalSheet>

      {/* Add Charge Sheet */}
      <ModalSheet
        open={chargeOpen}
        title="Add charge"
        subtitle="Adds a flat charge (e.g. carry bag, packing, delivery) to this bill."
        onClose={() => setChargeOpen(false)}
      >
        <form onSubmit={handleAddCharge} className="space-y-3">
          <div>
            <label className="block text-[12px] font-medium text-[#6B6D7E] mb-1">Label</label>
            <input
              type="text"
              value={chargeLabel}
              onChange={(e) => setChargeLabel(e.target.value)}
              placeholder="Carry bag / Delivery"
              className="w-full h-10 px-3 rounded-[10px] border border-[#DCE0EC] text-[14px] focus:outline-none focus:border-[#3546FF]"
            />
          </div>
          <div>
            <label className="block text-[12px] font-medium text-[#6B6D7E] mb-1">
              Amount (₹)
            </label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={chargeAmount}
              onChange={(e) => setChargeAmount(e.target.value)}
              placeholder="10.00"
              className="w-full h-10 px-3 rounded-[10px] border border-[#DCE0EC] text-[14px] tabular-nums focus:outline-none focus:border-[#3546FF]"
            />
          </div>
          <button
            type="submit"
            className="w-full h-10 rounded-full bg-[#3546FF] text-white text-[13.5px] font-semibold hover:bg-[#2838EB]"
          >
            Add to cart
          </button>
        </form>
      </ModalSheet>

      {/* Discount Sheet */}
      <ModalSheet
        open={discountOpen}
        title="Bill discount"
        subtitle="Optional flat Rupee deduction applied to the cart total."
        onClose={() => setDiscountOpen(false)}
      >
        <form onSubmit={handleSaveDiscount} className="space-y-3">
          <div>
            <label className="block text-[12px] font-medium text-[#6B6D7E] mb-1">
              Discount amount (₹)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={discountInput}
              onChange={(e) => setDiscountInput(e.target.value)}
              placeholder="0.00"
              className="w-full h-10 px-3 rounded-[10px] border border-[#DCE0EC] text-[14px] tabular-nums focus:outline-none focus:border-[#3546FF]"
            />
          </div>
          <button
            type="submit"
            className="w-full h-10 rounded-full bg-[#3546FF] text-white text-[13.5px] font-semibold hover:bg-[#2838EB]"
          >
            Apply discount
          </button>
        </form>
      </ModalSheet>

      {/* Hold Cart Sheet */}
      <ModalSheet
        open={holdSheetOpen}
        title="Hold this bill"
        subtitle="Saves the active cart on this device so you can serve the next customer."
        onClose={() => setHoldSheetOpen(false)}
      >
        <form onSubmit={handleConfirmHold} className="space-y-3">
          <div>
            <label className="block text-[12px] font-medium text-[#6B6D7E] mb-1">
              Reference note (optional)
            </label>
            <input
              type="text"
              value={holdLabel}
              onChange={(e) => setHoldLabel(e.target.value)}
              placeholder="e.g. Counter 2 / Blue bag"
              className="w-full h-10 px-3 rounded-[10px] border border-[#DCE0EC] text-[14px] focus:outline-none focus:border-[#3546FF]"
            />
          </div>
          <div className="p-3 rounded-[10px] bg-[#F7F7FC] flex items-center justify-between text-[13px]">
            <span className="text-[#5D5E6E]">{cartTotals.totalUnitsCount} units in cart</span>
            <span className="font-semibold text-[#20212B] tabular-nums">
              {formatINR(cartTotals.totalPaise)}
            </span>
          </div>
          <button
            type="submit"
            className="w-full h-10 rounded-full bg-[#3546FF] text-white text-[13.5px] font-semibold hover:bg-[#2838EB]"
          >
            Save to held bills
          </button>
        </form>
      </ModalSheet>

      {/* Estimate Sheet */}
      <ModalSheet
        open={estimateOpen}
        title="Bill estimate"
        subtitle="Preview quotation only — does not record a sale or increment invoice number."
        onClose={() => setEstimateOpen(false)}
      >
        <div className="space-y-3">
          <div className="p-3 rounded-[12px] bg-[#F7F7FC] space-y-2">
            <div className="flex items-center justify-between text-[12px] text-[#6B6D7E]">
              <span className="font-medium text-[#20212B]">{shopProfile.shopName}</span>
              <span className="inline-flex items-center gap-1">
                <FileText className="w-3.5 h-3.5" />
                Estimate
              </span>
            </div>
            <div className="divide-y divide-[#ECEEF5]">
              {cartTotals.items.map((item) => (
                <div
                  key={item.productId}
                  className="py-1.5 flex items-center justify-between gap-2 text-[13px]"
                >
                  <span className="text-[#20212B] truncate">
                    {item.name} × {item.quantity}
                  </span>
                  <span className="font-medium tabular-nums shrink-0">
                    {formatINR(item.lineTotalPaise)}
                  </span>
                </div>
              ))}
            </div>
            <div className="pt-2 border-t border-[#DCE0EC] flex items-center justify-between text-[14.5px] font-semibold text-[#20212B]">
              <span>Estimated Total</span>
              <span className="tabular-nums">{formatINR(cartTotals.totalPaise)}</span>
            </div>
            <p className="text-[11.5px] text-[#6B6D7E]">
              Selected method: {formatPaymentMethodLabel(activeCart.paymentMethod)}
              {cartTotals.totalTaxPaise > 0 && cartTotals.allTaxInclusive
                ? ` · Includes ${formatINR(cartTotals.totalTaxPaise)} GST`
                : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setEstimateOpen(false)}
            className="w-full h-10 rounded-full bg-[#20212B] text-white text-[13.5px] font-medium"
          >
            Done
          </button>
        </div>
      </ModalSheet>
    </div>
  );
};
