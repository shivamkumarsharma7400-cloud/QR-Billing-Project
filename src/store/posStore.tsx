import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActiveCart,
  AdditionalCharge,
  BillingMode,
  CustomerInfo,
  HeldCart,
  Invoice,
  PaymentMethod,
  PrinterConfig,
  Product,
  ScannerSettings,
  ShopProfile,
} from '../types/pos';
import {
  DEFAULT_PRINTER_CONFIG,
  DEFAULT_SCANNER_SETTINGS,
  DEFAULT_SHOP_PROFILE,
  DEMO_PRODUCTS,
} from '../data/demoCatalogue';
import { calculateCartTotals, CartTotals } from '../utils/money';

const STORAGE_KEY = 'koshpos_on_device_state_v2';

interface PersistedState {
  version: 2;
  onboardingCompleted: boolean;
  products: Product[];
  activeCart: ActiveCart;
  heldCarts: HeldCart[];
  invoices: Invoice[];
  shopProfile: ShopProfile;
  scannerSettings: ScannerSettings;
  printerConfig: PrinterConfig;
}

function createEmptyCart(): ActiveCart {
  return {
    lines: [],
    billingMode: 'retail',
    customer: null,
    additionalCharges: [],
    discountPaise: 0,
    paymentMethod: 'cash',
    updatedAt: new Date().toISOString(),
  };
}

function createInitialState(): PersistedState {
  return {
    version: 2,
    onboardingCompleted: false,
    products: DEMO_PRODUCTS,
    activeCart: createEmptyCart(),
    heldCarts: [],
    invoices: [],
    shopProfile: DEFAULT_SHOP_PROFILE,
    scannerSettings: DEFAULT_SCANNER_SETTINGS,
    printerConfig: DEFAULT_PRINTER_CONFIG,
  };
}

function loadPersistedState(): PersistedState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    if (!parsed || parsed.version !== 2) return createInitialState();

    const shopProfile: ShopProfile = {
      ...DEFAULT_SHOP_PROFILE,
      ...(parsed.shopProfile || {}),
    };
    return {
      version: 2,
      onboardingCompleted: Boolean(parsed.onboardingCompleted),
      products: Array.isArray(parsed.products) && parsed.products.length > 0 ? parsed.products : DEMO_PRODUCTS,
      activeCart: parsed.activeCart
        ? {
            ...createEmptyCart(),
            ...parsed.activeCart,
            lines: Array.isArray(parsed.activeCart.lines) ? parsed.activeCart.lines : [],
            additionalCharges: Array.isArray(parsed.activeCart.additionalCharges)
              ? parsed.activeCart.additionalCharges
              : [],
          }
        : createEmptyCart(),
      heldCarts: Array.isArray(parsed.heldCarts) ? parsed.heldCarts : [],
      invoices: Array.isArray(parsed.invoices)
        ? parsed.invoices.filter((inv) => !inv.isDemoFixture)
        : [],
      shopProfile,
      scannerSettings: {
        ...DEFAULT_SCANNER_SETTINGS,
        ...(parsed.scannerSettings || {}),
      },
      printerConfig: {
        ...DEFAULT_PRINTER_CONFIG,
        ...(parsed.printerConfig || {}),
      },
    };
  } catch {
    return createInitialState();
  }
}

export interface LastAddedEvent {
  product: Product;
  quantityInCart: number;
  scannedBarcode?: string;
  timestamp: number;
}

interface PosContextValue {
  onboardingCompleted: boolean;
  completeOnboarding: () => void;
  reopenOnboarding: () => void;
  products: Product[];
  catalogueById: Map<string, Product>;
  activeCart: ActiveCart;
  cartTotals: CartTotals;
  heldCarts: HeldCart[];
  invoices: Invoice[];
  shopProfile: ShopProfile;
  scannerSettings: ScannerSettings;
  printerConfig: PrinterConfig;
  lastAdded: LastAddedEvent | null;
  clearLastAdded: () => void;

  // Product & barcode lookup
  lookupProductByBarcode: (barcode: string) => Product | undefined;
  addProduct: (product: Omit<Product, 'id' | 'updatedAt'>) => Product;
  updateProduct: (id: string, patch: Partial<Omit<Product, 'id'>>) => void;
  deleteProduct: (id: string) => void;
  mapBarcodeToProduct: (productId: string, barcode: string) => void;

