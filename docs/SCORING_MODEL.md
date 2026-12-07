# Guardian Scoring Model (v1)

Transparent, rule-based. CoinGecko supplies inputs; Pocket Spend computes the score.
On-chain RPC reads are primary for authority/extension checks.

## Bands (Standard sensitivity)

| Score | Band |
|---|---|
| 0–19 | Low |
| 20–44 | Medium |
| 45–69 | High |
| 70–100 | Critical |

Strict sensitivity lowers each threshold by 10.

## Factors (points)

| Factor | Points |
|---|---|
| Mint authority active (non-canonical) | 20 |
| Freeze authority active (non-canonical) | 15 |
| Dangerous Token-2022 extension | 25 |
| Token age <24h / <7d / <30d | 15 / 8 / 3 |
| Liquidity <$5k / <$50k / <$250k | 20 / 12 / 5 |
| Position >10% of pool reserve | 10 |
| Volume-to-liquidity >20× | 8 |
| Top-10 holders >50% / >30% | 15 / 8 |
| Sell pressure (>70% sells, 50+ trades) | 10 |
| Price drop >50% in 1h / 24h | 15 / 10 |
| Top-3 traders >60% of volume | 8 |
| Impersonation | 40 |
| No listing and no pools | 15 |
| Unlimited delegate to unknown | 25 |
| Any delegate to unknown | 8 |
| SetAuthority to unknown | 30 |
| Unknown programs | 15 each, max 30 |
| CloseAccount not owned | 15 |
| Transfer to never-seen, >50% balance | 10 |
| Insufficient data | 10 |

Total capped at 100.

## Overrides (raise only)

- Impersonation → Critical
- Unlimited delegate to unknown → at least High
- SetAuthority to unknown on held mint → Critical
- 2+ independent High-severity factors → at least High
- Dangerous extension on token being received → at least High

## Fail-safe (Unknown is not safe)

- CoinGecko down, RPC up → min Medium, "Limited market data"
- Both down → min High for transfers/approvals
- No market data (devnet/new) → min Medium
- Confidence Low + computed Low → display Medium
- Assessment >60s old or hash changed → re-run before signing

## UI tiers

- Low: green card, standard button, no extra tap
- Medium: amber card, top reasons, checkbox
- High: orange card, all reasons, 3s hold-to-confirm + checkbox, logged
- Critical: red full-screen, blocked by default; override via 10s hold + typed confirmation, logged `OVERRIDE_CRITICAL`

## Canonical allowlist

Built at runtime from CoinGecko platform mapping with a static fallback
(SOL, USDC, USDT, PYUSD, JUP, BONK, WIF…). Canonical mints skip mint/freeze
penalties; facts still reported.

## Limitations

Heuristic only. False positives/negatives possible. Cannot reliably detect
all honeypot/sell-blocking behavior. Does not cover third-party dApp txs.
Not a security audit, not financial advice.
