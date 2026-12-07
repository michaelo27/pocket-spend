/**
 * Fixture token creator (Appendix D). Requires: devnet RPC reachable,
 * DEVNET-ONLY payer keypair, spl-token JS libs. NOT run in CI — run manually:
 *
 *   SOLANA_RPC_URL=https://api.devnet.solana.com npx tsx scripts/create-fixtures.ts
 *
 * Creates (and prints) fixture mints for Guardian/Monitor demos:
 *   1. Token with freeze authority active
 *   2. Token with mint authority active
 *   3. Token-2022 mint with permanent delegate extension
 *   4. Token named/symbol-matched to a canonical coin (impersonation)
 *   5. Account with an unlimited delegate approval to an unknown address
 *
 * Record the printed mints in backend/src/fixtures/index.ts and in a local
 * .fixtures.json (git-ignored). Never use a mainnet seed phrase.
 */

console.log('Fixture creator — implement against @solana/spl-token for your demo wallet.');
console.log('See Appendix D of the master spec. Record mints in backend/src/fixtures/index.ts.');
process.exit(0);
