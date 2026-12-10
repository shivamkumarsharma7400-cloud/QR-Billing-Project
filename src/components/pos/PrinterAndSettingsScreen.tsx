import React, { useState } from 'react';
import {
  Bluetooth,
  CheckCircle2,
  ChevronLeft,
  Printer,
  RotateCcw,
  ScanBarcode,
  Store,
  Usb,
} from 'lucide-react';
import { usePos } from '../../store/posStore';
import { PaperWidthMm, PrinterAdapterKind } from '../../types/pos';
import {
  detectPrinterCapabilities,
  disconnectHardwarePrinters,
  getActiveHardwareConnectionLabel,
  isValidUpiId,
  pairBluetoothPrinter,
  pairSerialPrinter,
  printInvoiceWithAdapter,
} from '../../services/printerAdapter';

interface PrinterAndSettingsScreenProps {
  initialSection: 'printer' | 'shop' | 'scanner';
  onBack: () => void;
}

export const PrinterAndSettingsScreen: React.FC<PrinterAndSettingsScreenProps> = ({
  initialSection,
  onBack,
}) => {
  const {
    shopProfile,
    scannerSettings,
    printerConfig,
    invoices,
    updateShopProfile,
    updateScannerSettings,
    updatePrinterConfig,
    resetDemoFixtures,
    reopenOnboarding,
  } = usePos();

  const [section, setSection] = useState<'printer' | 'shop' | 'scanner'>(initialSection);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState(false);

  const caps = detectPrinterCapabilities();
  const activeConn = getActiveHardwareConnectionLabel();

  const handlePairBluetooth = async () => {
    setStatusMsg('Opening Bluetooth printer picker…');
    const res = await pairBluetoothPrinter();
    setStatusMsg(res.message);
    if (res.ok) {
      updatePrinterConfig({
        adapterKind: 'bluetooth',
        deviceName: res.deviceName || 'BLE Thermal Printer',
      });
    }
  };

  const handlePairSerial = async () => {
    setStatusMsg('Opening Serial port picker…');
    const res = await pairSerialPrinter();
    setStatusMsg(res.message);
    if (res.ok) {
      updatePrinterConfig({
        adapterKind: 'serial',
        deviceName: res.deviceName || 'Serial ESC/POS Printer',
      });
    }
  };

  const handleTestPrint = async () => {
    const sample = invoices[0];
    if (!sample) {
      setStatusMsg('Record at least one invoice before running a test print.');
      return;
    }
    const res = await printInvoiceWithAdapter(sample, printerConfig);
    setStatusMsg(res.message);
  };

  const triggerSavedFeedback = () => {
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 1800);
  };

  return (
    <div className="flex flex-col h-full w-full bg-white overflow-hidden">
      <header className="shrink-0 pt-safe bg-white border-b border-[#ECEEF5] px-3 h-[54px] flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[40px] min-w-[36px] -ml-1 flex items-center justify-center text-[#20212B]"
            aria-label="Back"
          >
            <ChevronLeft className="w-[22px] h-[22px]" strokeWidth={2} />
          </button>
          <h1 className="text-[17px] font-semibold text-[#20212B] truncate">Settings</h1>
        </div>
        {savedToast && (
          <span className="text-[12px] font-medium text-[#15803D] flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Saved
          </span>
        )}
      </header>

      {/* Section Tabs */}
      <div className="px-4 py-2.5 border-b border-[#ECEEF5]">
        <div className="grid grid-cols-3 p-[3px] rounded-[10px] bg-[#F3F4FA]">
          <button
            type="button"
            onClick={() => setSection('printer')}
            className={`h-[32px] rounded-[8px] text-[12.5px] font-medium flex items-center justify-center gap-1 transition-all ${
              section === 'printer'
                ? 'bg-white text-[#20212B] shadow-[0_1px_2px_rgba(16,18,35,0.08)]'
                : 'text-[#8C8D9D]'
            }`}
          >
            <Printer className="w-3.5 h-3.5" />
            Printer
          </button>
          <button
            type="button"
            onClick={() => setSection('shop')}
            className={`h-[32px] rounded-[8px] text-[12.5px] font-medium flex items-center justify-center gap-1 transition-all ${
              section === 'shop'
                ? 'bg-white text-[#20212B] shadow-[0_1px_2px_rgba(16,18,35,0.08)]'
                : 'text-[#8C8D9D]'
            }`}
          >
            <Store className="w-3.5 h-3.5" />
            Shop
          </button>
          <button
            type="button"
            onClick={() => setSection('scanner')}
            className={`h-[32px] rounded-[8px] text-[12.5px] font-medium flex items-center justify-center gap-1 transition-all ${
              section === 'scanner'
                ? 'bg-white text-[#20212B] shadow-[0_1px_2px_rgba(16,18,35,0.08)]'
                : 'text-[#8C8D9D]'
            }`}
          >
            <ScanBarcode className="w-3.5 h-3.5" />
            Scanner
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5 pb-12">
        {/* PRINTER SETTINGS */}
        {section === 'printer' && (
          <>
            <div>
              <p className="text-[12.5px] font-semibold text-[#20212B] mb-2">
                Thermal paper width
              </p>
              <div className="grid grid-cols-2 gap-2">
                {([58, 80] as PaperWidthMm[]).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => {
                      updatePrinterConfig({ paperWidthMm: w });
                      triggerSavedFeedback();
                    }}
                    className={`h-11 rounded-[10px] text-[13.5px] font-semibold border transition-colors ${
                      printerConfig.paperWidthMm === w
                        ? 'bg-[#3546FF] text-white border-[#3546FF]'
                        : 'bg-[#F7F7FC] text-[#20212B] border-[#ECEEF5]'
                    }`}
                  >
                    {w}mm ({w === 58 ? '32 cols' : '48 cols'})
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-[12.5px] font-semibold text-[#20212B] mb-2">
                Printer adapter
              </p>
              <div className="space-y-2">
                {(
                  [
                    {
                      id: 'browser_print',
                      title: 'System / Android Print Service',
                      desc: 'Works with installed Bluetooth/USB/Wi-Fi thermal print plugins and browser print preview.',
                      available: caps.browserPrintAvailable,
                    },
                    {
                      id: 'bluetooth',
                      title: 'Bluetooth BLE ESC/POS',
                      desc: caps.bluetoothAvailable
                        ? 'Direct ESC/POS over Web Bluetooth GATT (verify on target printer).'
                        : 'Web Bluetooth unavailable in this browser.',
                      available: caps.bluetoothAvailable,
                    },
                    {
                      id: 'serial',
                      title: 'USB / Serial ESC/POS',
                      desc: caps.serialAvailable
                        ? 'Direct ESC/POS over Web Serial (9600 baud).'
                        : 'Web Serial unavailable in this browser.',
                      available: caps.serialAvailable,
                    },
                  ] as Array<{
                    id: PrinterAdapterKind;
                    title: string;
                    desc: string;
                    available: boolean;
                  }>
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      updatePrinterConfig({ adapterKind: item.id });
                      triggerSavedFeedback();
                    }}
                    className={`w-full p-3 rounded-[12px] border text-left transition-colors ${
                      printerConfig.adapterKind === item.id
                        ? 'border-[#3546FF] bg-[#F7F7FC]'
                        : 'border-[#ECEEF5] bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13.5px] font-semibold text-[#20212B]">
                        {item.title}
                      </span>
                      <span className="text-[11px] font-medium text-[#8C8D9D]">
                        {printerConfig.adapterKind === item.id
                          ? 'Selected'
                          : item.available
                          ? 'Available'
                          : 'Unsupported'}
                      </span>
                    </div>
                    <p className="text-[12px] text-[#8C8D9D] mt-0.5 leading-snug">{item.desc}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Hardware Discovery Controls */}
            <div className="p-3.5 rounded-[12px] bg-[#F7F7FC] space-y-2.5">
              <div className="flex items-center justify-between text-[12.5px]">
                <span className="font-medium text-[#20212B]">Hardware connection</span>
                <span className="text-[#8C8D9D]">{activeConn || 'Not paired'}</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handlePairBluetooth}
                  className="h-9 px-3 rounded-[9px] bg-white border border-[#DCE0EC] text-[12.5px] font-medium text-[#20212B] flex items-center justify-center gap-1.5 hover:border-[#3546FF]"
                >
                  <Bluetooth className="w-3.5 h-3.5 text-[#3546FF]" />
                  Pair BLE
                </button>
                <button
                  type="button"
                  onClick={handlePairSerial}
                  className="h-9 px-3 rounded-[9px] bg-white border border-[#DCE0EC] text-[12.5px] font-medium text-[#20212B] flex items-center justify-center gap-1.5 hover:border-[#3546FF]"
                >
                  <Usb className="w-3.5 h-3.5 text-[#3546FF]" />
                  Connect Serial
                </button>
              </div>
              {activeConn && (
                <button
                  type="button"
                  onClick={() => {
                    disconnectHardwarePrinters();
                    updatePrinterConfig({ deviceName: null });
                    setStatusMsg('Disconnected hardware printer session.');
                  }}
                  className="text-[12px] font-medium text-[#E11D48]"
                >
                  Disconnect printer
                </button>
              )}
            </div>

            <div className="space-y-2.5">
              <label className="flex items-center justify-between py-1">
                <span className="text-[13.5px] text-[#20212B]">Send ESC/POS auto-cut command</span>
                <input
                  type="checkbox"
                  checked={printerConfig.autoCut}
                  onChange={(e) => updatePrinterConfig({ autoCut: e.target.checked })}
                  className="w-4 h-4 accent-[#3546FF]"
                />
              </label>
              <label className="flex items-center justify-between py-1">
                <span className="text-[13.5px] text-[#20212B]">
                  Include UPI QR when merchant VPA is set
                </span>
                <input
                  type="checkbox"
                  checked={printerConfig.showQrWhenConfigured}
                  onChange={(e) =>
                    updatePrinterConfig({ showQrWhenConfigured: e.target.checked })
                  }
                  className="w-4 h-4 accent-[#3546FF]"
                />
              </label>
            </div>

            {statusMsg && (
              <div className="p-3 rounded-[10px] bg-[#F7F7FC] border border-[#ECEEF5] text-[12.5px] text-[#20212B] leading-snug">
                {statusMsg}
              </div>
            )}

            <button
              type="button"
              onClick={handleTestPrint}
              className="w-full h-11 rounded-full bg-[#3546FF] hover:bg-[#2838EB] text-white text-[14px] font-semibold flex items-center justify-center gap-2"
            >
              <Printer className="w-4 h-4" />
              Run test print ({printerConfig.paperWidthMm}mm)
            </button>
          </>
        )}

        {/* SHOP PROFILE SETTINGS */}
        {section === 'shop' && (
          <div className="space-y-3">
            <div>
              <label className="block text-[12px] font-medium text-[#8C8D9D] mb-1">
                Configurable app name
              </label>
              <input
                type="text"
                value={shopProfile.appName}
                onChange={(e) => {
                  updateShopProfile({ appName: e.target.value });
                  triggerSavedFeedback();
                }}
                className="w-full h-10 px-3 rounded-[10px] border border-[#DCE0EC] text-[13.5px] focus:outline-none focus:border-[#3546FF]"
              />
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[#8C8D9D] mb-1">
                Shop name (printed on receipts)
              </label>
              <input
                type="text"
                value={shopProfile.shopName}
                onChange={(e) => {
                  updateShopProfile({ shopName: e.target.value });
                  triggerSavedFeedback();
                }}
                className="w-full h-10 px-3 rounded-[10px] border border-[#DCE0EC] text-[13.5px] focus:outline-none focus:border-[#3546FF]"
              />
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[#8C8D9D] mb-1">Address</label>
              <textarea
                rows={2}
                value={shopProfile.address}
                onChange={(e) => {
                  updateShopProfile({ address: e.target.value });
                  triggerSavedFeedback();
                }}
                className="w-full p-2.5 rounded-[10px] border border-[#DCE0EC] text-[13px] focus:outline-none focus:border-[#3546FF]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[12px] font-medium text-[#8C8D9D] mb-1">Phone</label>
                <input
                  type="tel"
                  value={shopProfile.phone}
                  onChange={(e) => {
                    updateShopProfile({ phone: e.target.value });
                    triggerSavedFeedback();
                  }}
                  className="w-full h-10 px-3 rounded-[10px] border border-[#DCE0EC] text-[13px] focus:outline-none focus:border-[#3546FF]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#8C8D9D] mb-1">
                  Operator name
                </label>
                <input
                  type="text"
                  value={shopProfile.operatorName}
                  onChange={(e) => {
                    updateShopProfile({ operatorName: e.target.value });
                    triggerSavedFeedback();
                  }}
                  className="w-full h-10 px-3 rounded-[10px] border border-[#DCE0EC] text-[13px] focus:outline-none focus:border-[#3546FF]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[12px] font-medium text-[#8C8D9D] mb-1">
                  GSTIN (optional)
                </label>
                <input
                  type="text"
                  value={shopProfile.gstin}
                  onChange={(e) => {
                    updateShopProfile({ gstin: e.target.value.toUpperCase() });
                    triggerSavedFeedback();
                  }}
                  className="w-full h-10 px-3 rounded-[10px] border border-[#DCE0EC] text-[13px] font-mono uppercase focus:outline-none focus:border-[#3546FF]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#8C8D9D] mb-1">
                  Invoice prefix
                </label>
                <input
                  type="text"
                  maxLength={6}
                  value={shopProfile.invoicePrefix}
                  onChange={(e) => {
                    updateShopProfile({ invoicePrefix: e.target.value.toUpperCase() });
                    triggerSavedFeedback();
                  }}
                  className="w-full h-10 px-3 rounded-[10px] border border-[#DCE0EC] text-[13px] font-mono uppercase focus:outline-none focus:border-[#3546FF]"
                />
              </div>
            </div>

            {/* Merchant UPI Configuration for real Payment QR */}
            <div className="p-3.5 rounded-[12px] bg-[#F7F7FC] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[12.5px] font-semibold text-[#20212B]">
                  Merchant UPI ID (for receipt QR)
                </label>
                <span
                  className={`text-[11px] font-medium ${
                    isValidUpiId(shopProfile.upiId) ? 'text-[#15803D]' : 'text-[#8C8D9D]'
                  }`}
                >
                  {isValidUpiId(shopProfile.upiId) ? 'QR enabled' : 'Not configured'}
                </span>
              </div>
              <input
                type="text"
                value={shopProfile.upiId}
                onChange={(e) => {
                  updateShopProfile({ upiId: e.target.value });
                  triggerSavedFeedback();
                }}
                placeholder="e.g. yourshop@okhdfcbank"
                className="w-full h-10 px-3 rounded-[10px] bg-white border border-[#DCE0EC] text-[13px] font-mono focus:outline-none focus:border-[#3546FF]"
              />
              <p className="text-[11.5px] text-[#8C8D9D] leading-snug">
                A payment QR is printed only when a valid UPI ID is configured. Scanning a QR
                does not automatically verify bank settlement.
              </p>
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[#8C8D9D] mb-1">
                Receipt footer message
              </label>
              <input
                type="text"
                value={shopProfile.footerNote}
                onChange={(e) => {
                  updateShopProfile({ footerNote: e.target.value });
                  triggerSavedFeedback();
                }}
                className="w-full h-10 px-3 rounded-[10px] border border-[#DCE0EC] text-[13.5px] focus:outline-none focus:border-[#3546FF]"
              />
            </div>
          </div>
        )}

        {/* SCANNER SETTINGS */}
        {section === 'scanner' && (
          <div className="space-y-4">
            <label className="flex items-center justify-between py-1">
              <div>
                <p className="text-[13.5px] font-medium text-[#20212B]">Audible scan beep</p>
                <p className="text-[12px] text-[#8C8D9D]">
                  Plays a short confirmation tone when a barcode is recognized
                </p>
              </div>
              <input
                type="checkbox"
                checked={scannerSettings.soundEnabled}
                onChange={(e) => updateScannerSettings({ soundEnabled: e.target.checked })}
                className="w-4 h-4 accent-[#3546FF]"
              />
            </label>

            <label className="flex items-center justify-between py-1">
              <div>
                <p className="text-[13.5px] font-medium text-[#20212B]">Haptic vibration</p>
                <p className="text-[12px] text-[#8C8D9D]">
                  Brief pulse on supported Android devices
                </p>
              </div>
              <input
                type="checkbox"
                checked={scannerSettings.hapticEnabled}
                onChange={(e) => updateScannerSettings({ hapticEnabled: e.target.checked })}
                className="w-4 h-4 accent-[#3546FF]"
              />
            </label>

            <div>
              <p className="text-[13px] font-medium text-[#20212B] mb-1.5">
                Same-barcode rescan delay ({(scannerSettings.duplicateCooldownMs / 1000).toFixed(1)}s)
              </p>
              <input
                type="range"
                min={900}
                max={3000}
                step={200}
                value={scannerSettings.duplicateCooldownMs}
                onChange={(e) =>
                  updateScannerSettings({ duplicateCooldownMs: Number(e.target.value) })
                }
                className="w-full accent-[#3546FF]"
              />
              <p className="text-[11.5px] text-[#8C8D9D] mt-1">
                Prevents duplicate additions while a package stays in camera view; move away
                briefly to scan a second unit.
              </p>
            </div>

            <div className="pt-4 border-t border-[#ECEEF5] space-y-2.5">
              <button
                type="button"
                onClick={reopenOnboarding}
                className="w-full h-10 rounded-full bg-[#F3F4FA] text-[#20212B] text-[13px] font-medium hover:bg-[#ECECFA] transition-colors"
              >
                Replay first-time guide
              </button>
              <button
                type="button"
                onClick={() => {
                  resetDemoFixtures();
                  setStatusMsg('Bills cleared, demo catalogue restored, and guide reset.');
                }}
                className="w-full h-10 rounded-full border border-[#DCE0EC] text-[13px] font-medium text-[#20212B] flex items-center justify-center gap-1.5 hover:bg-[#F7F7FC]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset app data &amp; clear all bills
              </button>
              {statusMsg && (
                <p className="text-[12px] text-[#15803D] text-center mt-2">{statusMsg}</p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
