# Pocket Spend

*Your crypto spending balance, protected.*

Native Android app for Solana Mobile (Seeker + any Android device) that combines:

1. **Always-on Spending Power Widget** — live fiat value of what you can actually spend.
2. **Tap-to-Settle Payments** — QR request/pay, settled in any token you hold.
3. **Security Layer**
   - **Pre-Sign Transaction Risk Guardian** — every transaction Pocket Spend builds is scored before you sign.
   - **Live Wallet Threat Monitor** — server-side watching with push alerts + one-tap Revoke path.

> **Disclaimer:** Pocket Spend's security checks are automated heuristics that use public market data and on-chain information. They are not a security audit, cannot detect every scam, and are not financial advice. Always verify before you sign.

**Primary network: Solana Devnet** (clean switch to Mainnet via in-app toggle + typed confirmation).

---

## Repo layout

```
pocket-spend/
├── app/                      # Expo / React Native app (from Solana Mobile template)
│   └── android/              # Native Android, incl. widget + FCM service
├── backend/                  # Proxy, Guardian engine, Request service, Monitor worker
│   ├── src/guardian/         # Scoring rules (versioned), factors, explanations
│   ├── src/monitor/          # Watcher, event detection, push
│   └── src/fixtures/         # Demo fixtures for devnet (labeled)
├── docs/                     # Architecture, scoring model, demo script
├── scripts/                  # Build, release, devnet funding, fixture creation
├── .env.example
└── README.md
```

## Quick start

### Backend (proxy + Guardian + Monitor)

```bash
cd backend
npm install
cp ../.env.example .env   # fill COINGECKO_API_KEY, SOLANA_RPC_URL
npm run dev               # http://localhost:8787
npm test                  # Guardian unit tests
curl http://localhost:8787/v1/health
```

### App

This repo's `app/` contains the app source (screens, libs, native widget files) and a
self-contained Expo shell for type-checking. The recommended runtime host is the official
Solana Mobile template (MWA scaffolding is already wired there):

```bash
# 1) Scaffold the runtime (verified command):
npx solana-mobile@latest create pocket-spend-app --template expo-kit-wallet

# 2) Copy this repo's app code into it:
#    App.tsx, index.ts, app.json (merge), src/{lib,screens,components}
#    and android widget files per app/android/ANDROID_WIDGET_SNIPPET.md

# 3) Run:
cd pocket-spend-app
npm install
npx expo run:android      # requires JDK 17+ and Android SDK

# Standalone type-check of this repo's app sources:
cd app && npm install && npm run typecheck
```

Install **Fake Wallet** on the emulator/device for the primary test loop. Create a **devnet-only** wallet — never use a mainnet seed phrase. Airdrop devnet SOL.

### Fixture mode (Guardian demo without mainnet data)

```bash
# In backend/.env: DEMO_FIXTURE_MODE=true
npm run dev
# POST /v1/risk/token with a fixture mint returns labeled demo data.
```

## How CoinGecko is used

CoinGecko supplies **inputs** (price, liquidity, pools, trades, age, listings). Pocket Spend's Guardian computes the **score**. CoinGecko does not return a risk verdict.

- **Valuation:** `/simple/price`, `/simple/token_price/solana`, `/coins/solana/contract/{address}` — via proxy, 30s cache.
- **Guardian (G1–G12):** onchain token/pool/trades/OHLCV endpoints under `/onchain/networks/solana/...` (Pro/Demo keyed plans) or GeckoTerminal `api.geckoterminal.com/api/v2` (keyless). See `docs/SCORING_MODEL.md` for the signal map.
- **Monitor (M1–M7):** new/trending pools, batch token prices, pool OHLCV/trades for held tokens.

All CoinGecko calls go through the backend proxy. The API key never ships in the app. Every screen showing CoinGecko-derived data carries "Data by CoinGecko".

## How Solana Mobile is used

- **MWA** (`transact` session: authorize / reauthorize / deauthorize / sign) for all wallet interaction. All signing goes through `SigningGateway` — the only MWA call site (lint-enforced).
- **Fake Wallet** for emulator/device testing. **Seed Vault** on Seeker when available.
- **Seeker Connect** is a dApp SDK layered on MWA (web available, React Native planned as of writing) — add it when the RN SDK lands; MWA remains the fallback.

## Security features (summary)

