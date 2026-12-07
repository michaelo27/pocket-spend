#!/usr/bin/env bash
# Devnet funding + fixture recorder (Appendix D).
# Prerequisites: solana CLI ≥1.18, spl-token CLI, a DEVNET-ONLY keypair.
set -euo pipefail
echo "== Pocket Spend devnet setup =="
echo "1) solana config set --url devnet"
echo "2) solana airdrop 2   # repeat; faucet limits apply — keep a backup faucet"
echo "3) spl-token create-token --decimals 6   # test SPL token"
echo "4) spl-token create-token --decimals 6 --program-id TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEbG  # Token-2022"
echo "5) Mint fixture tokens (freeze authority / mint authority / permanent delegate) and record mints in backend/src/fixtures/index.ts"
echo "6) Register fixture wallet in the app; watch backend logs for E1/E4 events"
echo "7) Verify every tx on Explorer with ?cluster=devnet"
