import fs from 'node:fs';
import path from 'node:path';

const manifestPath = path.resolve(
  process.cwd(),
  'android',
  'app',
  'src',
  'main',
  'AndroidManifest.xml'
);

if (!fs.existsSync(manifestPath)) {
  console.error(`AndroidManifest.xml not found at ${manifestPath}. Run "npx cap add android" first.`);
  process.exit(1);
}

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
