# 3-Minute Demo Script (Section 10.3)

Fixture mode on (`DEMO_FIXTURE_MODE=true` in backend `.env`), two Fake Wallet instances.

| Time | Segment |
|---|---|
| 0:00–0:15 | Pitch: "Your crypto spending balance, protected." Dashboard tour: hero card, Available to Spend, 24h change, shield. |
| 0:15–0:35 | Connect via Fake Wallet (devnet). Set preferred fiat. Devnet banner visible. |
| 0:35–0:55 | Add the widget. Show value, shield, Refresh, tap to open dashboard. |
| 0:55–1:10 | Requester: create $5 request, show QR (share/copy). |
| 1:10–1:40 | Payer scans → conversion + CoinGecko timestamp → risk card **Low** → sign → success animation. Available to Spend drops. |
| 1:40–2:05 | **Guardian in action:** impersonation fixture → **Critical** (blocked; show override path with 10s hold + typed confirmation, logged) or unlimited-delegate fixture → **High** (3s hold-to-confirm). Plain-English reasons on the card. |
| 2:05–2:25 | **Threat Monitor:** push for new delegate (register fixture wallet → E4) or dust token (E2). Tap **Revoke** → review screen → Guardian runs → MWA signs. Shield returns to Protected. |
| 2:25–2:45 | Both widgets/histories update; explorer link + assessment ID shown in history entry. |
| 2:45–3:00 | Disconnect/reconnect briefly. Mention CoinGecko (proxy, attribution) + Solana Mobile (MWA, Fake Wallet/Seed Vault). Show disclaimer. Close. |

Reminders: notifications never trigger signatures; Revoke/View open app screens only.
Fixture data is labeled "Demo fixture data" — never present it as live market data.
