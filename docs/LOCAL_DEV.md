# Local Development & Testing Runbook — Pocket Spend

Everything below was verified against Solana Mobile CLI **0.6.0** and Solana Mobile docs (Oct/Nov 2026) where marked ✅. Commands you run, in order. Paths assume repo at `pocket-spend/`.

**Critical constraints, so you don't burn time:**
- Expo Go will NOT work — MWA needs native modules. You need a development build (`expo run:android`). ✅
- Android SDK + an emulator/device are mandatory for anything wallet-related. The emulator loop-back to your host backend is `http://10.0.2.2:8787` (not `localhost`). ✅
- "Connect does nothing" on the emulator almost always means **no MWA wallet installed**. Install Mock MWA Wallet (a.k.a. Fake Wallet) — see Step 4. ✅
- This repo's `app/` is source, not a finished app. The runtime host is the template you scaffold in Step 3; you copy our screens/libs into it.

---

## 0. What you need installed (once)

| Tool | Version | Check |
|---|---|---|
| Node.js | ≥ 20 (this machine: v20.20.2) ✅ | `node -v` |
| JDK | 17+ (Android Studio's bundled JDK is fine; this machine has OpenJDK 21) | `java -version` |
| Android Studio | latest (Hedgehog+) — provides SDK, emulator, `adb` | — |
| Android SDK cmdline-tools, platform-34/35, build-tools | via Android Studio → SDK Manager | `sdkmanager --list` or SDK Manager UI |
| `ANDROID_HOME` env var | points at `~/Android/Sdk` (Linux) / `~/Library/Android/sdk` (macOS) | `echo $ANDROID_HOME` |
| Rust + Solana CLI (for fixture tooling only) | `agave-install init stable` or Anza installer | `solana --version` |
| Git | any | `git --version` |

This Linux box currently has **no Android SDK** — that's the first thing to fix.

**Install Android SDK (headless, no Studio UI needed):**
```bash
# Command line tools (Linux x86_64). Adjust for macOS (darwin).
cd ~ && mkdir -p Android/cmdline-tools && cd Android/cmdline-tools
curl -fLO https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip
unzip -q commandlinetools-linux-11076708_latest.zip && mv cmdline-tools latest
export ANDROID_HOME=$HOME/Android
export PATH=$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH
echo 'export ANDROID_HOME=$HOME/Android' >> ~/.bashrc
echo 'export PATH=$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH' >> ~/.bashrc

yes | sdkmanager --licenses
sdkmanager "platform-tools" "platforms;android-35" "build-tools;35.0.0" "emulator" "system-images;android-35;google_apis;x86_64"
```

Or just install Android Studio and let it manage the SDK. Either works.

**Verify the whole toolchain:**
```bash
npx solana-mobile@latest doctor   # reports what's missing, with fixes
```

---

## 1. Start the backend (2 minutes)

```bash
cd pocket-spend/backend
npm install
cp ../.env.example .env
# Minimum edits in .env for local dev:
#   COINGECKO_API_KEY=...               (optional — /v1/prices works keyless via demo tier; Guardian market data benefits from a key)
#   DEMO_FIXTURE_MODE=true              (recommended for the Guardian demo — labeled fixture data)
#   SOLANA_RPC_URL=https://api.devnet.solana.com
npm test          # expect: 43 passed
npm run dev       # http://localhost:8787
```

In another terminal:
```bash
curl -s localhost:8787/v1/health
# → {"data":{"status":"ok","cluster":"devnet","fixtureMode":...},...}
```

The backend is also runnable with the pre-built file: `backend/data/pocketspend.db` holds a 5.00 USD demo request if you kept the last run — delete it for a clean slate: `rm -rf backend/data/`.

---

## 2. (Optional) Get a CoinGecko key

Demo/Analyst plans: https://www.coingecko.com/en/api → put key in `backend/.env` as `COINGECKO_API_KEY` (free tier works for development). Without a key, `/v1/prices` still works (demo/keyless tier) but `/v1/risk/token` market inputs are best-effort and the fail-safe will often report "Limited data" (which is correct behavior — it never shows green when data is missing).

---

## 3. Scaffold the app shell and copy our code in

Our `app/` is the source of truth for screens/libs, but MWA lives in the template:

```bash
cd ~
npx solana-mobile@latest create pocket-spend-app --template expo-kit-wallet
# CLI 0.6.0 verified: template id exists; create is interactive unless both args are given.

cd pocket-spend-app/android 2>/dev/null || true
```

Then merge this repo's code:
```bash
REPO=~/pocket-spend   # adjust
TPL=~/pocket-spend-app

# 1. App source (overwrite the template's defaults)
cp $REPO/app/App.tsx $REPO/app/index.ts $REPO/app/app.json $TPL/
mkdir -p $TPL/src
cp -r $REPO/app/src/screens $REPO/app/src/lib $REPO/app/src/components $TPL/src/

# 2. Android: widget + deep-link intent filter (see ANDROID_WIDGET_SNIPPET.md)
cp $REPO/app/android/app/src/main/kotlin/com/pocketspend/widget/PocketSpendWidgetProvider.kt \
   $TPL/android/app/src/main/java/com/pocketspend/widget/PocketSpendWidgetProvider.kt 2>/dev/null || {
     mkdir -p $TPL/android/app/src/main/kotlin/com/pocketspend/widget
     cp $REPO/app/android/app/src/main/kotlin/com/pocketspend/widget/PocketSpendWidgetProvider.kt $TPL/android/app/src/main/kotlin/com/pocketspend/widget/
   }
cp $REPO/app/android/app/src/main/res/layout/widget_spending_power.xml       $TPL/android/app/src/main/res/layout/ 2>/dev/null || mkdir -p $TPL/android/app/src/main/res/layout && cp $REPO/app/android/app/src/main/res/layout/widget_spending_power.xml $TPL/android/app/src/main/res/layout/
mkdir -p $TPL/android/app/src/main/res/xml $TPL/android/app/src/main/res/drawable
cp $REPO/app/android/app/src/main/res/xml/widget_spending_power_info.xml     $TPL/android/app/src/main/res/xml/
cp $REPO/app/android/app/src/main/res/drawable/widget_background.xml         $TPL/android/app/src/main/res/drawable/

# 3. Merge AndroidManifest.xml: add the <receiver> + intent-filter from
#    $REPO/app/android/ANDROID_WIDGET_SNIPPET.md (pocketspend:// scheme, widget provider)

# 4. Dependencies
cd $TPL && npm install
npm install react-native-qrcode-svg react-native-svg expo-crypto expo-secure-store
```

**Wire the wallet (the one real code step):**
Template ships `useWallet`-style MWA wiring (check `src/` for the template's wallet hook — names differ between template versions). In `src/lib/wallet.ts` replace the three throwing stubs with calls into the template's wallet context:
- `connect()` → template's authorize flow (MWA `transact(...wallet => wallet.authorize(...))`)
- `signAndSend()` → template's sign-and-send (goes **only** through `SigningGateway` — keep it that way; `npm run check:signing` enforces it)
- `deauthorize()` on disconnect

`SigningGateway` stays as-is. Do not add any other MWA call site — the lint gate will fail CI.

---

## 4. Emulator + Fake Wallet (the MWA test bench)

```bash
# One-time: create + boot a tuned AVD, then install the mock wallet. ORDER MATTERS.
npx solana-mobile@latest emu create pocket_phone --device pixel_9 --start --tune
npx solana-mobile@latest device install fakewallet     # needs the emulator booted; cached under ~/.cache/solana-mobile/apks/

# Verify:
npx solana-mobile@latest device list                   # shows the emulator, state=device
```

If `device install fakewallet` fails: is the emulator actually booted (`adb devices`)? Cold boot it: Android Studio → Device Manager → Wipe/Cold Boot, or `npx solana-mobile@latest emu start pocket_phone --tune`.

**Sensible emulator settings:** Pixel 6+ profile, API 34/35, x86_64 image, ≥4 GB RAM, GPU host mode. If on WSL2: enable nested virtualization or use a physical device over USB debugging.

---

## 5. Point the app at devnet + your backend, build, and run

App `.env` (template root):
```bash
EXPO_PUBLIC_BACKEND_BASE_URL=http://10.0.2.2:8787   # emulator → host loopback
EXPO_PUBLIC_SOLANA_CLUSTER=devnet
EXPO_PUBLIC_SOLANA_RPC_URL=https://api.devnet.solana.com
```

Physical device instead of emulator:
```bash
# USB debugging on, then:
hostname -I        # or: ipconfig getifaddr en0  (macOS)
# Use http://LAN_IP:8787 and add `adb reverse tcp:8787 tcp:8787`? No —
# adb reverse makes the PHONE treat localhost:8787 as the host. Use:
adb reverse tcp:8787 tcp:8787
EXPO_PUBLIC_BACKEND_BASE_URL=http://localhost:8787
```

Build & run:
```bash
cd ~/pocket-spend-app
npm run android        # expo run:android — builds debug APK, installs on running emulator, starts Metro
```

First build takes several minutes (Gradle). Keep the emulator running; the app hot-reloads on file changes.

---

## 6. Fund a devnet wallet + create fixture tokens

**Fake Wallet** generates its own keypair on first launch (dev-only, reset on exit). To import a known key instead: clone `https://github.com/solana-mobile/mock-mwa-wallet`, set `privateKey=<BASE58_SECRET>` in `local.properties`, rebuild. ⚠️ Dev key only — never a mainnet secret.

Airdrop SOL (devnet faucet limits are real — ~2 SOL per request):
```bash
solana config set --url devnet
solana airdrop 2 <YOUR_WALLET_ADDRESS> --url devnet
# If the faucet rate-limits: https://faucet.solana.com/ (web, needs GitHub login sometimes)
```

**Fixture tokens for the Guardian demo** (Appendix D): easiest is the spl-token CLI with a devnet keypair:
```bash
spl-token create-token --decimals 6                                # mint-authority fixture (keeps mint authority)
spl-token create-token --decimals 6 --freeze-authority <PUBKEY>    # freeze-authority fixture
# Token-2022 permanent-delegate fixtures: use @solana/spl-token JS or the Token-2022 CLI path; record mints
spl-token create-account <MINT>
spl-token mint <MINT> 1000000
```
Record every fixture mint in `backend/src/fixtures/index.ts`. Then in `backend/.env` set `DEMO_FIXTURE_MODE=true` and restart — `/v1/risk/token` returns the labeled fixtures and the pay flow demos Critical/High bands.

**Verification loop for every demo transaction:** `https://explorer.solana.com/tx/<sig>?cluster=devnet`

---

## 7. The test script (what "working" means today)

1. Backend running (`curl localhost:8787/v1/health` → ok). Emulator booted, Fake Wallet installed.
2. Launch app → "Connect wallet" → MWA hands off to Fake Wallet → authorize → dashboard shows your address + devnet banner.
3. Tap **Request** → enter 5.00 → Create → QR renders. On a **second device** (or the emulator browser) open the link, or paste it into **Pay** on device 2.
4. Pay flow: review screen shows amount, token, CoinGecko rate + timestamp, fee, risk card. Low risk → Pay → wallet signs → success; backend marks the request PAID only after on-chain verification (watch backend log).
5. Guardian demo: with `DEMO_FIXTURE_MODE=true`, pay toward an impersonation fixture mint → Critical card, blocked path; override requires typed phrase + 10s hold (logged). An unlimited-delegate fixture → High, 3s hold.
6. Widget: long-press home screen → Widgets → Pocket Spend → add; shows value + shield. Refresh via in-app Refresh + (after WorkManager wiring) ~15 min cadence.
7. Alerts: register device for monitoring (app prompts once after connect), trigger E4 (fresh delegate) — push stub logs on backend; alert appears in feed; **Revoke** opens review screen → Guardian → sign → delegate disappears → alert auto-resolves next cycle.
8. Negative tests: kill wallet mid-connect (→ clear auth, back to connect screen), toggle airplane mode (→ cached values + Offline/Stale badges), set `COINGECKO_API_KEY` to garbage (→ backend serves stale / "Limited data", never green shield), expire a request and try to pay it (→ "Request expired"), reuse a paid QR (→ "already paid").

---

## 8. Troubleshooting matrix

| Symptom | Cause / fix |
|---|---|
| Expo Go shows nothing / blank | Wrong runtime. Use `expo run:android` (development build). ✅ |
| Connect button does nothing | No MWA wallet on device → `npx solana-mobile@latest device install fakewallet`. Check `adb logcat`. |
| App can't reach backend (network error) | Using `localhost` on emulator. Use `10.0.2.2:8787`, or `adb reverse` + `localhost` for USB device. Backend must bind `0.0.0.0` (it does). |
| "Limited data" everywhere in Guardian | No CoinGecko key or rate-limited → add key; verify `curl "localhost:8787/v1/prices?ids=solana&vs=usd"` returns data. |
| Widget doesn't appear / shows stale | Widget needs a build with the manifest receiver + a snapshot write via WidgetBridge; debug via `adb logcat -s PocketSpendWidgetProvider`. |
| `npx solana-mobile doctor` red | Fix what it reports before anything else. Use `--verbose` for paths. |
| Fake Wallet resets my wallet | By design (no persistent key). Import a dev key via `local.properties` if you need a stable address. |
| 429 from CoinGecko | Expected without a key at high volume; proxy serves stale with `meta.stale:true` — check "Prices delayed" label in app. |
| Gradle OOM / daemon issues | `org.gradle.jvmargs=-Xmx4g` in `android/gradle.properties`; close the emulator's other apps. |
| WSL2 emulator won't start | Use WSL2 + Windows Android Studio SDK, or test on a physical device with `adb`. |

---

## 9. Where to go when stuck

- Solana Mobile docs: https://docs.solanamobile.com (dev setup, MWA, dApp Store submission requirements)
- MWA template source: gh `solana-mobile/templates` → `mobile/expo-kit-wallet`
- `npx solana-mobile@latest playground` — isolates wallet-vs-app bugs (if the playground can't sign, it's the wallet/device, not our code)
- Repo references: `README.md` (status matrix), `docs/ARCHITECTURE.md`, `docs/SCORING_MODEL.md`, `docs/DEMO_SCRIPT.md`, `AGENTS/spec` as captured in README

---

## 10. Honest status: what this gets you vs. what's still missing

This runbook gets the **backend + app building and the core loop running on an emulator**. It does not magically complete the app. Still open (see README "Build status"): real MWA wiring in `wallet.ts`, real transaction construction in `lib/tx.ts` + `PayReview` (currently placeholder bytes — Guardian scoring of the real message needs the built message hash), `expo-camera` QR scanning, FCM/local-notification wiring, E1/E2 incoming-mint detection, quarantine UI/section, fixture token creation + mints recorded, WorkManager widget refresh implementation, signed release APK, and the 3-minute demo video.

Fastest path to a submittable demo: Steps 0–7, wired MWA + tx builder, fixture mode for the Guardian acts, camera scan last if time is short (deep-link paste path works end-to-end without it).
