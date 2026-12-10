import React, { useEffect, useState } from 'react';
import {
  Bluetooth,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Cloud,
  CloudDownload,
  CloudUpload,
  Copy,
  Download,
  LayoutGrid,
  Link2,
  Plus,
  Printer,
  RotateCcw,
  ScanBarcode,
  Store,
  Usb,
  Volume2,
} from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { AppLogo } from './AppLogo';
import {
  computeTodayWidgetSales,
  requestPinAndroidWidget,
  WidgetKind,
} from '../../services/androidWidgets';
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
import {
  GOOGLE_APPS_SCRIPT_TEMPLATE,
  pullFromGoogleSheet,
  pushAllToGoogleSheet,
  testGoogleSheetConnection,
} from '../../services/googleSheetsSync';
import { triggerScanFeedback } from '../../services/feedback';
import { formatInvoiceTimestamp } from '../../utils/money';

export type SettingsSection = 'cloud' | 'printer' | 'shop' | 'scanner';

interface PrinterAndSettingsScreenProps {
  initialSection: SettingsSection;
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
    googleSheets,
    products,
    customers,
    invoices,
    updateShopProfile,
    updateScannerSettings,
    updatePrinterConfig,
    updateGoogleSheetsConfig,
    applyCloudRestore,
    resetDemoFixtures,
    reopenOnboarding,
  } = usePos();

  const [section, setSection] = useState<SettingsSection>(initialSection);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState(false);

  // Google Sheet Cloud Sync state
  const [sheetUrlInput, setSheetUrlInput] = useState(googleSheets.webAppUrl);
  const [scriptCopied, setScriptCopied] = useState(false);
  const [showScriptCode, setShowScriptCode] = useState(false);
  const [cloudBusy, setCloudBusy] = useState<'connect' | 'push' | 'pull' | null>(null);
  const [cloudStatus, setCloudStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [widgetNotice, setWidgetNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [pinningWidget, setPinningWidget] = useState<WidgetKind | null>(null);

  const todayWidgetStats = computeTodayWidgetSales(invoices);

  const handlePinWidget = async (type: WidgetKind) => {
    setPinningWidget(type);
    setWidgetNotice(null);
    const res = await requestPinAndroidWidget(type);
    setPinningWidget(null);
    setWidgetNotice({ ok: res.ok, text: res.message });
  };

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    setSheetUrlInput(googleSheets.webAppUrl);
  }, [googleSheets.webAppUrl]);

  const caps = detectPrinterCapabilities();
  const activeConn = getActiveHardwareConnectionLabel();

  const handleCopyScript = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_TEMPLATE);
      } else {
        throw new Error('fallback');
      }
    } catch {
      const ta = document.createElement('textarea');
      ta.value = GOOGLE_APPS_SCRIPT_TEMPLATE;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
      } catch {
        // Ignore
      }
      document.body.removeChild(ta);
    }
    setScriptCopied(true);
    window.setTimeout(() => setScriptCopied(false), 2400);
  };

  const handleTestAndConnectSheet = async () => {
    setCloudBusy('connect');
    setCloudStatus(null);
    const cleanUrl = sheetUrlInput.trim();
    const res = await testGoogleSheetConnection(cleanUrl);
    setCloudBusy(null);
    if (res.ok) {
      updateGoogleSheetsConfig({
        webAppUrl: cleanUrl,
        connected: true,
        sheetTitle: res.sheetTitle || 'Google Sheet',
        lastSyncedAt: new Date().toISOString(),
      });
      setCloudStatus({ ok: true, text: res.message });
    } else {
      updateGoogleSheetsConfig({
        webAppUrl: cleanUrl,
        connected: false,
      });
      setCloudStatus({ ok: false, text: res.message });
    }
  };

  const handlePushBackup = async () => {
    const targetUrl = sheetUrlInput.trim() || googleSheets.webAppUrl;
    setCloudBusy('push');
    setCloudStatus(null);
    const res = await pushAllToGoogleSheet(targetUrl, {
      products,
      customers,
      invoices,
      shopProfile,
      printerConfig,
    });
    setCloudBusy(null);
    if (res.ok) {
      updateGoogleSheetsConfig({
        webAppUrl: targetUrl,
        connected: true,
        sheetTitle: res.sheetTitle || googleSheets.sheetTitle,
        lastSyncedAt: new Date().toISOString(),
      });
      setCloudStatus({ ok: true, text: res.message });
    } else {
      setCloudStatus({ ok: false, text: res.message });
    }
  };

  const handlePullRestore = async () => {
    const targetUrl = sheetUrlInput.trim() || googleSheets.webAppUrl;
    setCloudBusy('pull');
    setCloudStatus(null);
    const res = await pullFromGoogleSheet(targetUrl, shopProfile);
    setCloudBusy(null);
    if (res.ok) {
      applyCloudRestore({
        products: res.products,
        customers: res.customers,
        invoices: res.invoices,
        businessDetails: res.businessDetails,
        paperWidthMm: res.paperWidthMm,
      });
      updateGoogleSheetsConfig({
        webAppUrl: targetUrl,
        connected: true,
        sheetTitle: res.sheetTitle || googleSheets.sheetTitle,
        lastSyncedAt: new Date().toISOString(),
      });
      setCloudStatus({ ok: !res.scriptUpdateNeeded, text: res.message });
    } else {
      setCloudStatus({ ok: false, text: res.message });
    }
  };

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
            <h1 className="text-[17px] font-semibold text-[#20212B] truncate">Settings</h1>
          </div>
          {savedToast && (
            <span className="text-[12px] font-medium text-[#15803D] flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Saved
            </span>
          )}
        </div>
      </header>

      {/* 4-Tab Section Bar */}
      <div className="px-3.5 py-2.5 border-b border-[#ECEEF5] shrink-0">
        <div className="grid grid-cols-4 p-[3px] rounded-[10px] bg-[#F3F4FA]">
          {(
            [
              { id: 'cloud', label: 'Sheet', icon: Cloud },
              { id: 'printer', label: 'Printer', icon: Printer },
              { id: 'shop', label: 'Shop', icon: Store },
              { id: 'scanner', label: 'Scanner', icon: ScanBarcode },
            ] as Array<{ id: SettingsSection; label: string; icon: React.ComponentType<{ className?: string }> }>
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setSection(id)}
              className={`h-[32px] rounded-[8px] text-[12px] font-medium flex items-center justify-center gap-1 transition-all ${
                section === id
                  ? 'bg-white text-[#20212B] shadow-[0_1px_2px_rgba(16,18,35,0.08)]'
                  : 'text-[#6B6D7E]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 pb-12">
        {/* GOOGLE SHEETS CLOUD BACKUP & SYNC */}
        {section === 'cloud' && (
          <>
            {/* Connection Summary Banner */}
            <div
              className={`p-3.5 rounded-[14px] border ${
                googleSheets.connected
                  ? 'bg-[#F0FDF4] border-[#BBF7D0]'
                  : 'bg-[#F7F7FC] border-[#ECEEF5]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[13.5px] font-semibold text-[#20212B]">
                    {googleSheets.connected
                      ? googleSheets.sheetTitle || 'Google Sheet connected'
                      : 'Google Sheet backup not connected'}
                  </p>
                  <p className="text-[12px] text-[#5D5E6E] mt-0.5 leading-snug">
                    {googleSheets.connected
                      ? 'Products, stock levels, customers, and bills stay backed up in your own Google Sheet.'
                      : 'Connect your own Google Sheet so products, stock, and customers are safe even if you uninstall the app.'}
                  </p>
                </div>
                <span
                  className={`text-[11px] font-semibold px-2 py-0.5 rounded-md shrink-0 ${
                    googleSheets.connected
                      ? 'bg-[#DCFCE7] text-[#15803D]'
                      : 'bg-[#ECECFA] text-[#4854E8]'
                  }`}
                >
                  {googleSheets.connected ? 'Active' : 'Setup'}
                </span>
              </div>
              <div className="mt-2.5 pt-2 border-t border-black/5 flex items-center justify-between text-[11.5px] text-[#5D5E6E] tabular-nums">
                <span>
                  {products.length} products · {customers.length} customers · {invoices.length} bills
                </span>
                {googleSheets.lastSyncedAt && (
                  <span>Synced {formatInvoiceTimestamp(googleSheets.lastSyncedAt)}</span>
                )}
              </div>
            </div>

            {/* Step 1: Copy-Paste Apps Script */}
            <div className="p-3.5 rounded-[14px] bg-[#F7F7FC] border border-[#ECEEF5] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[13px] font-semibold text-[#20212B]">
                  1. Paste script in Google Sheets
                </p>
                <span className="text-[11px] font-medium text-[#3546FF]">5 tabs auto-created</span>
              </div>
              <ol className="text-[12px] text-[#4A4C5E] space-y-1.5 list-decimal pl-4 leading-snug">
                <li>
                  Open any Google Sheet on your phone or PC, then go to{' '}
                  <strong>Extensions → Apps Script</strong>.
                </li>
                <li>Delete existing code, paste the ready script below, and click Save.</li>
                <li>
                  Click <strong>Deploy → New deployment → Web app</strong>. Set{' '}
                  <em>Execute as: Me</em> and <em>Who has access: Anyone</em>.
                </li>
                <li>Copy the Web App URL and paste it in Step 2 below.</li>
              </ol>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleCopyScript}
                  className="flex-1 h-10 rounded-full bg-[#3546FF] hover:bg-[#2838EB] text-white text-[13px] font-semibold flex items-center justify-center gap-1.5 transition-colors"
                >
                  {scriptCopied ? (
                    <>
                      <Check className="w-4 h-4" />
                      Apps Script copied!
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      Copy Apps Script code
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setShowScriptCode((v) => !v)}
                  className="h-10 px-3 rounded-full bg-white border border-[#DCE0EC] text-[#20212B] text-[12px] font-medium inline-flex items-center gap-1 shrink-0"
                >
                  <span>{showScriptCode ? 'Hide' : 'Code'}</span>
                  {showScriptCode ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              {showScriptCode && (
                <pre className="mt-2 p-2.5 rounded-[10px] bg-[#181A24] text-[#E6E9F5] text-[10.5px] leading-[1.45] font-mono overflow-x-auto max-h-[210px] select-all">
                  {GOOGLE_APPS_SCRIPT_TEMPLATE}
                </pre>
              )}
            </div>

            {/* Step 2: Paste Web App URL & Connect */}
            <div className="p-3.5 rounded-[14px] bg-white border border-[#ECEEF5] space-y-2.5">
              <label className="block text-[13px] font-semibold text-[#20212B]">
                2. Connect your Web App URL
              </label>
              <input
                type="url"
                value={sheetUrlInput}
                onChange={(e) => setSheetUrlInput(e.target.value)}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="w-full h-10 px-3 rounded-[10px] border border-[#DCE0EC] text-[12.5px] font-mono text-[#20212B] placeholder:text-[#8C8D9D] focus:outline-none focus:border-[#3546FF]"
              />

              <button
                type="button"
                disabled={cloudBusy !== null || !sheetUrlInput.trim()}
                onClick={handleTestAndConnectSheet}
                className="w-full h-10 rounded-full bg-[#3546FF] hover:bg-[#2838EB] disabled:opacity-50 text-white text-[13.5px] font-semibold flex items-center justify-center gap-1.5 transition-colors"
              >
                <Link2 className="w-4 h-4" />
                {cloudBusy === 'connect'
                  ? 'Connecting to Google Sheet…'
                  : googleSheets.connected
                  ? 'Reconnect & verify'
                  : 'Test & connect Sheet'}
              </button>

              {cloudStatus && (
                <div
                  className={`p-2.5 rounded-[10px] text-[12px] leading-snug ${
                    cloudStatus.ok
                      ? 'bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0]'
                      : 'bg-[#FFF1F2] text-[#BE123C] border border-[#FECDD3]'
                  }`}
                >
                  {cloudStatus.text}
                </div>
              )}
            </div>

            {/* Step 3: Push Backup & Pull Restore */}
            <div className="p-3.5 rounded-[14px] bg-[#F7F7FC] border border-[#ECEEF5] space-y-2.5">
              <p className="text-[13px] font-semibold text-[#20212B]">
                3. Backup &amp; restore data
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={cloudBusy !== null || !sheetUrlInput.trim()}
                  onClick={handlePushBackup}
                  className="h-10 px-3 rounded-full bg-[#3546FF] hover:bg-[#2838EB] disabled:opacity-50 text-white text-[12.5px] font-semibold flex items-center justify-center gap-1.5"
                >
                  <CloudUpload className="w-4 h-4 shrink-0" />
                  {cloudBusy === 'push' ? 'Syncing…' : 'Backup to Sheet'}
                </button>
                <button
                  type="button"
                  disabled={cloudBusy !== null || !sheetUrlInput.trim()}
                  onClick={handlePullRestore}
                  className="h-10 px-3 rounded-full bg-white border border-[#DCE0EC] hover:border-[#3546FF] disabled:opacity-50 text-[#20212B] text-[12.5px] font-semibold flex items-center justify-center gap-1.5"
                >
                  <CloudDownload className="w-4 h-4 shrink-0 text-[#3546FF]" />
                  {cloudBusy === 'pull' ? 'Restoring…' : 'Restore from Sheet'}
                </button>
              </div>
              <p className="text-[11.5px] text-[#6B6D7E] leading-snug">
                <strong>Backup</strong> syncs 5 tabs: Products (with stock), Customers, Invoices,{' '}
                <strong>Business Analytics</strong> (with daily sales &amp; payment graphs), and{' '}
                <strong>Business Details</strong>. <strong>Restore</strong> fetches all products,
                customers, invoices, and your shop details in one tap.
              </p>

              <label className="flex items-center justify-between pt-2 border-t border-[#E6E8F2]">
                <div>
                  <p className="text-[13px] font-medium text-[#20212B]">
                    Auto-sync after sales &amp; edits
                  </p>
                  <p className="text-[11.5px] text-[#6B6D7E]">
                    Updates stock, customers, and bills automatically
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={googleSheets.autoSync}
                  onChange={(e) => {
                    updateGoogleSheetsConfig({ autoSync: e.target.checked });
                    triggerSavedFeedback();
                  }}
                  className="w-4 h-4 accent-[#3546FF]"
                />
              </label>

              {googleSheets.connected && (
                <button
                  type="button"
                  onClick={() => {
                    updateGoogleSheetsConfig({ connected: false, sheetTitle: undefined });
                    setCloudStatus({ ok: true, text: 'Disconnected Google Sheet sync.' });
                  }}
                  className="text-[12px] font-medium text-[#E11D48] pt-1"
                >
                  Disconnect Google Sheet
                </button>
              )}
            </div>
          </>
        )}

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
                      <span className="text-[11px] font-medium text-[#6B6D7E]">
                        {printerConfig.adapterKind === item.id
                          ? 'Selected'
                          : item.available
                          ? 'Available'
                          : 'Unsupported'}
                      </span>
                    </div>
                    <p className="text-[12px] text-[#6B6D7E] mt-0.5 leading-snug">{item.desc}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Hardware Discovery Controls */}
            <div className="p-3.5 rounded-[12px] bg-[#F7F7FC] space-y-2.5">
              <div className="flex items-center justify-between text-[12.5px]">
                <span className="font-medium text-[#20212B]">Hardware connection</span>
                <span className="text-[#6B6D7E]">{activeConn || 'Not paired'}</span>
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
              <label className="block text-[12px] font-medium text-[#6B6D7E] mb-1">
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
              <label className="block text-[12px] font-medium text-[#6B6D7E] mb-1">Address</label>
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
                <label className="block text-[12px] font-medium text-[#6B6D7E] mb-1">Phone</label>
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
                <label className="block text-[12px] font-medium text-[#6B6D7E] mb-1">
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
                <label className="block text-[12px] font-medium text-[#6B6D7E] mb-1">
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
                <label className="block text-[12px] font-medium text-[#6B6D7E] mb-1">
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
                    isValidUpiId(shopProfile.upiId) ? 'text-[#15803D]' : 'text-[#6B6D7E]'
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
              <p className="text-[11.5px] text-[#6B6D7E] leading-snug">
                A payment QR is printed only when a valid UPI ID is configured. Scanning a QR
                does not automatically verify bank settlement.
              </p>
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[#6B6D7E] mb-1">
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

            {/* Android Home Screen Widgets (Today's Sales & Scan Product) */}
            <div className="p-3.5 rounded-[14px] bg-[#F7F7FC] border border-[#ECEEF5] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <LayoutGrid className="w-4 h-4 text-[#3546FF]" />
                  <p className="text-[13.5px] font-semibold text-[#20212B]">
                    Android Home Screen Widgets
                  </p>
                </div>
                <span className="text-[11px] font-medium text-[#3546FF]">2 widgets</span>
              </div>
              <p className="text-[11.5px] text-[#6B6D7E] leading-snug">
                Place live widgets right on your phone&apos;s home screen for instant sales
                visibility and one-tap product scanning.
              </p>

              {/* Widget 1 Preview: Today's Sales (Total + Cash + UPI) */}
              <div className="rounded-[16px] bg-[#3546FF] text-white p-3.5 space-y-2.5 shadow-[0_8px_20px_-10px_rgba(53,70,255,0.5)]">
                <div className="flex items-center justify-between text-[11px] text-white/85">
                  <span className="font-semibold">KartPOS · Today&apos;s Sales</span>
                  <span className="tabular-nums">
                    {todayWidgetStats.billsCount}{' '}
                    {todayWidgetStats.billsCount === 1 ? 'bill' : 'bills'}
                  </span>
                </div>
                <p className="text-[22px] font-bold tabular-nums leading-tight">
                  {todayWidgetStats.totalText}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-[10px] bg-white/15 px-2.5 py-1.5">
                    <span className="block text-[10px] text-white/80">Cash Sales</span>
                    <span className="block text-[12.5px] font-bold tabular-nums">
                      {todayWidgetStats.cashText}
                    </span>
                  </div>
                  <div className="rounded-[10px] bg-white/15 px-2.5 py-1.5">
                    <span className="block text-[10px] text-white/80">UPI Sales</span>
                    <span className="block text-[12.5px] font-bold tabular-nums">
                      {todayWidgetStats.upiText}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={pinningWidget !== null}
                  onClick={() => handlePinWidget('sales')}
                  className="w-full h-9 rounded-full bg-white text-[#3546FF] text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#F3F4FA] transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={2.4} />
                  {pinningWidget === 'sales' ? 'Requesting…' : "Add Today's Sales Widget"}
                </button>
              </div>

              {/* Widget 2 Preview: Scan Product Shortcut */}
              <div className="rounded-[16px] bg-white border border-[#DCE0EC] p-3 flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-[12px] bg-[#3546FF] text-white flex items-center justify-center shrink-0">
                    <ScanBarcode className="w-5 h-5" strokeWidth={2} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-[#20212B] truncate">
                      Scan Product
                    </p>
                    <p className="text-[11px] text-[#6B6D7E] truncate">
                      Opens live barcode scanner
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={pinningWidget !== null}
                  onClick={() => handlePinWidget('scan')}
                  className="h-9 px-3.5 rounded-full bg-[#3546FF] hover:bg-[#2838EB] text-white text-[12px] font-semibold inline-flex items-center gap-1 shrink-0 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={2.4} />
                  {pinningWidget === 'scan' ? 'Adding…' : 'Add'}
                </button>
              </div>

              {widgetNotice && (
                <div
                  className={`p-2.5 rounded-[10px] text-[11.5px] leading-snug ${
                    widgetNotice.ok
                      ? 'bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0]'
                      : 'bg-white text-[#5D5E6E] border border-[#DCE0EC]'
                  }`}
                >
                  {widgetNotice.text}
                </div>
              )}

              <p className="text-[11px] text-[#6B6D7E]">
                Tip: You can also long-press your Android home screen → <strong>Widgets</strong> →{' '}
                <strong>KartPOS</strong>.
              </p>
            </div>

            {/* Downloadable KartPOS Logo PNG Card */}
            <div className="p-3.5 rounded-[12px] bg-[#F7F7FC] border border-[#ECEEF5] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <AppLogo size={44} />
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[#20212B] truncate">
                    KartPOS Logo (PNG)
                  </p>
                  <p className="text-[11.5px] text-[#6B6D7E]">
                    1024 × 1024 transparent PNG
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  try {
                    const res = await fetch('/kartpos-logo.png');
                    const blob = await res.blob();
                    if (Capacitor.isNativePlatform()) {
                      const reader = new FileReader();
                      reader.onloadend = async () => {
                        const base64 = String(reader.result || '').split(',')[1] || '';
                        if (!base64) return;
                        const saved = await Filesystem.writeFile({
                          path: 'kartpos-logo.png',
                          data: base64,
                          directory: Directory.Cache,
                        });
                        await Share.share({
                          title: 'KartPOS Logo PNG',
                          files: [saved.uri],
                          dialogTitle: 'Save or share KartPOS logo',
                        });
                      };
                      reader.readAsDataURL(blob);
                      return;
                    }
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = 'kartpos-logo.png';
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                    URL.revokeObjectURL(url);
                  } catch {
                    // Fallback direct link
                    const a = document.createElement('a');
                    a.href = '/kartpos-logo.png';
                    a.download = 'kartpos-logo.png';
                    a.click();
                  }
                }}
                className="h-9 px-3.5 rounded-full bg-[#3546FF] hover:bg-[#2838EB] text-white text-[12px] font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Download PNG
              </button>
            </div>
          </div>
        )}

        {/* SCANNER SETTINGS */}
        {section === 'scanner' && (
          <div className="space-y-4">
            <label className="flex items-center justify-between py-1">
              <div>
                <p className="text-[13.5px] font-medium text-[#20212B]">Audible scan beep</p>
                <p className="text-[12px] text-[#6B6D7E]">
                  Plays the store scanner beep sound on every recognized barcode
                </p>
              </div>
              <input
                type="checkbox"
                checked={scannerSettings.soundEnabled}
                onChange={(e) => updateScannerSettings({ soundEnabled: e.target.checked })}
                className="w-4 h-4 accent-[#3546FF]"
              />
            </label>

            <button
              type="button"
              onClick={() =>
                triggerScanFeedback({ ...scannerSettings, soundEnabled: true }, 'success')
              }
              className="w-full h-9 rounded-full bg-[#ECECFA] hover:bg-[#E2E4FA] text-[#3546FF] text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <Volume2 className="w-4 h-4" />
              Test scan beep sound
            </button>

            <label className="flex items-center justify-between py-1">
              <div>
                <p className="text-[13.5px] font-medium text-[#20212B]">Haptic vibration</p>
                <p className="text-[12px] text-[#6B6D7E]">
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
              <p className="text-[11.5px] text-[#6B6D7E] mt-1">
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
                  setStatusMsg('All bills, products, and local data cleared.');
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