  // Cart mutations
  addProductToCart: (product: Product, scannedBarcode?: string) => void;
  updateLineQuantity: (productId: string, deltaOrExact: number, mode?: 'delta' | 'exact') => void;
  removeCartLine: (productId: string) => void;
  setBillingMode: (mode: BillingMode) => void;
  setCustomer: (customer: CustomerInfo | null) => void;
  addAdditionalCharge: (label: string, amountPaise: number) => void;
  removeAdditionalCharge: (chargeId: string) => void;
  setDiscountPaise: (paise: number) => void;
  setPaymentMethod: (method: PaymentMethod) => void;
  clearActiveCart: () => void;

  // Hold & Checkout
  holdActiveCart: (customLabel?: string) => HeldCart | null;
  resumeHeldCart: (holdId: string) => boolean;
  deleteHeldCart: (holdId: string) => void;
  finalizeSale: () => Invoice | null;

  // Invoice updates
  appendInvoiceHistory: (invoiceId: string, action: string, note?: string) => void;

  // Settings
  updateShopProfile: (patch: Partial<ShopProfile>) => void;
  updateScannerSettings: (patch: Partial<ScannerSettings>) => void;
  updatePrinterConfig: (patch: Partial<PrinterConfig>) => void;
  resetDemoFixtures: () => void;
}

const PosContext = createContext<PosContextValue | null>(null);

