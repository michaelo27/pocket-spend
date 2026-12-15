# Pocket Spend — 3-minute demo script (Long Tail Seeker)

Target length ≤ 3:00. Screen record on the device/emulator. One take, no cuts.

## 0:00–0:12 — Hook (12s)
Narration: "Pocket Spend — your crypto spending balance, protected. A fiat-first Solana mobile wallet with a live risk Guardian, powered by CoinGecko."

Shot: App icon → Connect screen (DEVNET badge, Connect wallet CTA).

## 0:12–0:35 — Connect + Dashboard (23s)
Actions: Tap Connect → approve in Fake Wallet → Dashboard appears.

Shot: Indigo balance card (👁 toggles), **Copy** button on the address card (tap → "Copied ✓"), DEVNET pill, holdings, activity.

Narration: "Your whole spend in one fiat-first card. Balances hidden by default — privacy in stores. CoinGecko sets the prices."

## 0:35–1:05 — Markets: your own watchlist (30s)
Actions: Tap **Markets** → show live list (SOL, USDC, BONK, JUP, WIF with 24h change pills) → tap **Edit** → type "jito" → **+ Add** → **Done** (list now includes JTO).

Shot: watchlist rows (price, 24h pill, MCap, Vol), trending Solana pools section below.

Narration: "Live CoinGecko market data, proxied through our backend — the key never ships in the app. This watchlist is yours: edit it, it persists on-device. Trending Solana pools come from CoinGecko onchain data."

## 1:05–1:35 — Request → Pay review (30s)
Actions: back arrow → Dashboard → **Request** → type 1.00 USD → Create → QR appears. Tap **Pay** → paste the link.

Shot: Pay review — token, amount (≈ $1 at the CoinGecko rate, 60s countdown chip), network fee, Available-to-Spend impact.

Narration: "The request builds a deep link. CoinGecko sets the rate; the quote expires in 60 seconds."

## 1:35–2:05 — The Guardian (30s)
Shot: Risk card — Medium band, icon + text, "Limited data — showing the safer warning level", "Data by CoinGecko". Tick the acknowledgment.

Narration: "Before anything signs, the Guardian scores the token — liquidity from GeckoTerminal, plus pool and history signals. No data means the safer band. Never fake precision."

## 2:05–2:35 — Sign + on-chain proof (30s)
Actions: Tap Pay → approve in Fake Wallet → outcome screen: **"✓ Payment verified on-chain"** → **← Back to dashboard**.

Shot: Fake Wallet approval → outcome banner → History → tx `55yr5dQmXeAYVKcJ…` finalized on Solana Explorer (devnet).

Narration: "Signed inside your wallet — keys never leave it. The backend verifies the transfer on-chain — recipient delta, memo binding — before the app says paid."

## 2:35–2:50 — Failure modes (15s)
Shot: Alerts screen — "No alerts. Shield is protecting you."

Narration: "High risk means a hold-to-pay. Critical means blocked — no signature, ever, without a typed override that gets logged."

## 2:50–3:00 — Close (10s)
Narration: "Pocket Spend: payments, a CoinGecko-powered Guardian, and your own market watchlist — live on devnet today. Built for the Solana Seeker."

Shot: Dashboard → PS mark. End card: repo URL + https://pocket-spend.alwaysdata.net
