# Pocket Spend — template patch overlay

Apply this INSIDE the Solana Mobile template project (`C:\Users\DELL\Desktop\PROJECTS\pocket-spend-app`).

What it adds:

- `src/app/spend/index.tsx` — Pocket Spend route (internal router: dashboard → pay → request → alerts → revoke → settings → history).
- `src/app/(wallet)/index.tsx` — makes Pocket Spend the home tab (was the template's wallet feature entry).
- `src/lib/wallet.ts` — adapter: registers the template wallet (`useMobileWallet`) with SigningGateway's single MWA call site.

Prerequisite (run first, from the template root):

```powershell
$repo = "C:\Users\DELL\Desktop\PROJECTS\pocket-spend"
New-Item -ItemType Directory -Force src\lib | Out-Null
Copy-Item $repo\app\src\lib\* src\lib -Recurse -Force
New-Item -ItemType Directory -Force src\screens | Out-Null
Copy-Item $repo\app\src\screens\* src\screens -Recurse -Force
New-Item -ItemType Directory -Force src\components | Out-Null
Copy-Item $repo\app\src\components\* src\components -Recurse -Force
```

Then extract this zip INTO THE TEMPLATE ROOT — the paths under `src/` land on top of the copied files:

```powershell
# from the folder where you downloaded the zip, e.g. Downloads
Expand-Archive -Path .\pocket-spend-template-patches.zip -DestinationPath C:\Users\DELL\Desktop\PROJECTS\pocket-spend-app -Force
```

Then type-check and build:

```powershell
cd C:\Users\DELL\Desktop\PROJECTS\pocket-spend-app
npx tsc --noEmit
npm run android
```

Notes:

- The template already includes `expo-crypto`, `expo-secure-store`, `expo-linking`, `react-native-svg`, `react-native-qrcode-svg` — do NOT reinstall.
- Our screens use plain `StyleSheet`, independent of the template's Uniwind theme — fine.
- Wallet connect happens through the in-app screen via `useMobileWallet().connect()` (Fake Wallet will handle the handoff).
- The signature step: `PayReview` still builds a placeholder mwa payload. The next milestone wires `@solana/kit` instruction building (SOL transfer + memo with request ID) through `signExecutor` in `src/app/spend/index.tsx`. Until then, tapping Pay ends in a safe REJECTED state, never a crash.
- Deep links: `pocketspend://dashboard|pay|pay?request=<id>&v=1|request|request/new|alerts|alert/<id>|revoke/<mint>/<delegate>|settings`. They route inside the Spend screen via `expo-linking` event listener and cold start.
