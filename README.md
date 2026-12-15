# Pocket Spend

*Your crypto spending balance, protected.*

Native Android app for Solana Mobile (Seeker + any Android device) that combines:

1. **Tap-to-Settle Payments** — QR request/pay, settled in any token you hold, verified on-chain before the UI calls it "paid".
2. **Pre-Sign Transaction Risk Guardian** — every transaction Pocket Spend builds is scored before you sign; no data means the *safer* band, never fake precision.
3. **Live Wallet Threat Monitor** — server-side watching with push alerts + one-tap Revoke path.
4. **Your own CoinGecko watchlist** — a Markets screen you curate, with live prices, 24h/7d moves, market cap, volume, and trending Solana pools.

> **Disclaimer:** Pocket Spend's security checks are automated heuristics that use public market data and on-chain information. They are not a security audit, cannot detect every scam, and are not financial advice. Always verify before you sign.

**Primary network: Solana Devnet.**

**Live backend (alwaysdata, verified 2026-12-15):** `https://pocket-spend.alwaysdata.net` — e.g. `GET /v1/health`, `GET /v1/prices?ids=solana&vs=usd`.

---

## Repo layout

```
pocket-spend/
├── app/                      # Expo / React Native app source (screens, libs, components)
│   └── src/
│       ├── screens/          # Dashboard, PayReview, Markets, CreateRequest, History, Alerts, Settings…
│       ├── lib/              # api (proxy clients), SigningGateway, wallet adapter, deeplinks
│       └── components/       # RiskCard, HoldToConfirm, CriticalOverride
├── template-patches/         # Files copied into the Solana Mobile template host
│   └── src/app/spend/        # Spend route (MWA adapter registration, router)
├── backend/                  # Hono proxy: prices/markets, portfolio valuation, Guardian,
│   └── src/                  # requests + settle verification, monitor worker
├── docs/                     # ARCHITECTURE, SCORING_MODEL, COINGECKO, DEPLOY, RELEASE, DEMO_SCRIPT, LOCAL_DEV
├── scripts/                  # Build/release helpers, signing-gateway check
└── .env.example
```

The runtime host is the official Solana Mobile template (`expo-kit-wallet`), which owns the MWA session; this repo's `app/` code is copied in. See **Quick start**.

## Quick start

### Backend (proxy + Guardian + Monitor)

```bash
cd backend
npm install
cp ../.env.example .env        # set SOLANA_CLUSTER, SOLANA_RPC_URL, COINGECKO_API_KEY (optional but raises rate limits)
npm run dev                    # http://localhost:8787
npm test                       # Guardian unit tests
curl http://localhost:8787/v1/health
```

### App

```bash
# 1) Scaffold the runtime host
npx solana-mobile@latest create pocket-spend-app --template expo-kit-wallet

# 2) Copy this repo's app code into it:
#    app/src/{lib,screens,components} and template-patches/src/app/spend/index.tsx

# 3) Run on emulator/device (requires JDK 17+, Android SDK, Expo)
cd pocket-spend-app && npm install && npx expo run:android
```

