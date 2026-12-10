import React, { useCallback, useEffect, useState } from 'react';
import {
  CameraOff,
  ChevronLeft,
  ChevronRight,
  Flashlight,
  FlashlightOff,
  Keyboard,
  Plus,
  RefreshCw,
  ScanBarcode,
  Search,
  ShoppingCart,
  ZoomIn,
} from 'lucide-react';
import { usePos } from '../../store/posStore';
import { useBarcodeScanner } from '../../hooks/useBarcodeScanner';
import { preloadScanAudio, triggerScanFeedback } from '../../services/feedback';
import { formatINR, parseRupeesToPaise } from '../../utils/money';
import { Product, TaxMode } from '../../types/pos';
import { ProductBadge } from './ProductBadge';
import { ModalSheet } from './ModalSheet';

interface ScannerScreenProps {
  onBack: () => void;
  onOpenCart: () => void;
  externalBarcodeSignal?: { code: string; nonce: number } | null;
}

export const ScannerScreen: React.FC<ScannerScreenProps> = ({
  onBack,
  onOpenCart,
  externalBarcodeSignal,
}) => {
  const {
    products,
    cartTotals,
    lastAdded,
    scannerSettings,
    lookupProductByBarcode,
    addProductToCart,
    addProduct,
    mapBarcodeToProduct,
    updateScannerSettings,
  } = usePos();

  const [manualOpen, setManualOpen] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [unknownBarcode, setUnknownBarcode] = useState<string | null>(null);
  const [unknownMode, setUnknownMode] = useState<'choose' | 'map' | 'create'>('choose');
  const [mapQuery, setMapQuery] = useState('');

  // Quick product creation fields for unknown barcode flow
  const [newName, setNewName] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [newTaxRate, setNewTaxRate] = useState('5');
  const [newTaxMode, setNewTaxMode] = useState<TaxMode>('inclusive');
  const [newUnit, setNewUnit] = useState('pc');
  const [newStock, setNewStock] = useState('20');

  const [toast, setToast] = useState<string | null>(null);
  const [scannerPausedBySingleMode, setScannerPausedBySingleMode] = useState(false);

  // Preload attached MP3 scanner beep as soon as scanner opens
  useEffect(() => {
    preloadScanAudio();
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(t);
  }, [toast]);

  const processBarcode = useCallback(
    (rawCode: string) => {
      const code = rawCode.trim();
      if (!code) return;
      const found = lookupProductByBarcode(code);
      if (found) {
        addProductToCart(found, code);
        triggerScanFeedback(scannerSettings, 'success');
        if (scannerSettings.scannerMode === 'single_pause') {
          setScannerPausedBySingleMode(true);
        }
      } else {
        triggerScanFeedback(scannerSettings, 'unknown');
        setUnknownBarcode(code);
        setUnknownMode('choose');
        setMapQuery('');
        setNewName('');
        setNewPrice('');
        setNewTaxRate('5');
        setNewTaxMode('inclusive');
        setNewUnit('pc');
        setNewStock('20');
      }
    },
    [lookupProductByBarcode, addProductToCart, scannerSettings]
  );

  useEffect(() => {
    if (externalBarcodeSignal?.code) {
      processBarcode(externalBarcodeSignal.code);
    }
  }, [externalBarcodeSignal, processBarcode]);

  const scannerPaused = manualOpen || Boolean(unknownBarcode) || scannerPausedBySingleMode;

  const {
    videoRef,
    status,
    errorMessage,
    torchOn,
    toggleTorch,
    zoomLevel,
    cycleZoom,
    retryCamera,
  } = useBarcodeScanner({
    enabled: true,
    paused: scannerPaused,
    sameCodeAbsenceMs: Math.max(900, Math.min(scannerSettings.duplicateCooldownMs, 3000)),
    onBarcodeDetected: processBarcode,
  });

  const handleToggleScannerControl = () => {
    preloadScanAudio();
    if (scannerPausedBySingleMode) {
      setScannerPausedBySingleMode(false);
      showToast('Scanner resumed');
      return;
    }
    const nextMode =
      scannerSettings.scannerMode === 'continuous' ? 'single_pause' : 'continuous';
    updateScannerSettings({ scannerMode: nextMode });
    showToast(
      nextMode === 'continuous'
        ? 'Scanner: Continuous auto-scan'
        : 'Scanner: Pause after each scan'
    );
  };

  const handleTorchClick = async () => {
    const res = await toggleTorch();
    if (!res.ok && res.message) {
      showToast(res.message);
    }
  };

  const handleZoomClick = async () => {
    const res = await cycleZoom();
    if (res.ok) {
      showToast(`Zoom ${res.level.toFixed(1).replace(/\.0$/, '')}×`);
    } else if (res.message) {
      showToast(res.message);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = manualCode.trim();
    if (!trimmed) return;
    setManualOpen(false);
    setManualCode('');
    processBarcode(trimmed);
  };

  const handleMapExisting = (product: Product) => {
    if (!unknownBarcode) return;
    mapBarcodeToProduct(product.id, unknownBarcode);
    addProductToCart(product, unknownBarcode);
    triggerScanFeedback(scannerSettings, 'success');
    setUnknownBarcode(null);
    showToast(`Mapped barcode to ${product.name}`);
  };

  const handleCreateProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!unknownBarcode) return;
    const pricePaise = parseRupeesToPaise(newPrice);
    if (!newName.trim() || pricePaise <= 0) return;

    const ratePct = parseFloat(newTaxRate) || 0;
    const created = addProduct({
      name: newName.trim(),
      barcode: unknownBarcode,
      pricePaise,
      taxRateBps: Math.round(Math.max(0, Math.min(28, ratePct)) * 100),
      taxMode: newTaxMode,
      unit: newUnit.trim() || 'pc',
      stockQty: Math.max(0, parseInt(newStock, 10) || 0),
      lowStockThreshold: 5,
      isDemoFixture: false,
    });
    addProductToCart(created, unknownBarcode);
    triggerScanFeedback(scannerSettings, 'success');
    setUnknownBarcode(null);
    showToast(`Created & added ${created.name}`);
  };

  const filteredMapProducts = products.filter((p) => {
    const q = mapQuery.trim().toLowerCase();
    if (!q) return true;
    return p.name.toLowerCase().includes(q) || p.barcode.toLowerCase().includes(q);
  });

  return (
    <div
      className="flex flex-col h-full w-full bg-white select-none overflow-hidden"
      onPointerDown={() => preloadScanAudio()}
    >
      {/* UPPER 62%: Live Rear-Camera Preview */}
      <div className="relative flex-[62] min-h-[58%] bg-[#12131A] overflow-hidden">
        <video
          ref={videoRef}
          className={`w-full h-full object-cover transition-opacity duration-200 ${
            status === 'active' ? 'opacity-100' : 'opacity-0'
          }`}
          playsInline
          muted
          autoPlay
        />

        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/60 via-black/25 to-transparent"
          aria-hidden="true"
        />

        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/60 via-black/25 to-transparent"
          aria-hidden="true"
        />

        {/* Upper-left Back Chevron & "Scan" title — cleanly below Android status bar */}
        <div className="absolute top-0 left-0 right-0 pt-[max(12px,env(safe-area-inset-top,0px))] px-3 pb-2 flex items-center justify-between z-10">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[42px] pr-3 pl-1 flex items-center gap-1 text-white active:opacity-75 transition-opacity"
            aria-label="Back"
          >
            <ChevronLeft className="w-[22px] h-[22px]" strokeWidth={2.2} />
            <span className="text-[17px] font-semibold tracking-[-0.01em]">Scan</span>
          </button>

          {scannerPausedBySingleMode && (
            <button
              type="button"
              onClick={() => setScannerPausedBySingleMode(false)}
              className="px-3 py-1.5 rounded-full bg-white/20 backdrop-blur-md text-white text-[12px] font-medium hover:bg-white/30 transition-colors"
            >
              Tap to scan next
            </button>
          )}
        </div>

        {status !== 'active' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center z-0">
            {status === 'initializing' ? (
              <div className="flex flex-col items-center gap-2.5 text-white/80">
                <div className="w-6 h-6 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <p className="text-[13px] font-medium">Starting camera…</p>
              </div>
            ) : (
              <div className="max-w-[260px] flex flex-col items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-white/10 flex items-center justify-center text-white/80">
                  <CameraOff className="w-5 h-5" strokeWidth={1.7} />
                </div>
                <p className="text-[13px] text-white/85 leading-snug">
                  {errorMessage || 'Camera preview unavailable.'}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={retryCamera}
                    className="px-3.5 py-2 rounded-full bg-white/15 text-white text-[12.5px] font-medium flex items-center gap-1.5 hover:bg-white/25 transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Retry camera
                  </button>
                  <button
                    type="button"
                    onClick={() => setManualOpen(true)}
                    className="px-3.5 py-2 rounded-full bg-[#3546FF] text-white text-[12.5px] font-medium hover:bg-[#2838EB] transition-colors"
                  >
                    Type code
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {toast && (
          <div className="absolute top-16 inset-x-0 flex justify-center px-4 z-20 pointer-events-none">
            <div className="px-3 py-1.5 rounded-full bg-[#181924]/80 backdrop-blur-md text-white text-[12px] font-medium shadow-sm">
              {toast}
            </div>
          </div>
        )}

        {/* Four evenly spaced circular translucent controls near the lower edge */}
        <div className="absolute inset-x-0 bottom-3.5 px-5 z-10">
          <div className="grid grid-cols-4 gap-2 max-w-[340px] mx-auto">
            <button
              type="button"
              onClick={handleToggleScannerControl}
              className="flex flex-col items-center gap-1.5 group focus:outline-none"
            >
              <span
                className={`w-[44px] h-[44px] rounded-full flex items-center justify-center backdrop-blur-md transition-colors ${
                  scannerSettings.scannerMode === 'single_pause' || scannerPausedBySingleMode
                    ? 'bg-[#3546FF]/85 text-white'
                    : 'bg-black/38 text-white group-active:bg-black/55'
                }`}
              >
                <ScanBarcode className="w-[19px] h-[19px]" strokeWidth={1.7} />
              </span>
              <span className="text-[11px] font-normal text-white/95 tracking-[-0.01em] whitespace-nowrap">
                Scanner
              </span>
            </button>

            <button
              type="button"
              onClick={() => setManualOpen(true)}
              className="flex flex-col items-center gap-1.5 group focus:outline-none"
            >
              <span className="w-[44px] h-[44px] rounded-full bg-black/38 group-active:bg-black/55 text-white flex items-center justify-center backdrop-blur-md transition-colors">
                <Keyboard className="w-[19px] h-[19px]" strokeWidth={1.7} />
              </span>
              <span className="text-[11px] font-normal text-white/95 tracking-[-0.01em] whitespace-nowrap">
                Type code
              </span>
            </button>

            <button
              type="button"
              onClick={handleTorchClick}
              className="flex flex-col items-center gap-1.5 group focus:outline-none"
            >
              <span
                className={`w-[44px] h-[44px] rounded-full flex items-center justify-center backdrop-blur-md transition-colors ${
                  torchOn
                    ? 'bg-white text-[#20212B]'
                    : 'bg-black/38 text-white group-active:bg-black/55'
                }`}
              >
                {torchOn ? (
                  <FlashlightOff className="w-[19px] h-[19px]" strokeWidth={1.7} />
                ) : (
                  <Flashlight className="w-[19px] h-[19px]" strokeWidth={1.7} />
                )}
              </span>
              <span className="text-[11px] font-normal text-white/95 tracking-[-0.01em] whitespace-nowrap">
                Torch
              </span>
            </button>

            <button
              type="button"
              onClick={handleZoomClick}
              className="flex flex-col items-center gap-1.5 group focus:outline-none"
            >
              <span
                className={`w-[44px] h-[44px] rounded-full flex items-center justify-center backdrop-blur-md transition-colors ${
                  zoomLevel > 1.05
                    ? 'bg-[#3546FF]/85 text-white'
                    : 'bg-black/38 text-white group-active:bg-black/55'
                }`}
              >
                <ZoomIn className="w-[19px] h-[19px]" strokeWidth={1.7} />
              </span>
              <span className="text-[11px] font-normal text-white/95 tracking-[-0.01em] whitespace-nowrap">
                {zoomLevel > 1.05 ? `${zoomLevel.toFixed(1).replace(/\.0$/, '')}×` : 'Zoom'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* LOWER 38%: Plain White Panel */}
      <div className="flex-[38] bg-white flex flex-col justify-between px-4 pt-3.5 pb-safe min-h-[210px]">
        <div className="flex-1 flex flex-col justify-start">
          {lastAdded ? (
            <div className="pt-0.5">
              <p className="text-[11.5px] font-medium text-[#6B6D7E] mb-2">Added to cart</p>
              <div className="flex items-center gap-3 py-1">
                <ProductBadge name={lastAdded.product.name} size="md" variant="icon" />
                <div className="min-w-0 flex-1">
                  <p className="text-[14.5px] font-semibold text-[#20212B] leading-snug truncate">
                    {lastAdded.product.name}
                  </p>
                  <p className="text-[12px] text-[#6B6D7E] tabular-nums mt-0.5">
                    {lastAdded.quantityInCart > 1
                      ? `${lastAdded.quantityInCart} in cart · ${formatINR(lastAdded.product.pricePaise)} each`
                      : `${lastAdded.product.unit} · Stock: ${lastAdded.product.stockQty ?? 0}`}
                  </p>
                </div>
                <span className="text-[14.5px] font-semibold text-[#20212B] tabular-nums shrink-0">
                  {formatINR(lastAdded.product.pricePaise)}
                </span>
              </div>
            </div>
          ) : cartTotals.totalUnitsCount > 0 ? (
            <div className="pt-0.5">
              <p className="text-[11.5px] font-medium text-[#6B6D7E] mb-2">Active cart</p>
              <p className="text-[13.5px] text-[#20212B]">
                {cartTotals.totalUnitsCount}{' '}
                {cartTotals.totalUnitsCount === 1 ? 'unit' : 'units'} ready · Scan next item
              </p>
            </div>
          ) : (
            <div className="flex-1" />
          )}
        </div>

        {/* Bottom anchored Royal-Blue "View cart" pill bar */}
        <div className="pt-2">
          <button
            type="button"
            onClick={onOpenCart}
            className="w-full h-[52px] rounded-full bg-[#3546FF] hover:bg-[#2838EB] active:bg-[#1F2ED6] text-white pl-4 pr-2 flex items-center justify-between transition-colors shadow-[0_6px_18px_-6px_rgba(53,70,255,0.45)]"
          >
            <span className="flex items-center gap-2 min-w-[76px]">
              <ShoppingCart className="w-[18px] h-[18px] text-white/95" strokeWidth={1.9} />
              <span className="text-[13px] font-medium text-white/95 tabular-nums whitespace-nowrap">
                {cartTotals.totalUnitsCount}{' '}
                {cartTotals.totalUnitsCount === 1 ? 'item' : 'items'}
              </span>
            </span>

            <span className="text-[14.5px] font-semibold tracking-[-0.01em] whitespace-nowrap">
              View cart
            </span>

            <span className="h-[36px] pl-3 pr-2 rounded-full bg-white text-[#20212B] flex items-center gap-1 shrink-0">
              <span className="text-[13.5px] font-semibold tabular-nums whitespace-nowrap">
                {formatINR(cartTotals.totalPaise)}
              </span>
              <ChevronRight className="w-[15px] h-[15px] text-[#3546FF]" strokeWidth={2.2} />
            </span>
          </button>
        </div>
      </div>

      {/* Manual Barcode Entry Sheet */}
      <ModalSheet
        open={manualOpen}
        title="Enter barcode"
        subtitle="Uses the same catalogue lookup as live camera scanning."
        onClose={() => setManualOpen(false)}
      >
        <form onSubmit={handleManualSubmit} className="space-y-3">
          <div>
            <label className="block text-[12px] font-medium text-[#6B6D7E] mb-1">
              Product barcode
            </label>
            <input
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Enter or scan barcode number"
              autoFocus
              className="w-full h-11 px-3.5 rounded-[10px] border border-[#DCE0EC] text-[14px] text-[#20212B] placeholder:text-[#8C8D9D] focus:outline-none focus:border-[#3546FF]"
            />
          </div>
          <button
            type="submit"
            disabled={!manualCode.trim()}
            className="w-full h-11 rounded-full bg-[#3546FF] disabled:opacity-45 text-white text-[14px] font-semibold hover:bg-[#2838EB] transition-colors"
          >
            Look up &amp; add
          </button>
        </form>

        <div className="mt-5 pt-3.5 border-t border-[#ECEEF5]">
          <p className="text-[11.5px] font-medium text-[#6B6D7E] mb-2">
            Quick pick from your products
          </p>
          {products.length > 0 ? (
            <div className="divide-y divide-[#ECEEF5]">
              {products.slice(0, 5).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setManualOpen(false);
                    processBarcode(p.barcode);
                  }}
                  className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#F7F7FC] -mx-1 px-1 rounded-lg transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-medium text-[#20212B] truncate">{p.name}</p>
                    <p className="text-[11.5px] font-mono text-[#6B6D7E]">
                      {p.barcode} · Stock: {p.stockQty ?? 0}
                    </p>
                  </div>
                  <span className="text-[13px] font-semibold text-[#3546FF] tabular-nums shrink-0">
                    {formatINR(p.pricePaise)}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className="py-3 text-[12.5px] text-[#6B6D7E] leading-snug">
              No products saved yet. Type or scan a barcode above to create your first product, or
              restore your list from Google Sheet.
            </p>
          )}
        </div>
      </ModalSheet>

      {/* Unknown Barcode Sheet */}
      <ModalSheet
        open={Boolean(unknownBarcode)}
        title="Product not found"
        subtitle={`Barcode ${unknownBarcode || ''} is not mapped in your catalogue.`}
        onClose={() => setUnknownBarcode(null)}
      >
        {unknownMode === 'choose' && (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => setUnknownMode('map')}
              className="w-full px-3.5 py-3 rounded-[12px] bg-[#F7F7FC] hover:bg-[#ECECFA] text-left flex items-center justify-between transition-colors"
            >
              <div>
                <p className="text-[14px] font-semibold text-[#20212B]">
                  Map to existing product
                </p>
                <p className="text-[12px] text-[#6B6D7E] mt-0.5">
                  Attach this barcode to a catalogue item and add to cart
                </p>
              </div>
              <ChevronRight className="w-4 h-4 text-[#6B6D7E]" />
            </button>

            <button
              type="button"
              onClick={() => setUnknownMode('create')}
              className="w-full px-3.5 py-3 rounded-[12px] bg-[#3546FF] hover:bg-[#2838EB] text-white text-left flex items-center justify-between transition-colors"
            >
              <div>
                <p className="text-[14px] font-semibold">Create new product</p>
                <p className="text-[12px] text-white/80 mt-0.5">
                  Save name, price, stock, and GST setting for this barcode
                </p>
              </div>
              <Plus className="w-4 h-4 text-white" />
            </button>
          </div>
        )}

        {unknownMode === 'map' && (
          <div className="space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#6B6D7E] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={mapQuery}
                onChange={(e) => setMapQuery(e.target.value)}
                placeholder="Search catalogue products…"
                className="w-full h-10 pl-9 pr-3 rounded-[10px] border border-[#DCE0EC] text-[13.5px] focus:outline-none focus:border-[#3546FF]"
              />
            </div>
            <div className="divide-y divide-[#ECEEF5] max-h-[260px] overflow-y-auto">
              {filteredMapProducts.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleMapExisting(p)}
                  className="w-full py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[#F7F7FC] px-1 rounded-lg"
                >
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-medium text-[#20212B] truncate">{p.name}</p>
                    <p className="text-[11.5px] text-[#6B6D7E]">{p.barcode}</p>
                  </div>
                  <span className="text-[13px] font-semibold text-[#20212B] tabular-nums shrink-0">
                    {formatINR(p.pricePaise)}
                  </span>
                </button>
              ))}
              {filteredMapProducts.length === 0 && (
                <p className="py-6 text-center text-[13px] text-[#6B6D7E]">
                  No matching catalogue items.
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setUnknownMode('choose')}
              className="text-[12.5px] font-medium text-[#3546FF]"
            >
              Back to options
            </button>
          </div>
        )}

        {unknownMode === 'create' && (
          <form onSubmit={handleCreateProduct} className="space-y-3">
            <div>
              <label className="block text-[12px] font-medium text-[#6B6D7E] mb-1">
                Product name
              </label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Parle-G Gold 100g"
                className="w-full h-10 px-3 rounded-[10px] border border-[#DCE0EC] text-[13.5px] focus:outline-none focus:border-[#3546FF]"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[12px] font-medium text-[#6B6D7E] mb-1">
                  Price (₹)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                  placeholder="0.00"
                  className="w-full h-10 px-2.5 rounded-[10px] border border-[#DCE0EC] text-[13.5px] tabular-nums focus:outline-none focus:border-[#3546FF]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#6B6D7E] mb-1">Stock</label>
                <input
                  type="number"
                  min="0"
                  value={newStock}
                  onChange={(e) => setNewStock(e.target.value)}
                  className="w-full h-10 px-2.5 rounded-[10px] border border-[#DCE0EC] text-[13.5px] tabular-nums focus:outline-none focus:border-[#3546FF]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#6B6D7E] mb-1">Unit</label>
                <input
                  type="text"
                  value={newUnit}
                  onChange={(e) => setNewUnit(e.target.value)}
                  placeholder="pc"
                  className="w-full h-10 px-2.5 rounded-[10px] border border-[#DCE0EC] text-[13.5px] focus:outline-none focus:border-[#3546FF]"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[12px] font-medium text-[#6B6D7E] mb-1">
                  GST rate (%)
                </label>
                <select
                  value={newTaxRate}
                  onChange={(e) => setNewTaxRate(e.target.value)}
                  className="w-full h-10 px-3 rounded-[10px] border border-[#DCE0EC] text-[13.5px] bg-white focus:outline-none focus:border-[#3546FF]"
                >
                  <option value="0">0% (Exempt)</option>
                  <option value="5">5%</option>
                  <option value="12">12%</option>
                  <option value="18">18%</option>
                  <option value="28">28%</option>
                </select>
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#6B6D7E] mb-1">
                  Tax pricing
                </label>
                <select
                  value={newTaxMode}
                  onChange={(e) => setNewTaxMode(e.target.value as TaxMode)}
                  className="w-full h-10 px-3 rounded-[10px] border border-[#DCE0EC] text-[13.5px] bg-white focus:outline-none focus:border-[#3546FF]"
                >
                  <option value="inclusive">Tax included</option>
                  <option value="exclusive">Add tax on top</option>
                </select>
              </div>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setUnknownMode('choose')}
                className="h-10 px-4 rounded-full border border-[#DCE0EC] text-[13px] font-medium text-[#20212B]"
              >
                Back
              </button>
              <button
                type="submit"
                className="flex-1 h-10 rounded-full bg-[#3546FF] text-white text-[13.5px] font-semibold hover:bg-[#2838EB]"
              >
                Save &amp; add to cart
              </button>
            </div>
          </form>
        )}
      </ModalSheet>
    </div>
  );
};
