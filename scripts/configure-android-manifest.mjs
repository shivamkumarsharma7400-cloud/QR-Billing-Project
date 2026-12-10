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

// 1. Configure AndroidManifest.xml permissions, soft-keyboard behavior, and AppWidget receivers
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

// Register both Android Home Screen App Widgets inside <application>
const widgetReceiversXml = `
        <!-- KartPOS Home Screen Widget 1: Today's Sales (Total + Cash + UPI) -->
        <receiver
            android:name=".TodaySalesWidgetProvider"
            android:label="KartPOS · Today Sales"
            android:exported="true">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/widget_today_sales_info" />
        </receiver>

        <!-- KartPOS Home Screen Widget 2: Scan Product Quick Shortcut -->
        <receiver
            android:name=".ScanProductWidgetProvider"
            android:label="KartPOS · Scan Product"
            android:exported="true">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/widget_scan_product_info" />
        </receiver>
`;

if (!xml.includes('TodaySalesWidgetProvider')) {
  xml = xml.replace('</application>', `${widgetReceiversXml}    </application>`);
}

fs.writeFileSync(manifestPath, xml, 'utf8');
console.log(`Configured AndroidManifest.xml (${toInsert.length} permission entries + 2 home screen widgets).`);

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

// 3. Install custom KartPOS Adaptive Launcher Icon (matching public/kartpos-logo.png)
const valuesDir = path.join(resDir, 'values');
const drawableDir = path.join(resDir, 'drawable');
const layoutDir = path.join(resDir, 'layout');
const mipmapV26Dir = path.join(resDir, 'mipmap-anydpi-v26');

fs.mkdirSync(valuesDir, { recursive: true });
fs.mkdirSync(drawableDir, { recursive: true });
fs.mkdirSync(layoutDir, { recursive: true });
fs.mkdirSync(mipmapV26Dir, { recursive: true });

const bgColorXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="kartpos_launcher_bg">#3546FF</color>
</resources>
`;
fs.writeFileSync(path.join(valuesDir, 'kartpos_launcher_bg.xml'), bgColorXml, 'utf8');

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
        <path
            android:fillColor="#FFFFFF"
            android:pathData="M32,24 C32,20.6863 34.6863,18 38,18 L90,18 C93.3137,18 96,20.6863 96,24 L96,104 L86,97.5 L76,104 L64,97.5 L52,104 L42,97.5 L32,104 Z" />
        <path
            android:fillColor="#3546FF"
            android:pathData="M46,37 L54.5,37 L54.5,56.5 L72.5,37 L83,37 L64.5,56.8 L84,81 L73,81 L58.4,62.6 L54.5,66.8 L54.5,81 L46,81 Z" />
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

// 4. Generate Native Android Home Screen Widget Drawables, Layouts & Provider Metadata
const widgetBgSalesXml = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android"
    android:shape="rectangle">
    <solid android:color="#3546FF" />
    <corners android:radius="20dp" />
</shape>
`;
fs.writeFileSync(path.join(drawableDir, 'widget_bg_sales.xml'), widgetBgSalesXml, 'utf8');

const widgetChipSurfaceXml = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android"
    android:shape="rectangle">
    <solid android:color="#26FFFFFF" />
    <corners android:radius="12dp" />
</shape>
`;
fs.writeFileSync(path.join(drawableDir, 'widget_chip_surface.xml'), widgetChipSurfaceXml, 'utf8');

const widgetBgScanXml = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android"
    android:shape="rectangle">
    <solid android:color="#FFFFFF" />
    <stroke android:width="1dp" android:color="#E2E5F0" />
    <corners android:radius="20dp" />
</shape>
`;
fs.writeFileSync(path.join(drawableDir, 'widget_bg_scan.xml'), widgetBgScanXml, 'utf8');

const widgetScanBadgeXml = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android"
    android:shape="rectangle">
    <solid android:color="#3546FF" />
    <corners android:radius="14dp" />
