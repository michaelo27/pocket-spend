package com.pocketspend.widget

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews
import com.pocketspend.R
import org.json.JSONObject

/**
 * Spending Power Widget (§3A). Reads the single JSON snapshot written by
 * WidgetBridge (app-private SharedPreferences, schema v2). All seven states
 * are renderable: LOADING / READY / STALE / OFFLINE / NO_WALLET / ERROR / ALERT.
 * Refresh runs via WorkManager calling POST /v1/portfolio/valuation.
 */
class PocketSpendWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        for (id in ids) updateWidget(context, manager, id)
    }

    private fun updateWidget(context: Context, manager: AppWidgetManager, id: Int) {
        val views = RemoteViews(context.packageName, R.layout.widget_spending_power)
        val snap = readSnapshot(context)

        when (snap?.optString("state") ?: "NO_WALLET") {
            "NO_WALLET" -> {
                views.setTextViewText(R.id.widget_total, "Connect wallet")
                views.setTextViewText(R.id.widget_sub, "Tap to connect")
            }
            "LOADING" -> {
                views.setTextViewText(R.id.widget_total, "Updating…")
            }
            "ERROR" -> {
                views.setTextViewText(R.id.widget_total, "Something went wrong")
                views.setTextViewText(R.id.widget_sub, "Tap to retry")
            }
            else -> {
                val hide = snap.optBoolean("hideBalance", false)
                val total = if (hide) "••••" else snap.optString("totalFiat", "—")
                val avail = if (hide) "••••" else snap.optString("availableFiat", "—")
                val fiat = snap.optString("fiatCode", "USD")
                views.setTextViewText(R.id.widget_total, "$fiat $total")
                views.setTextViewText(R.id.widget_sub, "Available: $avail")
                val shield = snap.optJSONObject("shield")
                val unread = shield?.optInt("unreadAlerts", 0) ?: 0
                views.setTextViewText(
                    R.id.widget_shield,
                    if (unread > 0) "🛡 $unread alerts" else "🛡 Protected"
                )
                if (snap.optBoolean("stale", false)) {
                    views.setTextViewText(R.id.widget_updated, "Stale · tap to refresh")
                } else {
                    views.setTextViewText(R.id.widget_updated, "Data by CoinGecko")
                }
            }
        }

        // Deep links (§6.9)
        views.setOnClickPendingIntent(R.id.widget_total, deepLink(context, "pocketspend://dashboard"))
        views.setOnClickPendingIntent(R.id.widget_pay, deepLink(context, "pocketspend://pay"))
        views.setOnClickPendingIntent(R.id.widget_request, deepLink(context, "pocketspend://request/new"))
        views.setOnClickPendingIntent(R.id.widget_shield, deepLink(context, "pocketspend://alerts"))

        manager.updateAppWidget(id, views)
    }

    private fun readSnapshot(context: Context): JSONObject? {
        val prefs = context.getSharedPreferences("pocket_spend_widget", Context.MODE_PRIVATE)
        val raw = prefs.getString("snapshot_v2", null) ?: return null
        return try { JSONObject(raw) } catch (_: Exception) { null }
    }

    private fun deepLink(context: Context, uri: String): android.app.PendingIntent {
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(uri)).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK
        }
        return android.app.PendingIntent.getActivity(
            context, uri.hashCode(), intent,
            android.app.PendingIntent.FLAG_UPDATE_CURRENT or android.app.PendingIntent.FLAG_IMMUTABLE
        )
    }
}
