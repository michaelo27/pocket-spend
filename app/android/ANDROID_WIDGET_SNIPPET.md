# Widget AndroidManifest snippet (add to app/src/main/AndroidManifest.xml in the template)

```xml
<receiver
    android:name="com.pocketspend.widget.PocketSpendWidgetProvider"
    android:exported="true">
    <intent-filter>
        <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
    </intent-filter>
    <meta-data
        android:name="android.appwidget.provider"
        android:resource="@xml/widget_spending_power_info" />
</receiver>
```

Also copy into the template project:

- `android/app/src/main/kotlin/com/pocketspend/widget/PocketSpendWidgetProvider.kt`
- `android/app/src/main/res/layout/widget_spending_power.xml`
- `android/app/src/main/res/xml/widget_spending_power_info.xml`
- `android/app/src/main/res/drawable/widget_background.xml`
- `android/app/src/main/res/values/strings.xml`

Deep links (verify the template's intent-filter on MainActivity handles `pocketspend://`):

`pocketspend://dashboard` · `pocketspend://pay` · `pocketspend://request/new` · `pocketspend://alerts`

Refresh: schedule a one-time/periodic WorkManager job (~15 min cadence — Android's
practical floor) that calls `POST /v1/portfolio/valuation`, then writes the result
through the native bridge to `SharedPreferences("pocket_spend_widget")` key
`snapshot_v2`. See app/src/lib/widgetBridge.ts. Widget is near-live, not real-time.
