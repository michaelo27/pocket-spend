#!/usr/bin/env bash
# CI gate (§6.4): only SigningGateway may reference MWA signing.
set -euo pipefail
cd "$(dirname "$0")/.."
HITS=$(grep -rn "signAndSend\|signTransactions\|signAndSendTransactions" app/src --include="*.ts" --include="*.tsx" | grep -v "SigningGateway.ts" | grep -v "wallet.ts" || true)
if [ -n "$HITS" ]; then
  echo "FAIL: MWA signing referenced outside SigningGateway/wallet client:"
  echo "$HITS"
  exit 1
fi
echo "OK: signing confined to SigningGateway + wallet client."
