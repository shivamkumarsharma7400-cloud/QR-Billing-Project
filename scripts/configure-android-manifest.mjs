import fs from 'node:fs';
import path from 'node:path';

const androidMainDir = path.resolve(process.cwd(), 'android', 'app', 'src', 'main');
const manifestPath = path.join(androidMainDir, 'AndroidManifest.xml');

if (!fs.existsSync(manifestPath)) {
  console.error(
    `AndroidManifest.xml not found at ${manifestPath}. Run "npx cap add android" first.`
  );
  process.exit(1);
}

// 1. Configure AndroidManifest.xml permissions & soft-keyboard resize behavior
let xml = fs.readFileSync(manifestPath, 'utf8');

const requiredEntries = [
  {
    check: 'android.permission.CAMERA',
    line: '    <uses-permission android:name="android.permission.CAMERA" />',
  },
  {
    check: 'android.permission.FLASHLIGHT',
    line: '    <uses-permission android:name="android.permission.FLASHLIGHT" />',
  },
  {
    check: 'android.permission.VIBRATE',
    line: '    <uses-permission android:name="android.permission.VIBRATE" />',
  },
  {
    check: 'android.permission.BLUETOOTH"',
    line: '    <uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30" />',
  },
  {
    check: 'android.permission.BLUETOOTH_ADMIN',
    line: '    <uses-permission android:name="android.permission.BLUETOOTH_ADMIN" android:maxSdkVersion="30" />',
  },
  {
    check: 'android.permission.BLUETOOTH_CONNECT',
    line: '    <uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />',
  },
  {
    check: 'android.permission.BLUETOOTH_SCAN',
    line: '    <uses-permission android:name="android.permission.BLUETOOTH_SCAN" android:usesPermissionFlags="neverForLocation" />',
  },
  {
    check: 'android.hardware.camera"',
    line: '    <uses-feature android:name="android.hardware.camera" android:required="false" />',
  },
  {
    check: 'android.hardware.camera.autofocus',
    line: '    <uses-feature android:name="android.hardware.camera.autofocus" android:required="false" />',
  },
  {
    check: 'android.hardware.camera.flash',
    line: '    <uses-feature android:name="android.hardware.camera.flash" android:required="false" />',
  },
];

const toInsert = requiredEntries
  .filter((entry) => !xml.includes(entry.check))
  .map((entry) => entry.line);

if (toInsert.length > 0) {
  const anchor = '<application';
  const idx = xml.indexOf(anchor);
  if (idx === -1) {
    console.error('Could not locate <application> tag in AndroidManifest.xml');
    process.exit(1);
  }
  xml = `${xml.slice(0, idx)}${toInsert.join('\n')}\n\n    ${xml.slice(idx)}`;
}

// Ensure soft keyboard resizes cleanly over bottom inputs/sheets
if (!xml.includes('android:windowSoftInputMode')) {
  xml = xml.replace(
    'android:launchMode="singleTask"',
    'android:launchMode="singleTask"\n            android:windowSoftInputMode="adjustResize"'
  );
}

fs.writeFileSync(manifestPath, xml, 'utf8');
console.log(`Configured AndroidManifest.xml (${toInsert.length} entries added).`);

// 2. Ensure FileProvider exposes cache directory for WhatsApp / Android PNG receipt sharing
const resDir = path.join(androidMainDir, 'res');
const xmlDir = path.join(resDir, 'xml');
fs.mkdirSync(xmlDir, { recursive: true });
const filePathsPath = path.join(xmlDir, 'file_paths.xml');

if (fs.existsSync(filePathsPath)) {
  let fpXml = fs.readFileSync(filePathsPath, 'utf8');
  if (!fpXml.includes('<cache-path')) {
    fpXml = fpXml.replace(
      '</paths>',
      '    <cache-path name="shared_receipts" path="." />\n</paths>'
    );
    fs.writeFileSync(filePathsPath, fpXml, 'utf8');
    console.log('Added <cache-path> to res/xml/file_paths.xml for native receipt sharing.');
  }
} else {
  const defaultFilePaths = `<?xml version="1.0" encoding="utf-8"?>
<paths xmlns:android="http://schemas.android.com/apk/res/android">
    <external-path name="my_images" path="." />
    <cache-path name="shared_receipts" path="." />
    <files-path name="my_files" path="." />
</paths>
`;
  fs.writeFileSync(filePathsPath, defaultFilePaths, 'utf8');
  console.log('Created res/xml/file_paths.xml with cache-path for native receipt sharing.');
}

// 3. Install custom KartPOS Adaptive Launcher Icon (matching public/logo.svg)
const valuesDir = path.join(resDir, 'values');
const drawableDir = path.join(resDir, 'drawable');
const mipmapV26Dir = path.join(resDir, 'mipmap-anydpi-v26');

fs.mkdirSync(valuesDir, { recursive: true });
fs.mkdirSync(drawableDir, { recursive: true });
fs.mkdirSync(mipmapV26Dir, { recursive: true });

// Background royal blue color resource (unique name to avoid Gradle merge conflicts)
const bgColorXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="kartpos_launcher_bg">#3546FF</color>
</resources>
`;
fs.writeFileSync(path.join(valuesDir, 'kartpos_launcher_bg.xml'), bgColorXml, 'utf8');

// Adaptive icon foreground vector (108dp canvas; artwork centered inside 66dp safe zone)
const fgVectorXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <group
        android:translateX="18.8"
        android:translateY="20.45"
        android:scaleX="0.55"
        android:scaleY="0.55">
        <!-- White receipt silhouette with notched bottom -->
        <path
            android:fillColor="#FFFFFF"
            android:pathData="M32,24 C32,20.6863 34.6863,18 38,18 L90,18 C93.3137,18 96,20.6863 96,24 L96,104 L86,97.5 L76,104 L64,97.5 L52,104 L42,97.5 L32,104 Z" />
        <!-- Royal blue geometric K monogram -->
        <path
            android:fillColor="#3546FF"
            android:pathData="M46,37 L54.5,37 L54.5,56.5 L72.5,37 L83,37 L64.5,56.8 L84,81 L73,81 L58.4,62.6 L54.5,66.8 L54.5,81 L46,81 Z" />
        <!-- Subtle pale-lavender barcode accent bars -->
        <path
            android:fillColor="#B8BFFF"
            android:pathData="M46,87 H52 V91 H46 Z M55,87 H67 V91 H55 Z M70,87 H75 V91 H70 Z M78,87 H84 V91 H78 Z" />
    </group>
</vector>
`;
fs.writeFileSync(path.join(drawableDir, 'kartpos_launcher_fg.xml'), fgVectorXml, 'utf8');

const adaptiveLauncherXml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/kartpos_launcher_bg" />
    <foreground android:drawable="@drawable/kartpos_launcher_fg" />
</adaptive-icon>
`;
fs.writeFileSync(path.join(mipmapV26Dir, 'ic_launcher.xml'), adaptiveLauncherXml, 'utf8');
fs.writeFileSync(path.join(mipmapV26Dir, 'ic_launcher_round.xml'), adaptiveLauncherXml, 'utf8');

console.log('Configured custom KartPOS Android adaptive launcher icon (ic_launcher & ic_launcher_round).');
