import React, { useState } from 'react';
import {
  ChevronLeft,
  Cloud,
  Edit3,
  Minus,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import { usePos } from '../../store/posStore';
import { Product, TaxMode } from '../../types/pos';
import { formatINR, parseRupeesToPaise } from '../../utils/money';
import { ProductBadge } from './ProductBadge';
import { ModalSheet } from './ModalSheet';

interface CatalogueScreenProps {
  onBack: () => void;
  onOpenCart: () => void;
  onOpenCloudSync: () => void;
}

export const CatalogueScreen: React.FC<CatalogueScreenProps> = ({
  onBack,
  onOpenCart,
  onOpenCloudSync,
}) => {
  const {
    products,
    cartTotals,
    googleSheets,
    addProduct,
    updateProduct,
    adjustProductStock,
    deleteProduct,
    addProductToCart,
  } = usePos();

  const [query, setQuery] = useState('');
  const [stockFilter, setStockFilter] = useState<'all' | 'low' | 'out'>('all');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  const [name, setName] = useState('');
  const [barcode, setBarcode] = useState('');
  const [altBarcodes, setAltBarcodes] = useState('');
  const [price, setPrice] = useState('');
  const [taxRate, setTaxRate] = useState('5');
  const [taxMode, setTaxMode] = useState<TaxMode>('inclusive');
  const [unit, setUnit] = useState('pc');
  const [hsnCode, setHsnCode] = useState('');
  const [stockQty, setStockQty] = useState('20');
  const [lowStockThreshold, setLowStockThreshold] = useState('5');

  const openCreate = () => {
    setEditingProduct(null);
    setName('');
    setBarcode('');
    setAltBarcodes('');
    setPrice('');
    setTaxRate('5');
    setTaxMode('inclusive');
    setUnit('pc');
    setHsnCode('');
    setStockQty('20');
    setLowStockThreshold('5');
    setEditorOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditingProduct(p);
    setName(p.name);
    setBarcode(p.barcode);
    setAltBarcodes((p.alternateBarcodes || []).join(', '));
    setPrice((p.pricePaise / 100).toFixed(2));
    setTaxRate(String(p.taxRateBps / 100));
    setTaxMode(p.taxMode);
    setUnit(p.unit);
    setHsnCode(p.hsnCode || '');
    setStockQty(String(p.stockQty ?? 0));
    setLowStockThreshold(String(p.lowStockThreshold ?? 5));
    setEditorOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const pricePaise = parseRupeesToPaise(price);
    if (!name.trim() || !barcode.trim() || pricePaise <= 0) return;

    const alts = altBarcodes
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const payload = {
      name: name.trim(),
      barcode: barcode.trim(),
      alternateBarcodes: alts,
      pricePaise,
      taxRateBps: Math.round((parseFloat(taxRate) || 0) * 100),
      taxMode,
      unit: unit.trim() || 'pc',
      hsnCode: hsnCode.trim() || undefined,
      stockQty: Math.max(0, parseInt(stockQty, 10) || 0),
      lowStockThreshold: Math.max(0, parseInt(lowStockThreshold, 10) || 5),
      isDemoFixture: editingProduct ? editingProduct.isDemoFixture : false,
    };

    if (editingProduct) {
      updateProduct(editingProduct.id, payload);
    } else {
      addProduct(payload);
    }
    setEditorOpen(false);
  };

  const lowCount = products.filter(
    (p) => (p.stockQty ?? 0) > 0 && (p.stockQty ?? 0) <= (p.lowStockThreshold ?? 5)
  ).length;
  const outCount = products.filter((p) => (p.stockQty ?? 0) <= 0).length;

  const filtered = products.filter((p) => {
    if (stockFilter === 'low') {
      if (!((p.stockQty ?? 0) > 0 && (p.stockQty ?? 0) <= (p.lowStockThreshold ?? 5))) {
        return false;
      }
    } else if (stockFilter === 'out') {
      if ((p.stockQty ?? 0) > 0) return false;
    }

    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      p.barcode.toLowerCase().includes(q) ||
      (p.alternateBarcodes || []).some((a) => a.toLowerCase().includes(q))
    );
  });

  return (
    <div className="flex flex-col h-full w-full bg-white overflow-hidden">
      {/* Safe-area header — inner bar cleanly below Android status bar */}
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
              Products &amp; Stock
            </h1>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onOpenCloudSync}
              className="h-8 px-2.5 rounded-full bg-[#F3F4FA] text-[#20212B] text-[12px] font-medium flex items-center gap-1 hover:bg-[#ECECFA]"
              title="Sync products & stock with Google Sheet"
            >
              <Cloud
                className={`w-3.5 h-3.5 ${
                  googleSheets.connected ? 'text-[#15803D]' : 'text-[#5D5E6E]'
                }`}
              />
              <span>{googleSheets.connected ? 'Synced' : 'Sheet'}</span>
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="h-8 px-3 rounded-full bg-[#3546FF] text-white text-[12.5px] font-semibold flex items-center gap-1 hover:bg-[#2838EB]"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={2.2} />
              Add
            </button>
          </div>
        </div>
      </header>

      {/* Search + Stock Filter Tabs */}
      <div className="px-4 py-2.5 border-b border-[#ECEEF5] space-y-2">
        <div className="relative">
          <Search className="w-4 h-4 text-[#6B6D7E] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by product name or barcode…"
            className="w-full h-9 pl-9 pr-3 rounded-[10px] bg-[#F7F7FC] text-[13.5px] text-[#20212B] placeholder:text-[#8C8D9D] focus:outline-none focus:ring-1 focus:ring-[#3546FF]"
          />
        </div>

        <div className="grid grid-cols-3 p-[3px] rounded-[10px] bg-[#F3F4FA] text-[12px] font-medium">
          <button
            type="button"
            onClick={() => setStockFilter('all')}
            className={`h-[29px] rounded-[7px] transition-all tabular-nums ${
              stockFilter === 'all'
                ? 'bg-white text-[#20212B] shadow-[0_1px_2px_rgba(16,18,35,0.08)]'
                : 'text-[#6B6D7E]'
            }`}
          >
            All ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setStockFilter('low')}
            className={`h-[29px] rounded-[7px] transition-all tabular-nums ${
              stockFilter === 'low'
                ? 'bg-white text-[#B45309] shadow-[0_1px_2px_rgba(16,18,35,0.08)]'
                : 'text-[#6B6D7E]'
            }`}
          >
            Low ({lowCount})
          </button>
          <button
            type="button"
            onClick={() => setStockFilter('out')}
            className={`h-[29px] rounded-[7px] transition-all tabular-nums ${
              stockFilter === 'out'
                ? 'bg-white text-[#E11D48] shadow-[0_1px_2px_rgba(16,18,35,0.08)]'
                : 'text-[#6B6D7E]'
            }`}
          >
            Out ({outCount})
          </button>
        </div>
      </div>

      {/* Product & Stock Rows */}
      <div className="flex-1 overflow-y-auto px-4 pb-24">
        <div className="divide-y divide-[#ECEEF5]">
          {filtered.map((p) => {
            const qty = p.stockQty ?? 0;
            const threshold = p.lowStockThreshold ?? 5;
            const isOut = qty <= 0;
            const isLow = qty > 0 && qty <= threshold;

            return (
              <div key={p.id} className="py-3 space-y-2">
                <div className="flex items-center gap-2.5">
                  <ProductBadge name={p.name} size="md" variant="icon" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-semibold text-[#20212B] leading-snug truncate">
                      {p.name}
                    </p>
                    <p className="text-[11.5px] text-[#6B6D7E] tabular-nums truncate mt-0.5">
                      <span className="font-mono">{p.barcode}</span>
                      {' · '}
                      GST {p.taxRateBps / 100}% {p.taxMode === 'inclusive' ? 'incl.' : 'excl.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[13.5px] font-semibold text-[#20212B] tabular-nums mr-0.5">
                      {formatINR(p.pricePaise)}
                    </span>
                    <button
                      type="button"
                      onClick={() => openEdit(p)}
                      className="w-8 h-8 rounded-lg bg-[#F7F7FC] hover:bg-[#ECECFA] text-[#5D5E6E] flex items-center justify-center"
                      aria-label={`Edit ${p.name}`}
                    >
                      <Edit3 className="w-3.5 h-3.5" strokeWidth={1.8} />
                    </button>
                    <button
                      type="button"
                      onClick={() => addProductToCart(p)}
                      className="h-8 px-2.5 rounded-lg bg-[#ECECFA] hover:bg-[#3546FF] text-[#3546FF] hover:text-white text-[12px] font-semibold transition-colors"
                    >
                      + Cart
                    </button>
                  </div>
                </div>

                {/* Inline Stock Bar & Quick +/- Stock Stepper */}
                <div className="pl-[46px] flex items-center justify-between gap-2">
                  <span
                    className={`text-[12px] font-medium tabular-nums ${
                      isOut
                        ? 'text-[#E11D48]'
                        : isLow
                        ? 'text-[#B45309]'
                        : 'text-[#6B6D7E]'
                    }`}
                  >
                    {isOut
                      ? `Out of stock (0 ${p.unit})`
                      : isLow
                      ? `Low stock: ${qty} ${p.unit}`
                      : `In stock: ${qty} ${p.unit}`}
                  </span>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => adjustProductStock(p.id, -1, 'delta')}
                      className="w-7 h-7 rounded-md bg-[#F7F7FC] border border-[#ECEEF5] text-[#20212B] hover:border-[#3546FF] flex items-center justify-center"
                      aria-label={`Decrease stock for ${p.name}`}
                    >
                      <Minus className="w-3 h-3" strokeWidth={2.2} />
                    </button>
                    <button
                      type="button"
                      onClick={() => adjustProductStock(p.id, 1, 'delta')}
                      className="w-7 h-7 rounded-md bg-[#F7F7FC] border border-[#ECEEF5] text-[#20212B] hover:border-[#3546FF] flex items-center justify-center"
                      aria-label={`Increase stock for ${p.name}`}
                    >
                      <Plus className="w-3 h-3" strokeWidth={2.2} />
                    </button>
                    <button
                      type="button"
                      onClick={() => adjustProductStock(p.id, 10, 'delta')}
                      className="h-7 px-2 rounded-md bg-[#F7F7FC] border border-[#ECEEF5] text-[11px] font-semibold text-[#3546FF] hover:bg-[#ECECFA] tabular-nums"
                    >
                      +10
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
          {filtered.length === 0 && (
            <div className="py-12 text-center space-y-1.5">
              <p className="text-[14px] font-semibold text-[#20212B]">
                {products.length === 0 ? 'No products added yet' : 'No products match this filter'}
              </p>
              <p className="text-[12.5px] text-[#6B6D7E] max-w-[260px] mx-auto leading-snug">
                {products.length === 0
                  ? 'Tap New above to add products with stock, scan any barcode, or restore from Google Sheet.'
                  : 'Try a different search term or switch the stock filter.'}
              </p>
            </div>
          )}
        </div>
      </div>

      {cartTotals.totalUnitsCount > 0 && (
        <div className="shrink-0 bg-white border-t border-[#ECEEF5] px-4 pt-2.5 pb-safe">
          <button
            type="button"
            onClick={onOpenCart}
            className="w-full h-[46px] rounded-full bg-[#3546FF] text-white px-4 flex items-center justify-between text-[14px] font-semibold"
          >
            <span className="flex items-center gap-2">
              <ShoppingCart className="w-4 h-4" />
              {cartTotals.totalUnitsCount} in cart
            </span>
            <span className="tabular-nums">View cart · {formatINR(cartTotals.totalPaise)}</span>
          </button>
        </div>
      )}

      {/* Product & Stock Editor Sheet */}
      <ModalSheet
        open={editorOpen}
        title={editingProduct ? 'Edit product & stock' : 'Add catalogue product'}
        subtitle="Edits apply to future sales and sync automatically if Google Sheet is connected."
        onClose={() => setEditorOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-3">
          <div>
            <label className="block text-[12px] font-medium text-[#6B6D7E] mb-1">
              Product name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Dabur Honey 100g"
              className="w-full h-10 px-3 rounded-[10px] border border-[#DCE0EC] text-[13.5px] focus:outline-none focus:border-[#3546FF]"
            />
          </div>
          <div>
            <label className="block text-[12px] font-medium text-[#6B6D7E] mb-1">
              Primary barcode
            </label>
            <input
              type="text"
              required
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              placeholder="Scan or type package EAN/UPC"
              className="w-full h-10 px-3 rounded-[10px] border border-[#DCE0EC] text-[13.5px] font-mono focus:outline-none focus:border-[#3546FF]"
            />
          </div>
          <div>
            <label className="block text-[12px] font-medium text-[#6B6D7E] mb-1">
              Alternate mapped barcodes (comma-separated)
            </label>
            <input
              type="text"
              value={altBarcodes}
              onChange={(e) => setAltBarcodes(e.target.value)}
              placeholder="Optional extra package barcodes"
              className="w-full h-10 px-3 rounded-[10px] border border-[#DCE0EC] text-[13px] font-mono focus:outline-none focus:border-[#3546FF]"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[12px] font-medium text-[#6B6D7E] mb-1">
                Selling price (₹)
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="w-full h-10 px-3 rounded-[10px] border border-[#DCE0EC] text-[13.5px] tabular-nums focus:outline-none focus:border-[#3546FF]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#6B6D7E] mb-1">Unit</label>
              <input
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="w-full h-10 px-3 rounded-[10px] border border-[#DCE0EC] text-[13.5px] focus:outline-none focus:border-[#3546FF]"
              />
            </div>
          </div>

          {/* Stock & Low-Stock Threshold */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[12px] font-medium text-[#6B6D7E] mb-1">
                Current stock qty
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={stockQty}
                onChange={(e) => setStockQty(e.target.value)}
                className="w-full h-10 px-3 rounded-[10px] border border-[#DCE0EC] text-[13.5px] tabular-nums focus:outline-none focus:border-[#3546FF]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#6B6D7E] mb-1">
                Low-stock alert at
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={lowStockThreshold}
                onChange={(e) => setLowStockThreshold(e.target.value)}
                className="w-full h-10 px-3 rounded-[10px] border border-[#DCE0EC] text-[13.5px] tabular-nums focus:outline-none focus:border-[#3546FF]"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[12px] font-medium text-[#6B6D7E] mb-1">GST %</label>
              <select
                value={taxRate}
                onChange={(e) => setTaxRate(e.target.value)}
                className="w-full h-10 px-2 rounded-[10px] border border-[#DCE0EC] text-[13px] bg-white focus:outline-none focus:border-[#3546FF]"
              >
                <option value="0">0%</option>
                <option value="5">5%</option>
                <option value="12">12%</option>
                <option value="18">18%</option>
                <option value="28">28%</option>
              </select>
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#6B6D7E] mb-1">
                Tax mode
              </label>
              <select
                value={taxMode}
                onChange={(e) => setTaxMode(e.target.value as TaxMode)}
                className="w-full h-10 px-2 rounded-[10px] border border-[#DCE0EC] text-[13px] bg-white focus:outline-none focus:border-[#3546FF]"
              >
                <option value="inclusive">Included</option>
                <option value="exclusive">Exclusive</option>
              </select>
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#6B6D7E] mb-1">HSN</label>
              <input
                type="text"
                value={hsnCode}
                onChange={(e) => setHsnCode(e.target.value)}
                placeholder="0409"
                className="w-full h-10 px-2.5 rounded-[10px] border border-[#DCE0EC] text-[13px] font-mono focus:outline-none focus:border-[#3546FF]"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            {editingProduct && (
              <button
                type="button"
                onClick={() => {
                  deleteProduct(editingProduct.id);
                  setEditorOpen(false);
                }}
                className="h-10 px-3.5 rounded-full border border-[#FECDD3] text-[#E11D48] text-[13px] font-medium flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            )}
            <button
              type="submit"
              className="flex-1 h-10 rounded-full bg-[#3546FF] text-white text-[13.5px] font-semibold hover:bg-[#2838EB]"
            >
              Save product
            </button>
          </div>
        </form>
      </ModalSheet>
    </div>
  );
};
