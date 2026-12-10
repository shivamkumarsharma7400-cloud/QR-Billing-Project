import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, PauseCircle, RotateCcw, Search, Trash2 } from 'lucide-react';
import { usePos } from '../../store/posStore';
import { Invoice } from '../../types/pos';
import {
  formatINR,
  formatInvoiceTimestamp,
  formatPaymentMethodLabel,
} from '../../utils/money';
import { ProductBadge } from './ProductBadge';

interface HistoryAndHeldScreenProps {
  initialTab: 'history' | 'held';
  onBack: () => void;
  onOpenInvoice: (invoice: Invoice) => void;
  onResumedCart: () => void;
}

export const HistoryAndHeldScreen: React.FC<HistoryAndHeldScreenProps> = ({
  initialTab,
  onBack,
  onOpenInvoice,
  onResumedCart,
}) => {
  const { invoices, heldCarts, resumeHeldCart, deleteHeldCart } = usePos();
  const [tab, setTab] = useState<'history' | 'held'>(initialTab);
  const [query, setQuery] = useState('');

  const filteredInvoices = invoices.filter((inv) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      inv.invoiceNumber.toLowerCase().includes(q) ||
      (inv.customer?.name || '').toLowerCase().includes(q) ||
      inv.items.some((i) => i.name.toLowerCase().includes(q))
    );
  });

  const handleResume = (holdId: string) => {
    if (resumeHeldCart(holdId)) {
      onResumedCart();
    }
  };

  return (
    <div className="flex flex-col h-full w-full bg-white overflow-hidden">
      <header className="shrink-0 bg-white border-b border-[#ECEEF5] pt-[env(safe-area-inset-top,0px)]">
        <div className="px-3 h-[54px] flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="min-h-[40px] min-w-[36px] -ml-1 flex items-center justify-center text-[#20212B]"
              aria-label="Back"
            >
              <ChevronLeft className="w-[22px] h-[22px]" strokeWidth={2} />
            </button>
            <h1 className="text-[17px] font-semibold text-[#20212B] truncate">
              {tab === 'history' ? 'Sales history' : 'Held bills'}
            </h1>
          </div>
        </div>
      </header>

      {/* Segmented Tabs */}
      <div className="px-4 py-2.5 border-b border-[#ECEEF5] space-y-2.5 shrink-0">
        <div className="grid grid-cols-2 p-[3px] rounded-[10px] bg-[#F3F4FA]">
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`h-[32px] rounded-[8px] text-[13px] font-medium transition-all ${
              tab === 'history'
                ? 'bg-white text-[#20212B] shadow-[0_1px_2px_rgba(16,18,35,0.08)]'
                : 'text-[#6B6D7E]'
            }`}
          >
            Invoices ({invoices.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('held')}
            className={`h-[32px] rounded-[8px] text-[13px] font-medium transition-all ${
              tab === 'held'
                ? 'bg-white text-[#20212B] shadow-[0_1px_2px_rgba(16,18,35,0.08)]'
                : 'text-[#6B6D7E]'
            }`}
          >
            Held ({heldCarts.length})
          </button>
        </div>

        {tab === 'history' && (
          <div className="relative">
            <Search className="w-4 h-4 text-[#6B6D7E] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search invoice #, item, or customer…"
              className="w-full h-9 pl-9 pr-3 rounded-[10px] bg-[#F7F7FC] text-[13.5px] text-[#20212B] placeholder:text-[#8C8D9D] focus:outline-none focus:ring-1 focus:ring-[#3546FF]"
            />
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-4 pb-8">
        {tab === 'history' ? (
          <div className="divide-y divide-[#ECEEF5]">
            {filteredInvoices.map((inv) => (
              <button
                key={inv.id}
                type="button"
                onClick={() => onOpenInvoice(inv)}
                className="w-full py-3 flex items-center gap-3 text-left hover:bg-[#F7F7FC] -mx-1 px-1 rounded-lg transition-colors"
              >
                <ProductBadge name={inv.invoiceNumber} size="md" variant="initial" />
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-semibold text-[#20212B] tabular-nums truncate">
                    {inv.invoiceNumber}
                    {inv.customer?.name ? ` · ${inv.customer.name}` : ''}
                  </p>
                  <p className="text-[12px] text-[#6B6D7E] truncate mt-0.5">
                    {formatPaymentMethodLabel(inv.paymentMethod)} · {inv.totalUnitsCount}{' '}
                    {inv.totalUnitsCount === 1 ? 'unit' : 'units'} ·{' '}
                    {formatInvoiceTimestamp(inv.createdAt)}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <span className="text-[14px] font-semibold text-[#20212B] tabular-nums">
                    {formatINR(inv.totalPaise)}
                  </span>
                  <ChevronRight className="w-4 h-4 text-[#6B6D7E]" />
                </div>
              </button>
            ))}
            {filteredInvoices.length === 0 && (
              <p className="py-12 text-center text-[13px] text-[#6B6D7E]">
                No invoices recorded yet.
              </p>
            )}
          </div>
        ) : (
          <div className="py-3 space-y-2.5">
            {heldCarts.map((h) => (
              <div
                key={h.id}
                className="p-3.5 rounded-[14px] bg-[#F7F7FC] border border-[#ECEEF5] space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold text-[#20212B] truncate">{h.label}</p>
                    <p className="text-[12px] text-[#6B6D7E] mt-0.5">
                      {h.itemCount} {h.itemCount === 1 ? 'unit' : 'units'} · Held{' '}
                      {formatInvoiceTimestamp(h.heldAt)}
                    </p>
                  </div>
                  <span className="text-[15px] font-bold text-[#20212B] tabular-nums shrink-0">
                    {formatINR(h.totalPaise)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleResume(h.id)}
                    className="flex-1 h-9 rounded-full bg-[#3546FF] hover:bg-[#2838EB] text-white text-[13px] font-semibold flex items-center justify-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Resume in cart
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteHeldCart(h.id)}
                    className="w-9 h-9 rounded-full bg-white border border-[#ECEEF5] text-[#6B6D7E] hover:text-[#E11D48] flex items-center justify-center"
                    aria-label={`Delete held bill ${h.label}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
            {heldCarts.length === 0 && (
              <div className="py-12 text-center flex flex-col items-center">
                <div className="w-11 h-11 rounded-2xl bg-[#ECECFA] text-[#4854E8] flex items-center justify-center mb-2.5">
                  <PauseCircle className="w-5 h-5" />
                </div>
                <p className="text-[14px] font-medium text-[#20212B]">No held bills</p>
                <p className="text-[12.5px] text-[#6B6D7E] mt-1 max-w-[230px]">
                  Tap Hold on the Cart screen to park a draft bill and serve the next customer.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
