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

const GT_BASE = 'https://api.geckoterminal.com/api/v2';

/** Numeric strings come back from CoinGecko/GeckoTerminal as strings; normalize. */
function num(v: unknown): number | undefined {
  if (v == null) return undefined;
  const n = typeof v === 'number' ? v : Number(String(v).replace(/[^0-9.eE+-]/g, ''));
  return Number.isFinite(n) ? n : undefined;
}

/** Normalize token payloads (GeckoTerminal & Pro alike): numeric attributes + volume_usd.h24. */
function normalizeMarketJson(json: unknown): unknown {
  const root = (json ?? {}) as Record<string, unknown>;
  const data = root.data as Record<string, unknown> | undefined;
  const attrs = (data?.attributes ?? {}) as Record<string, unknown>;
  if (!data) return json;
  // data can be an array (pools/trades) — normalize array items too
  if (Array.isArray(json) || Array.isArray(data)) {
    const arr = (Array.isArray(data) ? data : json) as Array<Record<string, unknown>>;
    for (const item of arr) {
      const a = (item?.attributes ?? {}) as Record<string, unknown>;
      item.attributes = {
        ...a,
        price_usd: num(a.price_usd) ?? num(a.token_price_usd),
        total_reserve_in_usd: num(a.total_reserve_in_usd),
        market_cap_usd: num(a.market_cap_usd),
        volume_usd_24h: num((a.volume_usd as Record<string, unknown> | undefined)?.h24) ?? num(a.volume_usd_24h),
      };
    }
    return json;
  }
  const vol = attrs.volume_usd as Record<string, unknown> | undefined;
  const norm = {
    ...attrs,
    price_usd: num(attrs.price_usd),
    fdv_usd: num(attrs.fdv_usd),
    market_cap_usd: num(attrs.market_cap_usd),
    total_reserve_in_usd: num(attrs.total_reserve_in_usd),
    volume_usd_24h: num(vol?.h24) ?? num(attrs.volume_usd_24h),
  };
  return { ...root, data: { ...data, attributes: norm } };
}

/** Primary (Pro/Demo base) first; on failure, keyless GeckoTerminal fallback for /onchain paths. */
async function fetchWithFallback(path: string, params: Record<string, string> = {}): Promise<unknown> {
  try {
    return normalizeMarketJson(await fetchJson(path, params));
  } catch (primaryErr) {
    if (!path.startsWith('/onchain/')) throw primaryErr;
    const gtUrl = new URL(GT_BASE + path.replace('/onchain', ''));
    for (const [k, v] of Object.entries(params)) gtUrl.searchParams.set(k, v);
    const res = await fetch(gtUrl.toString(), { headers: { accept: 'application/json' } });
    if (!res.ok) throw primaryErr;
    return normalizeMarketJson(await res.json());
  }
}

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

export async function searchCoins(query: string) {
  return metadataCache.getOrFetch(`search:${query.toLowerCase()}`, () =>
    fetchJson('/search', { query }),
  300_000);
}

export async function getCoinsMarkets(ids: string, vs = 'usd') {
  return marketCache.getOrFetch(`coins_markets:${ids}:${vs}`, () =>
    fetchJson('/coins/markets', {
      vs_currency: vs,
      ids,
      order: 'market_cap_desc',
      per_page: '25',
      page: '1',
      sparkline: 'false',
      price_change_percentage: '24h,7d',
    }),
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
    fetchWithFallback(`/onchain/networks/solana/tokens/${mint}`, { include: 'top_pools' }),
  );
}

export async function getOnchainTokenPools(mint: string) {
  return marketCache.getOrFetch(`onchain_pools:${mint}`, () =>
    fetchWithFallback(`/onchain/networks/solana/tokens/${mint}/pools`),
  );
}

export async function getOnchainPool(poolAddress: string) {
  return marketCache.getOrFetch(`onchain_pool:${poolAddress}`, () =>
    fetchWithFallback(`/onchain/networks/solana/pools/${poolAddress}`, { include: 'base_token,quote_token,dex' }),
  );
}

export async function getOnchainPoolTrades(poolAddress: string) {
  // Plan-dependent (⚠️ VERIFY tier). Callers must treat failure as missing data.
  return marketCache.getOrFetch(`onchain_trades:${poolAddress}`, () =>
    fetchWithFallback(`/onchain/networks/solana/pools/${poolAddress}/trades`),
  );
}

export async function getOnchainPoolOhlcv(poolAddress: string, timeframe: '1h' | 'day' = '1h') {
  return marketCache.getOrFetch(`onchain_ohlcv:${poolAddress}:${timeframe}`, () =>
    fetchWithFallback(`/onchain/networks/solana/pools/${poolAddress}/ohlcv/${timeframe}`),
  );
}

export async function getTrendingPools() {
  return marketCache.getOrFetch('trending_pools', () =>
    fetchWithFallback('/onchain/networks/solana/trending_pools', { include: 'base_token,dex', duration: '24h' }),
  );
}

export async function getNewPools() {
  return marketCache.getOrFetch('new_pools', () =>
    fetchWithFallback('/onchain/networks/solana/new_pools', { include: 'base_token,dex' }),
  );
}