</shape>
`;
fs.writeFileSync(path.join(drawableDir, 'widget_scan_badge.xml'), widgetScanBadgeXml, 'utf8');

const widgetScanIconXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:strokeColor="#FFFFFF"
        android:strokeWidth="2"
        android:strokeLineCap="round"
        android:strokeLineJoin="round"
        android:pathData="M3,7V5a2,2 0 0,1 2,-2h2 M17,3h2a2,2 0 0,1 2,2v2 M21,17v2a2,2 0 0,1 -2,2h-2 M7,21H5a2,2 0 0,1 -2,-2v-2" />
    <path
        android:strokeColor="#FFFFFF"
        android:strokeWidth="2"
        android:strokeLineCap="round"
        android:pathData="M7,8v8 M11,8v8 M15,8v8 M17,8v8" />
</vector>
`;
fs.writeFileSync(path.join(drawableDir, 'widget_icon_scan.xml'), widgetScanIconXml, 'utf8');

// Widget 1 Layout: Today's Sales + Cash + UPI
const layoutTodaySalesXml = `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/widget_sales_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@drawable/widget_bg_sales"
    android:orientation="vertical"
    android:padding="14dp">

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:gravity="center_vertical"
        android:orientation="horizontal">

        <TextView
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:text="KartPOS · Today's Sales"
            android:textColor="#D9FFFFFF"
            android:textSize="12sp"
            android:textStyle="bold" />

        <TextView
            android:id="@+id/widget_sales_bills"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:text="0 bills"
            android:textColor="#CCFFFFFF"
            android:textSize="11sp" />
    </LinearLayout>

    <TextView
        android:id="@+id/widget_sales_total"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="4dp"
        android:ellipsize="end"
        android:maxLines="1"
        android:text="₹0.00"
        android:textColor="#FFFFFF"
        android:textSize="25sp"
        android:textStyle="bold" />

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="10dp"
        android:orientation="horizontal">

        <LinearLayout
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_marginEnd="6dp"
            android:layout_weight="1"
            android:background="@drawable/widget_chip_surface"
            android:orientation="vertical"
            android:paddingLeft="10dp"
            android:paddingRight="10dp"
            android:paddingTop="7dp"
            android:paddingBottom="7dp">

            <TextView
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:text="Cash Sales"
                android:textColor="#CCFFFFFF"
                android:textSize="10sp" />

            <TextView
                android:id="@+id/widget_sales_cash"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:layout_marginTop="1dp"
                android:ellipsize="end"
                android:maxLines="1"
                android:text="₹0.00"
                android:textColor="#FFFFFF"
                android:textSize="13sp"
                android:textStyle="bold" />
        </LinearLayout>

        <LinearLayout
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_marginStart="6dp"
            android:layout_weight="1"
            android:background="@drawable/widget_chip_surface"
            android:orientation="vertical"
            android:paddingLeft="10dp"
            android:paddingRight="10dp"
            android:paddingTop="7dp"
            android:paddingBottom="7dp">

            <TextView
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:text="UPI Sales"
                android:textColor="#CCFFFFFF"
                android:textSize="10sp" />

            <TextView
                android:id="@+id/widget_sales_upi"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:layout_marginTop="1dp"
                android:ellipsize="end"
                android:maxLines="1"
                android:text="₹0.00"
                android:textColor="#FFFFFF"
                android:textSize="13sp"
                android:textStyle="bold" />
        </LinearLayout>
    </LinearLayout>
</LinearLayout>
`;
fs.writeFileSync(path.join(layoutDir, 'widget_today_sales.xml'), layoutTodaySalesXml, 'utf8');

// Widget 2 Layout: Scan Product Shortcut
const layoutScanProductXml = `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/widget_scan_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@drawable/widget_bg_scan"
    android:gravity="center_vertical"
    android:orientation="horizontal"
    android:paddingLeft="12dp"
    android:paddingRight="12dp"
    android:paddingTop="10dp"
    android:paddingBottom="10dp">

    <LinearLayout
        android:layout_width="42dp"
        android:layout_height="42dp"
        android:background="@drawable/widget_scan_badge"
        android:gravity="center"
        android:orientation="vertical">

        <ImageView
            android:layout_width="22dp"
            android:layout_height="22dp"
            android:contentDescription="Scan Product"
            android:src="@drawable/widget_icon_scan" />
    </LinearLayout>

    <LinearLayout
        android:layout_width="0dp"
        android:layout_height="wrap_content"
        android:layout_marginStart="11dp"
        android:layout_weight="1"
        android:orientation="vertical">

        <TextView
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:ellipsize="end"
            android:maxLines="1"
            android:text="Scan Product"
            android:textColor="#20212B"
            android:textSize="14sp"
            android:textStyle="bold" />

        <TextView
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:ellipsize="end"
            android:maxLines="1"
            android:text="KartPOS · Quick bill"
            android:textColor="#6B6D7E"
            android:textSize="11sp" />
    </LinearLayout>
</LinearLayout>
`;
fs.writeFileSync(path.join(layoutDir, 'widget_scan_product.xml'), layoutScanProductXml, 'utf8');