Install **Fake Wallet** on the emulator/device for the test loop. Create a **devnet-only** wallet — never use a mainnet seed phrase. Airdrop devnet SOL (if the RPC faucet is closed, use https://faucet.solana.com). Note: Fake Wallet is third-party; if it returns a signature that never reaches the cluster, the transaction never broadcasts — see Known issues.

Step-by-step local runbook: [`docs/LOCAL_DEV.md`](docs/LOCAL_DEV.md)

### Fixture mode (Guardian demo without mainnet data)

```bash
# In backend/.env: DEMO_FIXTURE_MODE=true
npm run dev
# POST /v1/risk/token with a fixture mint returns labeled demo data.
```

## How CoinGecko is used

CoinGecko supplies **inputs** (price, liquidity, pools, trades, age, listings). Pocket Spend's Guardian computes the **score**. CoinGecko does not return a risk verdict. All calls go through the backend proxy — the API key never ships in the app, and every screen showing CoinGecko-derived data carries "Data by CoinGecko".

- **Valuation:** `/simple/price`, `/simple/token_price/solana`, `/coins/solana/contract/{address}` (30s cache).
- **Markets screen:** `GET /v1/markets` → `/coins/markets` for a user-curated Solana watchlist (price, 24h/7d change, market cap, volume) + GeckoTerminal `/networks/solana/trending_pools` (LP depth, 24h volume/change). `GET /v1/markets/search?q=…` → `/search` (top 10 with market-cap rank) for the in-app picker. Watchlist persists on-device (SecureStore); first launch defaults to SOL, USDC, BONK, JUP, WIF.
- **Guardian (G1–G12):** onchain token/pool/trades/OHLCV under `/onchain/networks/solana/...` (keyed plans) or keyless GeckoTerminal (`api.geckoterminal.com/api/v2`) as fallback. See `docs/SCORING_MODEL.md`.
- **Monitor (M1–M7):** trending/new pools, batch token prices, pool metrics for held tokens.

In production this proxy is deployed on alwaysdata (free plan) against CoinGecko's **Analyst** tier; verified live with `stale:false` (see Verification).

## How Solana Mobile is used

- **MWA** for all wallet interaction; signing is confined to `SigningGateway` — the only MWA call site (`scripts/check-signing-gateway.sh`).
- **Fake Wallet** for emulator/device testing. **Seed Vault** on Seeker when available.
- The template adapter (`template-patches/src/app/spend/index.tsx`) registers `wallet.signAndSend …` with the app's `walletClient`; the gateway hashes and re-checks the exact message the user sees before any signature is requested.

## Security features (summary)

- **Guardian pipeline:** local decode → assessment (CoinGecko + RPC) → rule-based score (0–100) → band (Low/Medium/High/Critical) → plain-English reasons → UI tier gate → re-check before signing (message-hash binding, 60s freshness).
- **Fail-safe:** missing data *raises* risk, never lowers it. An unavailable check never produces a green shield — see the in-app "Limited data — showing the safer warning level" band on devnet.
- **Threat Monitor:** server-side worker polls RPC per registered wallet (~60s active / 5min idle), detects events, dedupes, rate-limits pushes. No signature is ever requested from a notification.
- **Quarantine:** flagged tokens are excluded from spend/payment options, never auto-moved or burned.

## Verification (2026-12-15)

**On-device, devnet, this exact build:**

- Release APK built (incremental `assembleRelease` ~57s with warm cache; clean builds ~4.5 min), signed with a release keystore, installed via `adb install -r`.
- Wallet connected via Fake Wallet; address displayed with **Copy** button (added to kill error-prone screenshot transcription).
- **Payment verified on-chain:** $1.00 request paid; app outcome "✓ Payment verified on-chain"; devnet ledger shows payment signature `55yr5dQmXeAYVKcJ…` finalized with no errors (self-payment fee 5,000 lamports; balance moved exactly by the fee).
- Settle verification is real: the backend re-checks recipient delta + memo binding before showing paid; earlier oversized test ($44.00) is kept as an honest failure case — see Known issues.
- Guardian renders honest partial data in production: `risk/token` → `INSUFFICIENT_DATA` with `token_age`, `holder_distribution`, `rpc` missing → **Medium 10/100** with the amber "limited data" band (liquidity resolves via GeckoTerminal; never green on missing data).
- Markets screen verified end-to-end: prod `/v1/markets` (SOL $55.9, 8 trending pools, `stale:false`), `/v1/markets/search?q=jito` → JTO/MojitoSwap/Jito Staked SOL; custom `ids=` lists return fresh data; watchlist add/remove persists on-device.

**Backend:** `tsc --noEmit` clean; prod serves on alwaysdata (`npm start` → tsx). All responses enveloped (`{ data, meta }` / `{ error }`); 30–300s TTL caches with stale-on-failure; CoinGecko responses normalized (numeric strings → numbers).

## Build status & known issues (honest)

Hard-won, kept because a hackathon judge shouldn't have to rediscover them:

- **"Sent — still confirming" but nothing on the cluster:** Fake Wallet (third-party) returned a signature that never broadcast — the $44 test is the preserved example (balance unchanged; no signature on devnet/testnet/mainnet). The later $1 test with the wallet's simulate/send path enabled broadcast correctly (signature `55yr5dQmXeAY…`). If a payment never confirms, suspect the wallet's send path first, not the ledger.
- **Devnet has no CoinGecko data**; SOL is priced from mainnet market data. Unmapped devnet mints show "No price" and default to Medium risk.
- Guardian is heuristic; cannot detect every honeypot/sell-block; not an audit; devnet coverage is partial by nature.
- Widget (Kotlin AppWidgetProvider + SharedPreferences bridge) is scaffolded (`src/lib/widgetBridge.ts`) but not compiled into the APK; the in-app spend card is the working surface today.
- Camera QR scanning is not wired — Pay pastes the request link.
- FCM is a stub (`console.log` in the monitor worker); no Firebase project configured.
- Monitor opt-in requires FCM token; prod DB is fresh SQLite on alwaysdata (free plan — resets possible).
- Third-party dApp transactions are out of Guardian reach by design.

## 1-Dec onwards — what changed

Since 2026-12-01 the project went from "code in a repo" to "verified on-device against production":

- **2026-12-15 — Production backend on alwaysdata** (free, no card): proxy deployed, restarted under panel control, public over HTTPS. Prices verified `stale:false` (SOL ≈ $55.6→$55.9 during the session); risk endpoint verified returning honest `INSUFFICIENT_DATA` band instead of fabricated confidence.
- **2026-12-15 — CoinGecko Analyst key wired** via panel environment (never committed); all market data flows through the proxy; app carries "Data by CoinGecko" attribution throughout.
- **2026-12-15 — Copy button in-app** (expo-clipboard) replacing screenshot-based address sharing.
- **2026-12-15 — First verified on-chain payment through the full loop** (CoinGecko quote → Guardian gate → MWA sign → devnet → backend settle verification → "Payment verified on-chain"). Tx: `55yr5dQmXeAYVKcJ…` (devnet).
- **2026-12-15 — Markets feature**: user-customizable watchlist (was a hardcoded list, rejected in review), CoinGecko `/coins/markets` + onchain trending pools via GeckoTerminal, new proxy routes `/v1/markets` + `/v1/markets/search`, auto-refresh 30s, stale-data banner, on-device persistence via SecureStore.
- **2026-12-15 — Pay outcome screen gained "← Back to dashboard"** (previously a dead-end after payment).
- **2026-12-15 — Fake Wallet send-path diagnosed** (see Known issues); the $44.00 no-show is documented rather than buried.
- **Markets, README, demo script rebuilt**; demo script updated to feature the Markets screen.

Earlier (Nov–early Dec): Solana Mobile template integration, MWA adapter registration via `@wallet-ui/react-native-kit`, SigningGateway enforcement, Guardian engine (26 tests), settle verification (8 tests), Monitor dedupe/rate-limit (9 tests) — all retained unchanged and still passing.

## Attribution

Market data by CoinGecko (including onchain data via GeckoTerminal). Solana Mobile / Mobile Wallet Adapter by Solana Mobile.

## License

MIT — see [LICENSE](LICENSE).
