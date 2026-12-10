import React, { useEffect, useState } from 'react';
import { HelpCircle } from 'lucide-react';
import { PosProvider, usePos } from './store/posStore';
import { AppScreen, Invoice } from './types/pos';
import { subscribeWidgetNavigation } from './services/androidWidgets';
import { ScannerScreen } from './components/pos/ScannerScreen';
import { CartScreen } from './components/pos/CartScreen';
import { InvoiceDetailScreen } from './components/pos/InvoiceDetailScreen';
import { HomeScreen } from './components/pos/HomeScreen';
import { CatalogueScreen } from './components/pos/CatalogueScreen';
import { CustomersScreen } from './components/pos/CustomersScreen';
import { HistoryAndHeldScreen } from './components/pos/HistoryAndHeldScreen';
import {
  PrinterAndSettingsScreen,
  SettingsSection,
} from './components/pos/PrinterAndSettingsScreen';
import { DesktopCompanionPanel } from './components/pos/DesktopCompanionPanel';
import { OnboardingGuide } from './components/pos/OnboardingGuide';
import { AppLogo } from './components/pos/AppLogo';

const PosAppWorkspace: React.FC = () => {
  const {
    invoices,
    shopProfile,
    onboardingCompleted,
    completeOnboarding,
    reopenOnboarding,
  } = usePos();

  const [screen, setScreen] = useState<AppScreen>('scan');
  const [activeInvoiceId, setActiveInvoiceId] = useState<string | null>(null);
  const [settingsTab, setSettingsTab] = useState<SettingsSection>('cloud');
  const [barcodeSignal, setBarcodeSignal] = useState<{ code: string; nonce: number } | null>(null);

  // Route directly to Scan or Home when user taps a KartPOS Android Home Screen Widget
  useEffect(() => {
    return subscribeWidgetNavigation((target) => {
      setScreen(target);
    });
  }, []);

  const activeInvoice: Invoice | null =
    (activeInvoiceId ? invoices.find((i) => i.id === activeInvoiceId) : null) ??
    invoices[0] ??
    null;

  const openInvoice = (invoice: Invoice) => {
    setActiveInvoiceId(invoice.id);
    setScreen('invoice');
  };

  const openCloudSync = () => {
    setSettingsTab('cloud');
    setScreen('settings');
  };

  const handleTriggerTestBarcode = (code: string) => {
    if (screen !== 'scan') {
      setScreen('scan');
    }
    setBarcodeSignal({ code, nonce: Date.now() });
  };

  const renderMobileScreen = () => {
    switch (screen) {
      case 'scan':
        return (
          <ScannerScreen
            onBack={() => setScreen('home')}
            onOpenCart={() => setScreen('cart')}
            externalBarcodeSignal={barcodeSignal}
          />
        );
      case 'cart':
        return (
          <CartScreen
            onBack={() => setScreen('scan')}
            onOpenScanner={() => setScreen('scan')}
            onOpenCatalogue={() => setScreen('catalogue')}
            onSaleFinalized={(inv) => openInvoice(inv)}
            onCartHeld={() => setScreen('held')}
          />
        );
      case 'invoice':
        return activeInvoice ? (
          <InvoiceDetailScreen
            invoice={activeInvoice}
            onBack={() => setScreen('home')}
            onOpenPrinterSettings={() => {
              setSettingsTab('printer');
              setScreen('printer');
            }}
            onOpenShopSettings={() => {
              setSettingsTab('shop');
              setScreen('settings');
            }}
          />
        ) : (
          <HistoryAndHeldScreen
            initialTab="history"
            onBack={() => setScreen('home')}
            onOpenInvoice={openInvoice}
            onResumedCart={() => setScreen('cart')}
          />
        );
      case 'catalogue':
        return (
          <CatalogueScreen
            onBack={() => setScreen('home')}
            onOpenCart={() => setScreen('cart')}
            onOpenCloudSync={openCloudSync}
          />
        );
      case 'customers':
        return (
          <CustomersScreen
            onBack={() => setScreen('home')}
            onOpenCloudSync={openCloudSync}
          />
        );
      case 'history':
        return (
          <HistoryAndHeldScreen
            initialTab="history"
            onBack={() => setScreen('home')}
            onOpenInvoice={openInvoice}
            onResumedCart={() => setScreen('cart')}
          />
        );
      case 'held':
        return (
          <HistoryAndHeldScreen
            initialTab="held"
            onBack={() => setScreen('home')}
            onOpenInvoice={openInvoice}
            onResumedCart={() => setScreen('cart')}
          />
        );
      case 'printer':
        return (
          <PrinterAndSettingsScreen
            initialSection="printer"
            onBack={() => setScreen('home')}
          />
        );
      case 'settings':
        return (
          <PrinterAndSettingsScreen
            initialSection={settingsTab}
            onBack={() => setScreen('home')}
          />
        );
      case 'home':
      default:
        return (
          <HomeScreen
            onNavigate={(next) => {
              if (next === 'settings') setSettingsTab('shop');
              if (next === 'printer') setSettingsTab('printer');
              setScreen(next);
            }}
            onOpenInvoice={openInvoice}
            onOpenGuide={reopenOnboarding}
            onOpenCloudSync={openCloudSync}
          />
        );
    }
  };

  return (
    <div className="h-[100dvh] w-full bg-white lg:bg-[#F5F6FA] flex flex-col overflow-hidden">
      {/* Desktop-only minimal workbench header (hidden on mobile so mobile is 100% full-bleed POS) */}
      <div className="hidden lg:flex shrink-0 h-[52px] bg-white border-b border-[#ECEEF5] px-6 items-center justify-between gap-6">
        <div className="flex items-center gap-2.5">
          <AppLogo size={28} />
          <span className="text-[15px] font-bold tracking-[-0.015em] text-[#20212B]">
            {shopProfile.appName}
          </span>
        </div>

        {/* Quick screen jump links for fast desktop inspection */}
        <nav className="flex items-center gap-5 text-[13px] font-medium text-[#5D5E6E]">
          {(
            [
              { id: 'scan', label: 'Scan' },
              { id: 'cart', label: 'Cart' },
              { id: 'history', label: 'Invoices' },
              { id: 'home', label: 'Today' },
              { id: 'catalogue', label: 'Products' },
              { id: 'customers', label: 'Customers' },
              { id: 'settings', label: 'Cloud Sheet' },
            ] as Array<{ id: AppScreen; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === 'settings') setSettingsTab('cloud');
                setScreen(item.id);
              }}
              className={`py-1 transition-colors whitespace-nowrap ${
                screen === item.id || (item.id === 'history' && screen === 'invoice')
                  ? 'text-[#3546FF] font-semibold'
                  : 'hover:text-[#20212B]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Replay Quick Start Guide */}
        <button
          type="button"
          onClick={reopenOnboarding}
          className="h-8 px-3.5 rounded-full bg-[#F3F4FA] hover:bg-[#ECECFA] text-[#20212B] text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
        >
          <HelpCircle className="w-3.5 h-3.5 text-[#3546FF]" />
          Guide
        </button>
      </div>

      {/* Main Content Area: Full-bleed mobile on phones; clean straight-on POS + Companion Workbench on desktop */}
      <main className="flex-1 min-h-0 flex lg:items-stretch lg:justify-center lg:gap-6 lg:p-5 overflow-hidden">
        {/* Straight-on Mobile POS Interface (NO fake phone bezel, NO camera perspective) */}
        <div className="w-full h-full lg:w-[404px] lg:max-h-[820px] lg:my-auto bg-white lg:rounded-[20px] lg:border lg:border-[#E2E5F0] lg:shadow-[0_14px_38px_-18px_rgba(24,25,48,0.16)] overflow-hidden shrink-0 flex flex-col">
          {renderMobileScreen()}
        </div>

        {/* Desktop Companion Panel (Test Barcodes + Live Thermal Receipt Preview) */}
        <DesktopCompanionPanel
          activeInvoice={screen === 'invoice' ? activeInvoice : invoices[0] ?? null}
          onTriggerTestBarcode={handleTriggerTestBarcode}
          onOpenShopSettings={() => {
            setSettingsTab('shop');
            setScreen('settings');
          }}
        />
      </main>

      {/* First-Time Quick Start Guide */}
      <OnboardingGuide
        open={!onboardingCompleted}
        onFinish={(goTo) => {
          completeOnboarding();
          if (goTo === 'cloud') {
            setSettingsTab('cloud');
            setScreen('settings');
          } else if (goTo === 'settings') {
            setSettingsTab('printer');
            setScreen('printer');
          } else {
            setScreen('scan');
          }
        }}
      />
    </div>
  );
};

export default function App() {
  return (
    <PosProvider>
      <PosAppWorkspace />
    </PosProvider>
  );
}
