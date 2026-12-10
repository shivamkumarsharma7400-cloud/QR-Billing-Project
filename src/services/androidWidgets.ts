import { Capacitor, registerPlugin } from '@capacitor/core';
import type { PluginListenerHandle } from '@capacitor/core';
import { Invoice } from '../types/pos';
import { formatINR } from '../utils/money';

export type WidgetKind = 'sales' | 'scan';

interface KartPosWidgetNativePlugin {
  updateTodaySales(options: {
    totalText: string;
    cashText: string;
    upiText: string;
    billsCount: number;
    dateKey: string;
  }): Promise<{ ok: boolean }>;
  pinWidget(options: { type: WidgetKind }): Promise<{
    ok: boolean;
    supported: boolean;
    message?: string;
  }>;
  getLaunchScreen(): Promise<{ screen: string | null }>;
  addListener(
    eventName: 'widgetRoute',
    listenerFunc: (data: { screen?: string }) => void
  ): Promise<PluginListenerHandle>;
}

const KartPosWidget = registerPlugin<KartPosWidgetNativePlugin>('KartPosWidget');

function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeTodayWidgetSales(invoices: Invoice[]) {
  const todayStr = new Date().toDateString();
  let totalPaise = 0;
  let cashPaise = 0;
  let upiPaise = 0;
  let billsCount = 0;

  for (const inv of invoices) {
    if (new Date(inv.createdAt).toDateString() === todayStr) {
      totalPaise += inv.totalPaise;
      billsCount += 1;
      if (inv.paymentMethod === 'cash') {
        cashPaise += inv.totalPaise;
      } else if (inv.paymentMethod === 'upi_qr') {
        upiPaise += inv.totalPaise;
      }
    }
  }

  return {
    totalPaise,
    cashPaise,
    upiPaise,
    billsCount,
    totalText: formatINR(totalPaise),
    cashText: formatINR(cashPaise),
    upiText: formatINR(upiPaise),
    dateKey: getLocalDateKey(),
  };
}

/**
 * Pushes live Today's Total, Cash, and UPI sales to the native Android Home Screen widget.
 * Safe no-op when running in a standard web browser.
 */
export async function syncTodaySalesWidget(invoices: Invoice[]): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const stats = computeTodayWidgetSales(invoices);
    await KartPosWidget.updateTodaySales({
      totalText: stats.totalText,
      cashText: stats.cashText,
      upiText: stats.upiText,
      billsCount: stats.billsCount,
      dateKey: stats.dateKey,
    });
  } catch {
    // Ignore if plugin unavailable
  }
}

/**
 * Prompts Android (API 26+) to pin the selected KartPOS widget directly onto the phone's home screen.
 */
export async function requestPinAndroidWidget(type: WidgetKind): Promise<{
  ok: boolean;
  message: string;
}> {
  if (!Capacitor.isNativePlatform()) {
    return {
      ok: false,
      message:
        'Home screen widgets work inside the installed Android APK. Install the APK, then tap Add or long-press your home screen → Widgets → KartPOS.',
    };
  }
  try {
    const res = await KartPosWidget.pinWidget({ type });
    if (res.ok) {
      return {
        ok: true,
        message:
          res.message ||
          'Widget pin request sent! Confirm on your Android home screen prompt (or long-press home screen → Widgets → KartPOS).',
      };
    }
    return {
      ok: false,
      message:
        res.message ||
        'Your launcher requires adding widgets manually: long-press your home screen → Widgets → KartPOS.',
    };
  } catch {
    return {
      ok: false,
      message:
        'Could not auto-pin on this launcher. Long-press your Android home screen → Widgets → KartPOS.',
    };
  }
}

/**
 * Listens for Android home-screen widget taps ("scan" or "home") both on cold launch
 * and when resuming KartPOS from the background.
 */
export function subscribeWidgetNavigation(
  onNavigate: (target: 'scan' | 'home') => void
): () => void {
  if (!Capacitor.isNativePlatform()) return () => {};

  let handle: PluginListenerHandle | null = null;
  let cancelled = false;

  const routeIfValid = (screen?: string | null) => {
    if (cancelled) return;
    if (screen === 'scan' || screen === 'home') {
      onNavigate(screen);
    }
  };

  KartPosWidget.getLaunchScreen()
    .then((res) => routeIfValid(res?.screen))
    .catch(() => {});

  KartPosWidget.addListener('widgetRoute', (data) => {
    routeIfValid(data?.screen);
  })
    .then((h) => {
      if (cancelled) {
        h.remove().catch(() => {});
      } else {
        handle = h;
      }
    })
    .catch(() => {});

  return () => {
    cancelled = true;
    if (handle) {
      handle.remove().catch(() => {});
    }
  };
}