- **Guardian pipeline:** local decode → token/counterparty assessment (CoinGecko + RPC) → rule-based score (0–100) → band (Low/Medium/High/Critical) → plain-English reasons → UI tier gate → re-check before signing (message-hash binding, 60s freshness).
- **Fail-safe:** missing data *raises* risk, never lowers it. "Unknown is not safe." A failed check never produces a green shield.
- **Coverage boundary:** the Guardian covers every transaction Pocket Spend builds. It cannot inspect third-party dApp transactions (those go directly to the wallet).
- **Threat Monitor:** server-side worker polls RPC per registered wallet (~60s active / 5min idle), detects E1–E7 events, dedupes, rate-limits pushes (3/wallet/hour), and sends FCM. Notification actions open the app — **no signature is ever requested from a notification**.
- **Quarantine:** flagged tokens are excluded from spend/payment options, never auto-moved or burned.

Full details: `docs/SCORING_MODEL.md`, `docs/ARCHITECTURE.md`.

## Limitations & known issues

- Widget refresh is ~15 min (Android background limits) — near-live, not real-time.
- Devnet tokens have no CoinGecko data; devnet USDC uses a labeled mainnet reference price. Other unmapped devnet mints show "No price" and default to Medium risk.
- Guardian is heuristic: false positives/negatives possible; cannot reliably detect all honeypot/sell-blocking behavior; not an audit.
- Third-party dApp transactions are out of Guardian reach.
- Monitor requires opt-in (public wallet address + FCM token sent to backend).

## Attribution

Market data by CoinGecko. Solana Mobile / Mobile Wallet Adapter by Solana Mobile.

## License

MIT (see LICENSE when added).

---

## Build status & verification (2026-12-07)

Verified locally in this workspace:

- Backend installs and compiles clean (`tsc --noEmit`, 0 errors); **26/26 Guardian unit tests pass** (`npm test` in `backend/`): band boundaries, overrides, fail-safe, canonical allowlist, fixture set, transaction checks.
- Backend boots on `:8787`; `/v1/health`, `/v1/risk/token`, `/v1/requests` (validation), and `/v1/prices` respond correctly. `/v1/prices?ids=solana&vs=usd` returned live CoinGecko data without a key (keyless path). Devnet-mint risk call correctly fell through to **Medium / limitedData** via the confidence fail-safe.
- App sources type-check clean (`npm run typecheck` in `app/`, 0 errors); signing is confined to `SigningGateway` per `scripts/check-signing-gateway.sh`.
- `.env.example` documents all variables; `.gitignore` excludes secrets; `.gitleaks.toml` present.

Not yet verified / not yet built (honest list):

- **Android APK never built** — no Android SDK/emulator in this environment. Native widget (Kotlin `AppWidgetProvider`, RemoteViews layouts, WorkManager refresh) is written but not compiled; manifest wiring documented in `app/android/ANDROID_WIDGET_SNIPPET.md`.
- **MWA integration is stubbed** — `app/src/lib/wallet.ts` throws until wired to the template's wallet adapter. `SigningGateway` logic is real; the MWA call path must be connected in the template.
- **FCM push is stubbed** — `backend/src/monitor/worker.ts` logs pushes instead of sending; no Firebase project configured. Local-notification fallback path documented but not built.
- **No payments/quote/QR/scan screens yet** — `app/src/screens/` currently has Dashboard only. Payment state machine, request/quote/settle UI, and QR flows are specified but unimplemented.
- **Storage layer** — backend uses in-memory maps for requests/alerts/cursors; spec calls for SQLite/Postgres. Restart loses state.
- **Monitor worker** runs with FCM stubbed and approximate delegate-delta detection; E6/E7 unimplemented; quiet hours not implemented.
- **Fixture mode** implemented in Guardian risk endpoint and fixtures file; fixture token creation script is a stub; no fixture mints recorded yet.
- **Screens for Alert detail, Revoke review, Quarantine, Settings, Request history, Connect/Onboarding** — not implemented.
- No release build, no signing keystore, no GitHub Release, no demo video.

Do not treat any Phase Definition of Done as satisfied until the corresponding
verification above is run on an emulator/device.

## Cut order (from the master spec, §11.1)

NFC → Split → widget size variants → history filters → Strict sensitivity →
Monitor E6/E7 → FCM→local fallback → WebSocket optimization.
Never cut: wallet connect/sign, the proxy, attribution, the `SigningGateway` rule,
core Guardian checks, fail-safe, disclaimer.
