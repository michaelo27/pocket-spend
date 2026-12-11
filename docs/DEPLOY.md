# Pocket Spend — Deploying the backend (alwaysdata, free, no card)

The backend is a single Node.js process (Hono + better-sqlite3). It needs no
code changes to run on alwaysdata's free plan (1 GB SSD, 256 MB RAM, persistent
disk — fine for a demo or low-traffic deployment).

## 0. Prerequisites

- An alwaysdata account (free plan). Signup asks for email only — no card.
- The backend source tree.
- OpenSSH (Windows 10/11 has `ssh`/`scp` built in).

## 1. Create the SSH user (alwaysdata panel)

Panel → **SSH** → add a user, set a password. Note the SSH host shown, e.g.
`ssh-XXX.alwaysdata.net`.

## 2. Upload the backend

From the machine that holds this repository:

```powershell
cd backend
tar -a -c -f ..\pocket-spend-backend.tgz src package.json package-lock.json tsconfig.json
scp ..\pocket-spend-backend.tgz <ssh-user>@ssh-XXX.alwaysdata.net:~/
ssh <ssh-user>@ssh-XXX.alwaysdata.net
```

On the server:

```sh
mkdir -p ~/pocket-spend-backend && cd ~/pocket-spend-backend
tar -xzf ~/pocket-spend-backend.tgz
npm ci          # installs deps incl. tsx and better-sqlite3 (prebuilt binaries)
```

## 3. Add the website/app (alwaysdata panel)

Panel → **Web → Sites → Add a site** → type **Custom application**:

- Command: `sh -c 'cd ~/pocket-spend-backend && PORT=8101 npm start'`
- Working directory: `~/pocket-spend-backend`
- Port: `8101`

Environment (Panel → your site → **Environment**, or use `.env` via `sh -c`):

| Var | Value | Notes |
| --- | --- | --- |
| `PORT` | (set via command above) | must match the panel port |
| `SOLANA_CLUSTER` | `devnet` | |
| `SOLANA_RPC_URL` | `https://api.devnet.solana.com` | |
| `COINGECKO_API_BASE` | `https://api.coingecko.com/api/v3` | leave `COINGECKO_API_KEY` empty to use public rate limits |
| `DATABASE_URL` | `sqlite://./data/pocketspend.db` | persists on the alwaysdata disk |
| `DEMO_FIXTURE_MODE` | `false` | |
| `MONITOR_POLL_SECONDS` | `60` | |

## 4. Verify

```sh
curl https://<you>.alwaysdata.net/v1/prices/health
# → {"data":{"status":"ok","cluster":"devnet","fixtureMode":false},...}
```

Create a test request and read it back:

```sh
curl -X POST https://<you>.alwaysdata.net/v1/requests \
  -H 'content-type: application/json' \
  -d '{"fiat":"USD","amount":"5.00","note":"deploy check","recipientWallet":"Ex9PJtj1bfTYns11hqER1BZX4eNjEGY1iNkHEtSC9fHZ"}'
curl https://<you>.alwaysdata.net/v1/requests/<id>
```

## 5. Point the app at it

For the release APK you build for the Seeker/emulator, set at bundle time:

```powershell
$env:EXPO_PUBLIC_BACKEND_BASE_URL = "https://<you>.alwaysdata.net"
```

…before building/exporting (the value is inlined into the JS bundle). The
default (`http://10.0.2.2:8787`) is correct for local emulator development.

## Honest limitations

- Free plan: 256 MB RAM / ¼ CPU — fine for a demo; not for real load.
- No guarantee of 24/7 uptime or backups on the free plan (3-day backup
  retention on their side). Requests DB can be reset at any time.
- `https://` is provided on alwaysdata.net subdomains; custom domains optional.
- Monitor worker polls public wallets every 60 s; keep `MONITOR_MAX_WALLETS`
  small on the free plan (default 50 is fine).
