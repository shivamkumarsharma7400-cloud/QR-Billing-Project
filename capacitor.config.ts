import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.koshpos.billing',
  appName: 'KoshPOS',
  webDir: 'dist',
  server: {
    // Serves bundled assets over https://localhost inside Android WebView
    // so Camera (getUserMedia), BarcodeDetector, and Web Bluetooth run in a Secure Context.
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