// AppWidget Provider XML metadata
const salesWidgetInfoXml = `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:initialLayout="@layout/widget_today_sales"
    android:previewLayout="@layout/widget_today_sales"
    android:minHeight="110dp"
    android:minWidth="250dp"
    android:resizeMode="horizontal|vertical"
    android:targetCellHeight="2"
    android:targetCellWidth="4"
    android:updatePeriodMillis="1800000"
    android:widgetCategory="home_screen" />
`;
fs.writeFileSync(path.join(xmlDir, 'widget_today_sales_info.xml'), salesWidgetInfoXml, 'utf8');

const scanWidgetInfoXml = `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:initialLayout="@layout/widget_scan_product"
    android:previewLayout="@layout/widget_scan_product"
    android:minHeight="54dp"
    android:minWidth="140dp"
    android:resizeMode="horizontal|vertical"
    android:targetCellHeight="1"
    android:targetCellWidth="3"
    android:updatePeriodMillis="0"
    android:widgetCategory="home_screen" />
`;
fs.writeFileSync(path.join(xmlDir, 'widget_scan_product_info.xml'), scanWidgetInfoXml, 'utf8');

// 5. Generate Native Java Classes in com.kartpos.billing
const javaPkgDir = path.join(androidMainDir, 'java', 'com', 'kartpos', 'billing');
fs.mkdirSync(javaPkgDir, { recursive: true });

const todaySalesWidgetJava = `package com.kartpos.billing;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

public class TodaySalesWidgetProvider extends AppWidgetProvider {
    public static final String PREFS_NAME = "KartPOSWidgetPrefs";

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateWidget(context, appWidgetManager, appWidgetId);
        }
    }

    public static void updateWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String todayKey = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
        String savedDate = prefs.getString("dateKey", "");

        String totalText = "₹0.00";
        String cashText = "₹0.00";
        String upiText = "₹0.00";
        int billsCount = 0;

        if (todayKey.equals(savedDate)) {
            totalText = prefs.getString("totalText", "₹0.00");
            cashText = prefs.getString("cashText", "₹0.00");
            upiText = prefs.getString("upiText", "₹0.00");
            billsCount = prefs.getInt("billsCount", 0);
        }

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_today_sales);
        views.setTextViewText(R.id.widget_sales_total, totalText);
        views.setTextViewText(R.id.widget_sales_cash, cashText);
        views.setTextViewText(R.id.widget_sales_upi, upiText);
        views.setTextViewText(
            R.id.widget_sales_bills,
            billsCount + (billsCount == 1 ? " bill" : " bills")
        );

        Intent intent = new Intent(context, MainActivity.class);
        intent.setAction("com.kartpos.billing.ACTION_WIDGET_HOME");
        intent.putExtra("kartpos_screen", "home");
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pendingIntent = PendingIntent.getActivity(
            context,
            1001,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_sales_root, pendingIntent);

        appWidgetManager.updateAppWidget(appWidgetId, views);
    }
}
`;
fs.writeFileSync(path.join(javaPkgDir, 'TodaySalesWidgetProvider.java'), todaySalesWidgetJava, 'utf8');

const scanProductWidgetJava = `package com.kartpos.billing;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

public class ScanProductWidgetProvider extends AppWidgetProvider {
    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_scan_product);
            Intent intent = new Intent(context, MainActivity.class);
            intent.setAction("com.kartpos.billing.ACTION_WIDGET_SCAN");
            intent.putExtra("kartpos_screen", "scan");
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent pendingIntent = PendingIntent.getActivity(
                context,
                1002,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            views.setOnClickPendingIntent(R.id.widget_scan_root, pendingIntent);
            appWidgetManager.updateAppWidget(appWidgetId, views);
        }
    }
}
`;
fs.writeFileSync(path.join(javaPkgDir, 'ScanProductWidgetProvider.java'), scanProductWidgetJava, 'utf8');

