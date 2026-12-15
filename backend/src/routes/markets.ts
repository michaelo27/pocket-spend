/**
 * Markets page feed (§ CoinGecko demo surface). Proxy-only: the app never calls CoinGecko.
 * /v1/markets → { coins: [...], trending: [...], source, stale }
 *   coins    — /coins/markets for a Solana watchlist (price, 24h/7d change, market cap, volume)
 *   trending — GeckoTerminal trending Solana pools (24h volume, reserve depth) — best-effort, never fails the page
 */

import { Hono } from 'hono';
import { getCoinsMarkets, getTrendingPools, searchCoins } from '../lib/coingecko.js';
import { ok, err } from '../lib/envelope.js';

export const marketsRouter = new Hono();

const DEFAULT_IDS = 'solana,usd-coin,bonk,jupiter-exchange-solana,dogwifcoin';
const MAX_IDS = 25;

const num = (v: unknown): number | null => {
  if (v == null) return null;
  const n = typeof v === 'number' ? v : Number(String(v).replace(/[^0-9.eE+-]/g, ''));
  return Number.isFinite(n) ? n : null;
};

marketsRouter.get('/markets', async (c) => {
  const vs = (c.req.query('vs') ?? 'usd').toLowerCase();
  const ids = (c.req.query('ids') ?? DEFAULT_IDS)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, MAX_IDS)
    .join(',');
  try {
    const [markets, trending] = await Promise.all([
      getCoinsMarkets(ids, vs),
      getTrendingPools().catch(() => null), // optional section — Analyst tier may refuse onchain paths
    ]);

    const rawCoins = Array.isArray(markets.value) ? (markets.value as Record<string, unknown>[]) : [];
    const coins = rawCoins.map((m) => ({
      id: String(m.id ?? ''),
      symbol: String(m.symbol ?? '').toUpperCase(),
      name: String(m.name ?? ''),
      currentPrice: num(m.current_price),
      marketCap: num(m.market_cap),
      totalVolume: num(m.total_volume),
      change24h: num(m.price_change_percentage_24h_in_currency ?? m.price_change_percentage_24h),
      change7d: num(m.price_change_percentage_7d_in_currency),
      lastUpdated: typeof m.last_updated === 'string' ? m.last_updated : null,
    }));

    const trendingData = (trending?.value as { data?: unknown } | undefined)?.data;
    const rawPools = Array.isArray(trendingData) ? (trendingData as Record<string, unknown>[]) : [];
    const trendingPools = rawPools.slice(0, 8).map((p) => {
      const a = (p?.attributes ?? {}) as Record<string, unknown>;
      const vol = a.volume_usd as Record<string, unknown> | undefined;
      const chg = a.price_change_percentage as Record<string, unknown> | undefined;
      return {
        name: String(a.name ?? 'Unknown pool'),
        priceUsd: num(a.price_usd ?? a.base_token_price_usd),
        change24hPct: num(chg?.h24),
        volume24hUsd: num(vol?.h24 ?? a.volume_usd_24h),
        reserveUsd: num(a.total_reserve_in_usd ?? a.reserve_in_usd),
      };
    });

    // stale/source are embedded in the payload so clients using the plain get() helper can show them.
    return c.json(
      ok({ coins, trending: trendingPools, source: 'coingecko', stale: markets.stale }, { source: 'coingecko', stale: markets.stale }),
    );
  } catch (e) {
    const s = (e as { status?: number })?.status;
    return c.json(err('UPSTREAM', `CoinGecko unavailable${s ? ` (${s})` : ''}`), 502);
  }
});

marketsRouter.get('/markets/search', async (c) => {
  const q = (c.req.query('q') ?? '').trim();
  if (q.length < 2) return c.json(ok({ coins: [], source: 'coingecko', stale: false }));
  try {
    const res = await searchCoins(q);
    const list = (res.value as { coins?: unknown } | undefined)?.coins;
    const items = Array.isArray(list) ? (list as Record<string, unknown>[]) : [];
    const coins = items.slice(0, 10).map((m) => ({
      id: String(m.id ?? ''),
      symbol: String(m.symbol ?? '').toUpperCase(),
      name: String(m.name ?? ''),
      rank: typeof m.market_cap_rank === 'number' ? m.market_cap_rank : null,
    }));
    return c.json(ok({ coins, source: 'coingecko', stale: res.stale }));
  } catch (e) {
    const s2 = (e as { status?: number })?.status;
    return c.json(err('UPSTREAM', `CoinGecko search unavailable${s2 ? ` (${s2})` : ''}`), 502);
  }
});