export const PosProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PersistedState>(() => loadPersistedState());
  const [lastAdded, setLastAdded] = useState<LastAddedEvent | null>(null);

  // Prevents rapid double-taps from creating duplicate invoices
  const checkoutLockRef = useRef<number>(0);

  // Persist every state change immediately to on-device storage
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage quota errors shouldn't crash an active checkout flow
    }
  }, [state]);

  const catalogueById = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of state.products) {
      map.set(p.id, p);
    }
    return map;
  }, [state.products]);

  const cartTotals = useMemo(
    () => calculateCartTotals(state.activeCart, catalogueById),
    [state.activeCart, catalogueById]
  );

  const lookupProductByBarcode = useCallback(
    (rawCode: string): Product | undefined => {
      const normalized = rawCode.trim().toLowerCase();
      if (!normalized) return undefined;
      return state.products.find((p) => {
        if (p.barcode.trim().toLowerCase() === normalized) return true;
        if (p.alternateBarcodes?.some((alt) => alt.trim().toLowerCase() === normalized)) {
          return true;
        }
        return false;
      });
    },
    [state.products]
  );

  const addProduct = useCallback((input: Omit<Product, 'id' | 'updatedAt'>): Product => {
    const created: Product = {
      ...input,
      id: `prod-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      barcode: input.barcode.trim(),
      updatedAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      products: [created, ...prev.products],
    }));
    return created;
  }, []);

  const updateProduct = useCallback((id: string, patch: Partial<Omit<Product, 'id'>>) => {
    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) =>
        p.id === id ? { ...p, ...patch, updatedAt: new Date().toISOString() } : p
      ),
    }));
  }, []);

  const deleteProduct = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      products: prev.products.filter((p) => p.id !== id),
    }));
  }, []);

  const mapBarcodeToProduct = useCallback((productId: string, rawBarcode: string) => {
    const code = rawBarcode.trim();
    if (!code) return;
    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) => {
        if (p.id !== productId) return p;
        const existingAlts = p.alternateBarcodes ?? [];
        if (
          p.barcode.toLowerCase() === code.toLowerCase() ||
          existingAlts.some((a) => a.toLowerCase() === code.toLowerCase())
        ) {
          return p;
        }
        return {
          ...p,
          alternateBarcodes: [...existingAlts, code],
          updatedAt: new Date().toISOString(),
        };
      }),
    }));
  }, []);

  const addProductToCart = useCallback((product: Product, scannedBarcode?: string) => {
    let nextQty = 1;
    setState((prev) => {
      const existingIdx = prev.activeCart.lines.findIndex((l) => l.productId === product.id);
      const nextLines = [...prev.activeCart.lines];
      if (existingIdx >= 0) {
        nextQty = nextLines[existingIdx].quantity + 1;
        nextLines[existingIdx] = {
          ...nextLines[existingIdx],
          quantity: nextQty,
          fallbackName: product.name,
          fallbackPricePaise: product.pricePaise,
          fallbackTaxRateBps: product.taxRateBps,
          fallbackTaxMode: product.taxMode,
          fallbackUnit: product.unit,
          fallbackBarcode: product.barcode,
          fallbackHsnCode: product.hsnCode,
        };
      } else {
        nextQty = 1;
        nextLines.push({
          productId: product.id,
          quantity: 1,
          fallbackName: product.name,
          fallbackPricePaise: product.pricePaise,
          fallbackTaxRateBps: product.taxRateBps,
          fallbackTaxMode: product.taxMode,
          fallbackUnit: product.unit,
          fallbackBarcode: product.barcode,
          fallbackHsnCode: product.hsnCode,
        });
      }
      return {
        ...prev,
        activeCart: {
          ...prev.activeCart,
          lines: nextLines,
          updatedAt: new Date().toISOString(),
        },
      };
    });
    setLastAdded({
      product,
      quantityInCart: nextQty,
      scannedBarcode,
      timestamp: Date.now(),
    });
  }, []);

  const updateLineQuantity = useCallback(
    (productId: string, value: number, mode: 'delta' | 'exact' = 'delta') => {
      setState((prev) => {
        const nextLines = prev.activeCart.lines
          .map((line) => {
            if (line.productId !== productId) return line;
            const nextQty = mode === 'delta' ? line.quantity + value : value;
            return { ...line, quantity: Math.max(0, Math.round(nextQty)) };
          })
          .filter((line) => line.quantity > 0);
        return {
          ...prev,
          activeCart: {
            ...prev.activeCart,
            lines: nextLines,
            updatedAt: new Date().toISOString(),
          },
        };
      });
    },
    []
  );

  const removeCartLine = useCallback((productId: string) => {
    setState((prev) => ({
      ...prev,
      activeCart: {
        ...prev.activeCart,
        lines: prev.activeCart.lines.filter((l) => l.productId !== productId),
        updatedAt: new Date().toISOString(),
      },
    }));
  }, []);

  const setBillingMode = useCallback((billingMode: BillingMode) => {
    setState((prev) => ({
      ...prev,
      activeCart: { ...prev.activeCart, billingMode, updatedAt: new Date().toISOString() },
    }));
  }, []);

  const setCustomer = useCallback((customer: CustomerInfo | null) => {
    setState((prev) => ({
      ...prev,
      activeCart: { ...prev.activeCart, customer, updatedAt: new Date().toISOString() },
    }));
  }, []);

  const addAdditionalCharge = useCallback((label: string, amountPaise: number) => {
    if (amountPaise <= 0) return;
    const charge: AdditionalCharge = {
      id: `chg-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      label: label.trim() || 'Additional charge',
      amountPaise: Math.round(amountPaise),
    };
    setState((prev) => ({
      ...prev,
      activeCart: {
        ...prev.activeCart,
        additionalCharges: [...prev.activeCart.additionalCharges, charge],
        updatedAt: new Date().toISOString(),
      },
    }));
  }, []);

  const removeAdditionalCharge = useCallback((chargeId: string) => {
    setState((prev) => ({
      ...prev,
      activeCart: {
        ...prev.activeCart,
        additionalCharges: prev.activeCart.additionalCharges.filter((c) => c.id !== chargeId),
        updatedAt: new Date().toISOString(),
      },
    }));
  }, []);

  const setDiscountPaise = useCallback((discountPaise: number) => {
    setState((prev) => ({
      ...prev,
      activeCart: {
        ...prev.activeCart,
        discountPaise: Math.max(0, Math.round(discountPaise)),
        updatedAt: new Date().toISOString(),
      },
    }));
  }, []);

  const setPaymentMethod = useCallback((paymentMethod: PaymentMethod) => {
    setState((prev) => ({
      ...prev,
      activeCart: { ...prev.activeCart, paymentMethod, updatedAt: new Date().toISOString() },
    }));
  }, []);

  const clearActiveCart = useCallback(() => {
    setLastAdded(null);
    setState((prev) => ({
      ...prev,
      activeCart: createEmptyCart(),
    }));
  }, []);

  const holdActiveCart = useCallback(
    (customLabel?: string): HeldCart | null => {
      if (state.activeCart.lines.length === 0) return null;
      const totals = calculateCartTotals(state.activeCart, catalogueById);
      const held: HeldCart = {
        id: state.activeCart.resumedFromHoldId || `hold-${Date.now()}`,
        label:
          customLabel?.trim() ||
          state.activeCart.customer?.name ||
          `Held Bill #${state.heldCarts.length + 1}`,
        cart: { ...state.activeCart, updatedAt: new Date().toISOString() },
        heldAt: new Date().toISOString(),
        totalPaise: totals.totalPaise,
        itemCount: totals.totalUnitsCount,
      };
      setLastAdded(null);
      setState((prev) => ({
        ...prev,
        heldCarts: [held, ...prev.heldCarts.filter((h) => h.id !== held.id)],
        activeCart: createEmptyCart(),
      }));
      return held;
    },
    [state.activeCart, state.heldCarts.length, catalogueById]
  );

  const resumeHeldCart = useCallback(
    (holdId: string): boolean => {
      const target = state.heldCarts.find((h) => h.id === holdId);
      if (!target) return false;
      setLastAdded(null);
      setState((prev) => ({
        ...prev,
        activeCart: {
          ...target.cart,
          resumedFromHoldId: target.id,
          updatedAt: new Date().toISOString(),
        },
        heldCarts: prev.heldCarts.filter((h) => h.id !== holdId),
      }));
      return true;
    },
    [state.heldCarts]
  );

  const deleteHeldCart = useCallback((holdId: string) => {
    setState((prev) => ({
      ...prev,
      heldCarts: prev.heldCarts.filter((h) => h.id !== holdId),
    }));
  }, []);

  const finalizeSale = useCallback((): Invoice | null => {
    const nowMs = Date.now();
    // Atomic duplicate-tap guard (blocks accidental double-clicks within 1.2 seconds)
    if (nowMs - checkoutLockRef.current < 1200) {
      return null;
    }
    if (state.activeCart.lines.length === 0) {
      return null;
    }
    checkoutLockRef.current = nowMs;

    const totals = calculateCartTotals(state.activeCart, catalogueById);
    if (totals.items.length === 0) {
      return null;
    }

    const seq = state.shopProfile.nextInvoiceSequence;
    const prefix = (state.shopProfile.invoicePrefix || 'KHZ').toUpperCase();
    const invoiceNumber = `${prefix}-${seq.toString().padStart(4, '0')}`;
    const createdAt = new Date(nowMs).toISOString();

    const invoice: Invoice = {
      id: `inv-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
      invoiceNumber,
      billingMode: state.activeCart.billingMode,
      createdAt,
      operatorName: state.shopProfile.operatorName || 'Operator',
      customer: state.activeCart.customer ? { ...state.activeCart.customer } : null,
      items: totals.items,
      additionalCharges: state.activeCart.additionalCharges.map((c) => ({ ...c })),
      discountPaise: totals.discountPaise,
      taxableSubtotalPaise: totals.taxableSubtotalPaise,
      itemsSubtotalPaise: totals.itemsSubtotalPaise,
      taxBreakdown: totals.taxBreakdown,
      totalTaxPaise: totals.totalTaxPaise,
      allTaxInclusive: totals.allTaxInclusive,
      totalPaise: totals.totalPaise,
      totalItemsCount: totals.totalItemsCount,
      totalUnitsCount: totals.totalUnitsCount,
      paymentMethod: state.activeCart.paymentMethod,
      paymentStatusNote: 'recorded_manually',
      shopSnapshot: {
        appName: state.shopProfile.appName,
        shopName: state.shopProfile.shopName,
        address: state.shopProfile.address,
        phone: state.shopProfile.phone,
        gstin: state.shopProfile.gstin || undefined,
        upiId: state.shopProfile.upiId || undefined,
        upiPayeeName: state.shopProfile.upiPayeeName || state.shopProfile.shopName,
        footerNote: state.shopProfile.footerNote,
      },
      history: [
        {
          id: `hist-${nowMs}`,
          action: 'Invoice created',
          operator: state.shopProfile.operatorName || 'Operator',
          timestamp: createdAt,
          amountPaise: totals.totalPaise,
        },
      ],
    };

    setLastAdded(null);
    setState((prev) => ({
      ...prev,
      invoices: [invoice, ...prev.invoices],
      activeCart: createEmptyCart(),
      heldCarts: prev.activeCart.resumedFromHoldId
        ? prev.heldCarts.filter((h) => h.id !== prev.activeCart.resumedFromHoldId)
        : prev.heldCarts,
      shopProfile: {
        ...prev.shopProfile,
        nextInvoiceSequence: prev.shopProfile.nextInvoiceSequence + 1,
      },
    }));

    return invoice;
  }, [state.activeCart, state.shopProfile, catalogueById]);

  const appendInvoiceHistory = useCallback((invoiceId: string, action: string, note?: string) => {
    const ts = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      invoices: prev.invoices.map((inv) => {
        if (inv.id !== invoiceId) return inv;
        return {
          ...inv,
          history: [
            {
              id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              action,
              operator: prev.shopProfile.operatorName || 'Operator',
              timestamp: ts,
              note,
            },
            ...inv.history,
          ],
        };
      }),
    }));
  }, []);

  const updateShopProfile = useCallback((patch: Partial<ShopProfile>) => {
    setState((prev) => ({
      ...prev,
      shopProfile: { ...prev.shopProfile, ...patch },
    }));
  }, []);

  const updateScannerSettings = useCallback((patch: Partial<ScannerSettings>) => {
    setState((prev) => ({
      ...prev,
      scannerSettings: { ...prev.scannerSettings, ...patch },
    }));
  }, []);

  const updatePrinterConfig = useCallback((patch: Partial<PrinterConfig>) => {
    setState((prev) => ({
      ...prev,
      printerConfig: { ...prev.printerConfig, ...patch },
    }));
  }, []);

  const resetDemoFixtures = useCallback(() => {
    setLastAdded(null);
    const fresh = createInitialState();
    setState(fresh);
  }, []);

  const completeOnboarding = useCallback(() => {
    setState((prev) => ({
      ...prev,
      onboardingCompleted: true,
    }));
  }, []);

  const reopenOnboarding = useCallback(() => {
    setState((prev) => ({
      ...prev,
      onboardingCompleted: false,
    }));
  }, []);

  const clearLastAdded = useCallback(() => setLastAdded(null), []);

  const value = useMemo<PosContextValue>(
    () => ({
      onboardingCompleted: state.onboardingCompleted,
      completeOnboarding,
      reopenOnboarding,
      products: state.products,
      catalogueById,
      activeCart: state.activeCart,
      cartTotals,
      heldCarts: state.heldCarts,
      invoices: state.invoices,
      shopProfile: state.shopProfile,
      scannerSettings: state.scannerSettings,
      printerConfig: state.printerConfig,
      lastAdded,
      clearLastAdded,
      lookupProductByBarcode,
      addProduct,
      updateProduct,
      deleteProduct,
      mapBarcodeToProduct,
      addProductToCart,
      updateLineQuantity,
      removeCartLine,
      setBillingMode,
      setCustomer,
      addAdditionalCharge,
      removeAdditionalCharge,
      setDiscountPaise,
      setPaymentMethod,
      clearActiveCart,
      holdActiveCart,
      resumeHeldCart,
      deleteHeldCart,
      finalizeSale,
      appendInvoiceHistory,
      updateShopProfile,
      updateScannerSettings,
      updatePrinterConfig,
      resetDemoFixtures,
    }),
    [
      state,
      completeOnboarding,
      reopenOnboarding,
      catalogueById,
      cartTotals,
      lastAdded,
      clearLastAdded,
      lookupProductByBarcode,
      addProduct,
      updateProduct,
      deleteProduct,
      mapBarcodeToProduct,
      addProductToCart,
      updateLineQuantity,
      removeCartLine,
      setBillingMode,
      setCustomer,
      addAdditionalCharge,
      removeAdditionalCharge,
      setDiscountPaise,
      setPaymentMethod,
      clearActiveCart,
      holdActiveCart,
      resumeHeldCart,
      deleteHeldCart,
      finalizeSale,
      appendInvoiceHistory,
      updateShopProfile,
      updateScannerSettings,
      updatePrinterConfig,
      resetDemoFixtures,
    ]
  );

  return <PosContext.Provider value={value}>{children}</PosContext.Provider>;
};

export function usePos(): PosContextValue {
  const ctx = useContext(PosContext);
  if (!ctx) throw new Error('usePos must be used within PosProvider');
  return ctx;
}
