import React, { useMemo } from 'react';
import {
  ChevronRight,
  Clock,
  Cloud,
  HelpCircle,
  Package,
  PauseCircle,
  Printer,
  ScanBarcode,
  Settings,
  ShoppingCart,
  Users,
} from 'lucide-react';
import { usePos } from '../../store/posStore';
import {
  formatINR,
  formatInvoiceTimestamp,
  formatPaymentMethodLabel,
} from '../../utils/money';
import { AppScreen, Invoice } from '../../types/pos';
import { ProductBadge } from './ProductBadge';
import { AppLogo } from './AppLogo';

interface HomeScreenProps {
  onNavigate: (screen: AppScreen) => void;
  onOpenInvoice: (invoice: Invoice) => void;
  onOpenGuide: () => void;
  onOpenCloudSync: () => void;
}

/**
 * Compact POS entry hub featuring the custom KoshPOS logo, royal-blue "Today" summary card,
 * direct entry into barcode scanning, products & stock, saved customers, held bills, invoices,
 * printer setup, and Google Sheets cloud backup.
 */
export const HomeScreen: React.FC<HomeScreenProps> = ({
  onNavigate,
  onOpenInvoice,
  onOpenGuide,
  onOpenCloudSync,
}) => {
  const {
    invoices,
    heldCarts,
    cartTotals,
    shopProfile,
    products,
    customers,
    printerConfig,
    googleSheets,
  } = usePos();

  const todayStats = useMemo(() => {
    const todayStr = new Date().toDateString();
    let totalPaise = 0;
    let count = 0;
    let cashPaise = 0;
    let digitalPaise = 0;
    for (const inv of invoices) {
      if (new Date(inv.createdAt).toDateString() === todayStr) {
        totalPaise += inv.totalPaise;
        count += 1;
        if (inv.paymentMethod === 'cash') cashPaise += inv.totalPaise;
        else digitalPaise += inv.totalPaise;
      }
    }
    return { totalPaise, count, cashPaise, digitalPaise };
  }, [invoices]);

  const lowStockCount = useMemo(
    () => products.filter((p) => p.stockQty <= (p.lowStockThreshold ?? 5)).length,
    [products]
  );

  return (
    <div className="flex flex-col h-full w-full bg-white overflow-hidden">
      {/* Safe-area aware compact Header */}
      <header className="shrink-0 bg-white border-b border-[#ECEEF5] pt-[env(safe-area-inset-top,0px)]">
        <div className="px-4 h-[56px] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <AppLogo size={34} />
            <div className="min-w-0">
              <h1 className="text-[15.5px] font-semibold text-[#20212B] leading-tight truncate">
                {shopProfile.appName}
              </h1>
              <p className="text-[11.5px] text-[#6B6D7E] truncate">{shopProfile.shopName}</p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onOpenGuide}
              className="w-9 h-9 rounded-lg flex items-center justify-center text-[#5D5E6E] hover:bg-[#F7F7FC] hover:text-[#20212B] transition-colors"
              aria-label="Quick start guide"
              title="Quick start guide"
            >
              <HelpCircle className="w-[18px] h-[18px]" strokeWidth={1.8} />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="w-9 h-9 rounded-lg flex items-center justify-center text-[#5D5E6E] hover:bg-[#F7F7FC] hover:text-[#20212B] transition-colors"
              aria-label="Shop & printer settings"
              title="Settings"
            >
              <Settings className="w-[18px] h-[18px]" strokeWidth={1.8} />
            </button>
          </div>
        </div>
      </header>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 pb-24">
        {/* Blue "Today" Sales Summary Card */}
        <div className="rounded-[18px] bg-[#3546FF] text-white p-4 shadow-[0_10px_24px_-10px_rgba(53,70,255,0.5)]">
          <div className="flex items-center justify-between">
            <span className="text-[12.5px] font-medium text-white/85">Today</span>
            <span className="text-[12px] text-white/85 tabular-nums">
              {todayStats.count} {todayStats.count === 1 ? 'bill' : 'bills'}
            </span>
          </div>
          <p className="text-[28px] font-bold tabular-nums tracking-[-0.025em] mt-1 leading-tight">
            {formatINR(todayStats.totalPaise)}
          </p>
          <div className="mt-3 pt-2.5 border-t border-white/15 flex items-center justify-between text-[12px] text-white/90 tabular-nums">
            <span>Cash {formatINR(todayStats.cashPaise)}</span>
            <span>Card &amp; UPI {formatINR(todayStats.digitalPaise)}</span>
          </div>
        </div>

        {/* Active Cart Resume Banner (if items exist) */}
        {cartTotals.totalUnitsCount > 0 && (
          <button
            type="button"
            onClick={() => onNavigate('cart')}
            className="w-full px-3.5 py-3 rounded-[14px] bg-[#ECECFA] hover:bg-[#E2E4FA] flex items-center justify-between gap-2 transition-colors"
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <ShoppingCart className="w-[18px] h-[18px] text-[#3546FF] shrink-0" strokeWidth={2} />
              <span className="text-left min-w-0">
                <span className="block text-[13.5px] font-semibold text-[#20212B] truncate">
                  Active cart ({cartTotals.totalUnitsCount}{' '}
                  {cartTotals.totalUnitsCount === 1 ? 'unit' : 'units'})
                </span>
                <span className="block text-[11.5px] text-[#5D5E6E]">
                  Tap to review and charge
                </span>
              </span>
            </span>
            <span className="flex items-center gap-1 text-[14px] font-bold text-[#3546FF] tabular-nums shrink-0">
              {formatINR(cartTotals.totalPaise)}
              <ChevronRight className="w-4 h-4" />
            </span>
          </button>
        )}

        {/* Supporting Workflow Grid */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('catalogue')}
            className="p-3 rounded-[14px] bg-[#F7F7FC] hover:bg-[#ECECFA]/80 text-left transition-colors"
          >
            <div className="w-8 h-8 rounded-[9px] bg-[#ECECFA] text-[#4854E8] flex items-center justify-center mb-2">
              <Package className="w-[17px] h-[17px]" strokeWidth={1.8} />
            </div>
            <p className="text-[13.5px] font-semibold text-[#20212B]">Products &amp; Stock</p>
            <p className="text-[11.5px] text-[#6B6D7E] tabular-nums mt-0.5 truncate">
              {products.length} items
              {lowStockCount > 0 ? (
                <span className="text-[#B45309] font-medium"> · {lowStockCount} low</span>
              ) : null}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('customers')}
            className="p-3 rounded-[14px] bg-[#F7F7FC] hover:bg-[#ECECFA]/80 text-left transition-colors"
          >
            <div className="w-8 h-8 rounded-[9px] bg-[#ECECFA] text-[#4854E8] flex items-center justify-center mb-2">
              <Users className="w-[17px] h-[17px]" strokeWidth={1.8} />
            </div>
            <p className="text-[13.5px] font-semibold text-[#20212B]">Customers</p>
            <p className="text-[11.5px] text-[#6B6D7E] tabular-nums mt-0.5">
              {customers.length} {customers.length === 1 ? 'contact' : 'contacts'} saved
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('held')}
            className="p-3 rounded-[14px] bg-[#F7F7FC] hover:bg-[#ECECFA]/80 text-left transition-colors"
          >
            <div className="w-8 h-8 rounded-[9px] bg-[#ECECFA] text-[#4854E8] flex items-center justify-center mb-2">
              <PauseCircle className="w-[17px] h-[17px]" strokeWidth={1.8} />
            </div>
            <p className="text-[13.5px] font-semibold text-[#20212B]">Held bills</p>
            <p className="text-[11.5px] text-[#6B6D7E] tabular-nums mt-0.5">
              {heldCarts.length} {heldCarts.length === 1 ? 'draft' : 'drafts'} saved
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="p-3 rounded-[14px] bg-[#F7F7FC] hover:bg-[#ECECFA]/80 text-left transition-colors"
          >
            <div className="w-8 h-8 rounded-[9px] bg-[#ECECFA] text-[#4854E8] flex items-center justify-center mb-2">
              <Clock className="w-[17px] h-[17px]" strokeWidth={1.8} />
            </div>
            <p className="text-[13.5px] font-semibold text-[#20212B]">Invoices</p>
            <p className="text-[11.5px] text-[#6B6D7E] tabular-nums mt-0.5">
              {invoices.length} {invoices.length === 1 ? 'bill' : 'bills'} recorded
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('printer')}
            className="p-3 rounded-[14px] bg-[#F7F7FC] hover:bg-[#ECECFA]/80 text-left transition-colors"
          >
            <div className="w-8 h-8 rounded-[9px] bg-[#ECECFA] text-[#4854E8] flex items-center justify-center mb-2">
              <Printer className="w-[17px] h-[17px]" strokeWidth={1.8} />
            </div>
            <p className="text-[13.5px] font-semibold text-[#20212B]">Printer</p>
            <p className="text-[11.5px] text-[#6B6D7E] mt-0.5">
              {printerConfig.paperWidthMm}mm thermal setup
            </p>
          </button>

          <button
            type="button"
            onClick={onOpenCloudSync}
            className="p-3 rounded-[14px] bg-[#F7F7FC] hover:bg-[#ECECFA]/80 text-left transition-colors"
          >
            <div
              className={`w-8 h-8 rounded-[9px] flex items-center justify-center mb-2 ${
                googleSheets.connected
                  ? 'bg-[#E9F9EF] text-[#15803D]'
                  : 'bg-[#ECECFA] text-[#4854E8]'
              }`}
            >
              <Cloud className="w-[17px] h-[17px]" strokeWidth={1.8} />
            </div>
            <p className="text-[13.5px] font-semibold text-[#20212B]">Google Sheet</p>
            <p
              className={`text-[11.5px] mt-0.5 truncate ${
                googleSheets.connected ? 'text-[#15803D] font-medium' : 'text-[#6B6D7E]'
              }`}
            >
              {googleSheets.connected ? 'Connected · Auto-sync' : 'Backup & restore'}
            </p>
          </button>
        </div>

        {/* Recent Invoices */}
        <section>
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-[13.5px] font-semibold text-[#20212B]">Recent bills</h2>
            {invoices.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('history')}
                className="text-[12.5px] font-medium text-[#3546FF]"
              >
                See all
              </button>
            )}
          </div>

          {invoices.length === 0 ? (
            <div className="py-7 px-4 rounded-[14px] bg-[#F7F7FC] text-center">
              <p className="text-[13.5px] font-medium text-[#20212B]">No bills yet</p>
              <p className="text-[12px] text-[#6B6D7E] mt-1">
                Tap <strong>Scan &amp; bill</strong> below to record your first sale.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#ECEEF5] border-t border-[#ECEEF5]">
              {invoices.slice(0, 4).map((inv) => (
                <button
                  key={inv.id}
                  type="button"
                  onClick={() => onOpenInvoice(inv)}
                  className="w-full py-2.5 flex items-center gap-2.5 text-left hover:bg-[#F7F7FC] -mx-1 px-1 rounded-lg transition-colors"
                >
                  <ProductBadge name={inv.invoiceNumber} size="sm" variant="initial" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[13.5px] font-medium text-[#20212B] tabular-nums truncate">
                      {inv.invoiceNumber}
                      {inv.customer?.name ? ` · ${inv.customer.name}` : ''}
                    </p>
                    <p className="text-[11.5px] text-[#6B6D7E] truncate">
                      {formatPaymentMethodLabel(inv.paymentMethod)} · {inv.totalUnitsCount}{' '}
                      {inv.totalUnitsCount === 1 ? 'unit' : 'units'} ·{' '}
                      {formatInvoiceTimestamp(inv.createdAt)}
                    </p>
                  </div>
                  <span className="text-[13.5px] font-semibold text-[#20212B] tabular-nums shrink-0">
                    {formatINR(inv.totalPaise)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Fixed Bottom Primary Action: Start Barcode Billing */}
      <div className="shrink-0 bg-white border-t border-[#ECEEF5] px-4 pt-3 pb-safe">
        <button
          type="button"
          onClick={() => onNavigate('scan')}
          className="w-full h-[50px] rounded-full bg-[#3546FF] hover:bg-[#2838EB] active:bg-[#1F2ED6] text-white text-[15px] font-semibold flex items-center justify-center gap-2 shadow-[0_6px_18px_-6px_rgba(53,70,255,0.45)] transition-colors"
        >
          <ScanBarcode className="w-[19px] h-[19px]" strokeWidth={2} />
          <span>Scan &amp; bill</span>
        </button>
      </div>
    </div>
  );
};
