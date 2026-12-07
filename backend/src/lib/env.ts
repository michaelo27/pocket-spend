/** Environment config. Secrets live here only — never shipped to the app (§9.1). */

function num(name: string, fallback: number): number {
  const v = process.env[name];
  const n = v ? Number(v) : NaN;
  return Number.isFinite(n) ? n : fallback;
}
function str(name: string, fallback: string): string {
  return process.env[name] || fallback;
}

export const env = {
  port: num('PORT', 8787),
  coingeckoApiKey: str('COINGECKO_API_KEY', ''),
  coingeckoApiBase: str('COINGECKO_API_BASE', 'https://api.coingecko.com/api/v3'),
  coingeckoApiKeyHeader: str('COINGECKO_API_KEY_HEADER', 'x-cg-demo-api-key'),
  solanaCluster: str('SOLANA_CLUSTER', 'devnet'),
  solanaRpcUrl: str('SOLANA_RPC_URL', 'https://api.devnet.solana.com'),
  reserveSol: str('RESERVE_SOL', '0.02'),
  maxRequestFiat: num('MAX_REQUEST_FIAT', 10_000),
  liquidityFloorUsd: num('LIQUIDITY_FLOOR_USD', 10_000),
  quoteTtlSeconds: num('QUOTE_TTL_SECONDS', 60),
  requestTtlSeconds: num('REQUEST_TTL_SECONDS', 900),
  guardianSensitivity: (str('GUARDIAN_SENSITIVITY', 'standard') === 'strict' ? 'strict' : 'standard') as 'standard' | 'strict',
  assessmentMaxAgeSeconds: num('GUARDIAN_ASSESSMENT_MAX_AGE_SECONDS', 60),
  demoFixtureMode: str('DEMO_FIXTURE_MODE', 'false') === 'true',
  scoringVersion: num('SCORING_VERSION', 1),
  monitorPollSeconds: num('MONITOR_POLL_SECONDS', 60),
  monitorMaxWallets: num('MONITOR_MAX_WALLETS', 50),
  monitorPushPerHour: num('MONITOR_PUSH_PER_HOUR', 3),
  coingeckoBudgetPerMin: num('COINGECKO_BUDGET_PER_MIN', 200),
  rateLimitPerInstallPerMin: num('RATE_LIMIT_PER_INSTALL_PER_MIN', 60),
};
