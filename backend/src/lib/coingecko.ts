/**
 * CoinGecko adapter (§4). Proxy-only: the app never calls CoinGecko directly.
 *
 * Supports two bases (verified):
 * - Keyed CoinGecko API: https://api.coingecko.com/api/v3 (demo) or
 *   https://pro-api.coingecko.com/api/v3 (pro), onchain under /onchain/...
 * - Keyless GeckoTerminal: https://api.geckoterminal.com/api/v2 (no key header)
 *
 * Every field is treated as optional; missing data falls back gracefully (§4.7, §3C.6).
 * 429 → honor Retry-After, serve stale cache (handled by callers via TtlCache).
 */

import { env } from './env.js';
import { marketCache, metadataCache, priceCache } from './cache.js';

export class CoinGeckoError extends Error {
  constructor(public status: number, message: string, public retryAfterSec?: number) {
    super(message);
  }
}

function headers(): Record<string, string> {
  const h: Record<string, string> = { accept: 'application/json' };
  if (env.coingeckoApiKey) h[env.coingeckoApiKeyHeader] = env.coingeckoApiKey;
  return h;
}

async function fetchJson(path: string, params: Record<string, string> = {}): Promise<unknown> {
  const url = new URL(env.coingeckoApiBase.replace(/\/$/, '') + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url.toString(), { headers: headers() });
  if (res.status === 429) {
    const ra = res.headers.get('retry-after');
    throw new CoinGeckoError(429, 'rate_limited', ra ? Number(ra) : undefined);
  }
  if (!res.ok) throw new CoinGeckoError(res.status, `coingecko_${res.status}`);
  return res.json();
}

// --- Valuation (§4.2) ---

export async function getSimplePrice(ids: string, vs: string) {
  return priceCache.getOrFetch(`simple:${ids}:${vs}`, () =>
    fetchJson('/simple/price', { ids, vs_currencies: vs, include_24hr_change: 'true', include_last_updated_at: 'true' }),
  );
}

export async function getSupportedVsCurrencies() {
  return metadataCache.getOrFetch('vs_currencies', () => fetchJson('/simple/supported_vs_currencies'), 86_400_000);
}

export async function getTokenPricesByMint(mints: string[], vs = 'usd') {
  const joined = mints.join(',');
  return priceCache.getOrFetch(`token_price:${joined}:${vs}`, () =>
    fetchJson('/simple/token_price/solana', {
      contract_addresses: joined,
      vs_currencies: vs,
      include_24hr_change: 'true',
      include_24hr_vol: 'true',
      include_market_cap: 'true',
      include_last_updated_at: 'true',
    }),
  );
}

export async function getCoinByContract(mint: string) {
  return metadataCache.getOrFetch(`coin:${mint}`, () => fetchJson(`/coins/solana/contract/${mint}`), 3_600_000);
}

// --- Guardian inputs G1–G9 (§4.3) ---

export async function getOnchainToken(mint: string) {
  return marketCache.getOrFetch(`onchain_token:${mint}`, () =>
    fetchJson(`/onchain/networks/solana/tokens/${mint}`, { include: 'top_pools' }),
  );
}

export async function getOnchainTokenPools(mint: string) {
  return marketCache.getOrFetch(`onchain_pools:${mint}`, () =>
    fetchJson(`/onchain/networks/solana/tokens/${mint}/pools`),
  );
}

export async function getOnchainPool(poolAddress: string) {
  return marketCache.getOrFetch(`onchain_pool:${poolAddress}`, () =>
    fetchJson(`/onchain/networks/solana/pools/${poolAddress}`, { include: 'base_token,quote_token,dex' }),
  );
}

export async function getOnchainPoolTrades(poolAddress: string) {
  // Plan-dependent (⚠️ VERIFY tier). Callers must treat failure as missing data.
  return marketCache.getOrFetch(`onchain_trades:${poolAddress}`, () =>
    fetchJson(`/onchain/networks/solana/pools/${poolAddress}/trades`),
  );
}

export async function getOnchainPoolOhlcv(poolAddress: string, timeframe: '1h' | 'day' = '1h') {
  return marketCache.getOrFetch(`onchain_ohlcv:${poolAddress}:${timeframe}`, () =>
    fetchJson(`/onchain/networks/solana/pools/${poolAddress}/ohlcv/${timeframe}`),
  );
}

export async function getTrendingPools() {
  return marketCache.getOrFetch('trending_pools', () =>
    fetchJson('/onchain/networks/solana/trending_pools', { include: 'base_token,dex', duration: '24h' }),
  );
}

export async function getNewPools() {
  return marketCache.getOrFetch('new_pools', () =>
    fetchJson('/onchain/networks/solana/new_pools', { include: 'base_token,dex' }),
  );
}
