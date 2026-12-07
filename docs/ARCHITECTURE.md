# Architecture

## Layers

```
UI (RN screens, risk cards, alerts, widget config)
Domain (valuation, quotes, tx builders, Guardian client, SigningGateway, quarantine, Available-to-Spend)
Data (Backend API client, Solana RPC client, MWA client, storage, FCM client)
Native bridge (WidgetBridge, notification channels, FCM service)
Android (AppWidgetProvider + RemoteViews, WorkManager fallback, FirebaseMessagingService)
```

Backend: proxy (CoinGecko adapter, cache, coalescing, 429 handling) + Guardian engine
(shared TS) + Request service + Monitor worker (polls RPC) + Push (FCM).

## SigningGateway rule

All signing goes through `app/src/lib/SigningGateway.ts`. CI check
`scripts/check-signing-gateway.sh` fails the build if any other file imports
the MWA signing function.

## Widget data flow

1. App/WorkManager → `POST /v1/portfolio/valuation`
2. Result → SharedPreferences via WidgetBridge (single JSON key, schema v2)
3. `AppWidgetProvider` renders RemoteViews
4. Buttons → PendingIntents → deep links (`pocketspend://…`)
5. Refresh: one-time WorkManager job, same endpoint (one valuation path)

## Monitor data flow

App registers `{ walletAddress, fcmToken, prefs }` (opt-in) → worker polls RPC
per wallet (cursor + delegate snapshot) → events E1–E7 → dedupe/cooldown →
FCM push → tap opens app review screen. Revoke builds a `Revoke` tx, runs the
Guardian, then MWA signs. **No signature from a notification, ever.**

## Deep links

| Link | Destination |
|---|---|
| `pocketspend://dashboard` | Dashboard |
| `pocketspend://pay` | Scanner |
| `pocketspend://pay?request=…&v=1` | Pay review |
| `pocketspend://request/new` | Create request |
| `pocketspend://alerts` | Alert feed |
| `pocketspend://alert/{id}` | Alert detail |
| `pocketspend://revoke/{mint}/{delegate}` | Revoke review |
| `pocketspend://tx/{sessionId}` | Tx review/status |
| `pocketspend://settings` | Settings |

## Verified platform facts (Dec 2026)

- Scaffold: `npx solana-mobile@latest create` (solana-mobile CLI/templates).
- Seeker Connect: dApp SDK on MWA; web available, React Native planned → build on MWA now.
- CoinGecko onchain (keyed): `https://pro-api.coingecko.com/api/v3/onchain/...` + `x-cg-pro-api-key`.
- GeckoTerminal (keyless): `https://api.geckoterminal.com/api/v2` — different base, no key.
