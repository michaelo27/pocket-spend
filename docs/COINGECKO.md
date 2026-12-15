# How Pocket Spend leverages CoinGecko

Every market-data input in Pocket Spend is served by CoinGecko (through our backend proxy).
The API key never ships in the app; the device talks only to our backend.

## Architecture

```
App (React Native)  ──HTTPS──►  Backend (Hono, alwaysData)  ──HTTPS──►  CoinGecko / GeckoTerminal
   no keys aboard                     API key server-side only
```

Implementation: `backend/src/lib/coingecko.ts` — every call goes through `fetchJson`,
which adds the key header, handles 429 (`Retry-After`) and serves TTL-cached responses
(`marketCache`, `priceCache`, `metadataCache`) on upstream failure.

## Where CoinGecko is used

| CoinGecko endpoint | Used for | Code path | Shown to user in |
|---|---|---|---|
| `GET /simple/price` | SOL price + 24h change | `getSimplePrice` → `/v1/prices` | Dashboard balance, `Updated … · Data by CoinGecko` |
| `GET /simple/supported_vs_currencies` | Fiat list | `getSupportedVsCurrencies` → `/v1/fiat/currencies` | Settings fiat picker |
| `GET /simple/token_price/solana` | Token prices by mint | `getTokenPricesByMint` → `/v1/tokens/prices` | Portfolio valuation |
| `POST /v1/portfolio/valuation` route | Balance × price | `routes/valuation.ts` | Dashboard hero balance + Available to Spend |
| `GET /simple/price` (via requests route) | Live SOL/fiat rate at quote time | `/v1/requests/:id/quote` (rounds **up**, 60s expiry) | Pay review screen |
| `GET /coins/solana/contract/{mint}` | Listed? / name / symbol / metadata | `getCoinByContract` → `POST /v1/risk/token` | Risk card source line |
| `GET /onchain/networks/solana/tokens/{mint}` | Liquidity, mcap, price, age | `getOnchainToken` → `POST /v1/risk/token` | Guardian score factors (G-liquidity, G-market-cap, G-age) |
| `GET /onchain/…/tokens/{mint}/pools` | Pool count / DEX spread | `getOnchainTokenPools` | Guardian factor G-pools |
| `GET /onchain/…/pools/{pool}/trades` | Wash/burst trade patterns | `getOnchainPoolTrades` | Guardian factor G-trades |
| `GET /onchain/…/pools/{pool}/ohlcv/{tf}` | Price anomalies | `getOnchainPoolOhlcv` | Guardian factor G-ohlcv |
| `GET /onchain/…/trending_pools` / `new_pools` | Trend context | `getTrendingPools` / `getNewPools` | Guardian trending factor |
| CoinGecko `/search`-style impersonation guard | Symbol vs mint mismatch | `canonicalAllowlist.isImpersonation` | Risk card factor G-impersonation |

Guardian bands: Low / Medium / High / Critical with plain-English reasons; **CoinGecko
itself never returns a verdict** — Pocket Spend computes the score from CG inputs.
Missing/failed CG data ⇒ `marketUnavailable` ⇒ the engine deliberately returns the
safer, higher band ("limited data" badge on the risk card). No fabricated numbers.

Devnet caveat: devnet mints generally have no CoinGecko coverage — devnet USDC uses a
labeled mainnet reference price; other unknown mints show **No price** and use the
cautious band. This is expected and disclosed in the README.

## Plans and keys (hackathon Analyst access)

- Onchain endpoints above are **Pro API** only. Demo/public keys return `401` on them.
- Correct wiring for the hackathon Analyst key:
  `COINGECKO_API_BASE=https://pro-api.coingecko.com/api/v3`
  `COINGECKO_API_KEY_HEADER=x-cg-pro-api-key`
  `COINGECKO_API_KEY=<your Analyst key>`
- Keyless prices only: `https://api.coingecko.com/api/v3` without a key header.
- README overstates a keyless GeckoTerminal "fallback" — path shapes differ; treat Pro key as required for full Guardian inputs.

## How a judge can verify in 60 seconds

```bash
# Live price (public)
curl "https://pocket-spend.alwaysdata.net/v1/prices?ids=solana&vs=usd"
# → { "data": { "solana": { "usd": … } }, "meta": { "source": "coingecko", "stale": false } }

# Live fiat list (public)
curl "https://pocket-spend.alwaysdata.net/v1/fiat/currencies"

# Guardian token assessment (verbose CG data source in meta)
curl -X POST "https://pocket-spend.alwaysdata.net/v1/risk/token" \
  -H 'Content-Type: application/json' \
  -d '{"mint":"So11111111111111111111111111111111111111112","context":"pay"}'
# → expect meta.source: "coingecko" and CG market factors in the reasons once the Analyst key is set
```

## Status

- [x] Backend proxy implemented (`backend/src/lib/coingecko.ts`) with caching + 429 handling
- [x] Prices, fiat currencies, valuation, quotes — live in production (verified 2026-12-15)
- [x] Guardian onchain factors implemented — **degraded until the Analyst key is wired on alwaysData** (returns cautious "limited data" band, never fake data)
- [ ] Wire `COINGECKO_API_KEY` (Analysis/Pro base) on alwaysData and restart — owner action