const widgetPluginJava = `package com.kartpos.billing;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "KartPosWidget")
public class KartPosWidgetPlugin extends Plugin {
    private static KartPosWidgetPlugin activeInstance = null;

    @Override
    public void load() {
        super.load();
        activeInstance = this;
    }

    public static void dispatchPendingRoute(String screen) {
        if (activeInstance != null && screen != null && !screen.isEmpty()) {
            JSObject payload = new JSObject();
            payload.put("screen", screen);
            activeInstance.notifyListeners("widgetRoute", payload, true);
            MainActivity.pendingWidgetScreen = null;
        }
    }

    @PluginMethod
    public void updateTodaySales(PluginCall call) {
        Context context = getContext();
        SharedPreferences prefs = context.getSharedPreferences(
            TodaySalesWidgetProvider.PREFS_NAME,
            Context.MODE_PRIVATE
        );
        prefs.edit()
            .putString("totalText", call.getString("totalText", "₹0.00"))
            .putString("cashText", call.getString("cashText", "₹0.00"))
            .putString("upiText", call.getString("upiText", "₹0.00"))
            .putInt("billsCount", call.getInt("billsCount", 0))
            .putString("dateKey", call.getString("dateKey", ""))
            .apply();

        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        ComponentName provider = new ComponentName(context, TodaySalesWidgetProvider.class);
        int[] ids = manager.getAppWidgetIds(provider);
        if (ids != null) {
            for (int id : ids) {
                TodaySalesWidgetProvider.updateWidget(context, manager, id);
            }
        }

        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void pinWidget(PluginCall call) {
        String type = call.getString("type", "sales");
        Context context = getContext();
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        JSObject ret = new JSObject();

        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || !manager.isRequestPinAppWidgetSupported()) {
            ret.put("ok", false);
            ret.put("supported", false);
            ret.put("message", "Long-press your Android home screen → Widgets → KartPOS to add this widget.");
            call.resolve(ret);
            return;
        }

        ComponentName provider = "scan".equals(type)
            ? new ComponentName(context, ScanProductWidgetProvider.class)
            : new ComponentName(context, TodaySalesWidgetProvider.class);

        boolean requested = manager.requestPinAppWidget(provider, null, null);
        ret.put("ok", requested);
        ret.put("supported", true);
        ret.put(
            "message",
            requested
                ? "Confirm the Android popup to place the widget on your home screen."
                : "Could not open pin popup. Long-press home screen → Widgets → KartPOS."
        );
        call.resolve(ret);
    }

    @PluginMethod
    public void getLaunchScreen(PluginCall call) {
        JSObject ret = new JSObject();
        String screen = MainActivity.pendingWidgetScreen;
        MainActivity.pendingWidgetScreen = null;
        ret.put("screen", screen);
        call.resolve(ret);
    }
}
`;
fs.writeFileSync(path.join(javaPkgDir, 'KartPosWidgetPlugin.java'), widgetPluginJava, 'utf8');

const mainActivityJava = `package com.kartpos.billing;

import android.content.Intent;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    public static volatile String pendingWidgetScreen = null;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(KartPosWidgetPlugin.class);
        captureWidgetIntent(getIntent());
        super.onCreate(savedInstanceState);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        captureWidgetIntent(intent);
        KartPosWidgetPlugin.dispatchPendingRoute(pendingWidgetScreen);
    }

    private void captureWidgetIntent(Intent intent) {
        if (intent != null && intent.hasExtra("kartpos_screen")) {
            String target = intent.getStringExtra("kartpos_screen");
            if (target != null && !target.isEmpty()) {
                pendingWidgetScreen = target;
                intent.removeExtra("kartpos_screen");
            }
        }
    }
}
`;
fs.writeFileSync(path.join(javaPkgDir, 'MainActivity.java'), mainActivityJava, 'utf8');

console.log('Configured KartPOS adaptive launcher icon + 2 native Android Home Screen Widgets (Today Sales & Scan Product).');
