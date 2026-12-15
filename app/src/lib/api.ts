/**
 * Backend API client. The app calls ONLY /v1/* on the proxy (§4.1).
 * CoinGecko is never called from the device.
 */

import type { Assessment, TxSummary } from './types';

const BASE = process.env.EXPO_PUBLIC_BACKEND_BASE_URL ?? 'https://pocket-spend.alwaysdata.net';

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as { data?: T; error?: { code: string; message: string } };
  if (!res.ok || json.error) throw new Error(json.error?.message ?? `HTTP ${res.status}`);
  return json.data as T;
}

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`);
  const json = (await res.json()) as { data?: T; error?: { code: string; message: string } };
  if (!res.ok || json.error) throw new Error(json.error?.message ?? `HTTP ${res.status}`);
  return json.data as T;
}

export const guardianClient = {
  assessToken: (mint: string, context = 'hold') =>
    post<Assessment>('/v1/risk/token', { mint, context }),
  assessTransaction: (messageHash: string, summary: TxSummary) =>
    post<Assessment>('/v1/risk/transaction', { messageHash, summary }),
};

export const valuationClient = {
  value: (fiat: string, holdings: unknown[]) => post('/v1/portfolio/valuation', { fiat, holdings }),
};

export interface ActivityEntry {
  id: string;
  direction: string;
  fiat?: string;
  fiatAmount?: string;
  tokenMint?: string;
  tokenSymbol?: string;
  tokenAmount?: string;
  signature?: string;
  assessmentId?: string;
  explorerUrl?: string;
  createdAt: string;
}

export const activityClient = {
  list: (address: string) =>
    get<{ address: string; activity: ActivityEntry[] }>(`/v1/wallets/${encodeURIComponent(address)}/activity`),
};

export interface MarketCoin {
  id: string;
  symbol: string;
  name: string;
  currentPrice: number | null;
  marketCap: number | null;
  totalVolume: number | null;
  change24h: number | null;
  change7d: number | null;
  lastUpdated: string | null;
}

export interface TrendingPool {
  name: string;
  priceUsd: number | null;
  change24hPct: number | null;
  volume24hUsd: number | null;
  reserveUsd: number | null;
}

export interface SearchCoin {
  id: string;
  symbol: string;
  name: string;
  rank: number | null;
}

export const marketsClient = {
  /** CoinGecko /coins/markets + GeckoTerminal trending Solana pools, via the proxy. */
  list: (vs = 'usd', ids?: string) =>
    get<{ coins: MarketCoin[]; trending: TrendingPool[] | null; source: string; stale: boolean }>(
      `/v1/markets?vs=${encodeURIComponent(vs)}${ids ? `&ids=${encodeURIComponent(ids)}` : ''}`,
    ),
  /** CoinGecko /search — global coin search (top 10 matches). */
  search: (q: string) =>
    get<{ coins: SearchCoin[] }>(`/v1/markets/search?q=${encodeURIComponent(q)}`),
};

export const pricesClient = {
  /** CoinGecko simple price via the proxy — e.g. { solana: { usd: 147.2 } } */
  simplePrice: (ids: string, vs: string) =>
    get<Record<string, Record<string, number>>>(`/v1/prices?ids=${encodeURIComponent(ids)}&vs=${encodeURIComponent(vs)}`),
};

export const requestsClient = {
  create: (body: { fiat: string; amount: string; note: string; recipientWallet: string }) =>
    post('/v1/requests', body),
  get: (id: string) => get(`/v1/requests/${id}`),
  quote: (id: string, body: unknown) => post(`/v1/requests/${id}/quote`, body),
  settle: (id: string, signature: string) => post(`/v1/requests/${id}/settle`, { signature }),
};

export const monitorClient = {
  register: (walletAddress: string, fcmToken?: string) => post('/v1/monitor/wallets', { walletAddress, fcmToken }),
  unregister: (walletAddress: string) =>
    fetch(`${BASE}/v1/monitor/wallets`, { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ walletAddress }) }),
  alerts: (wallet: string) => get(`/v1/monitor/alerts?wallet=${encodeURIComponent(wallet)}`),
  alertsDetail: (id: string) => get(`/v1/monitor/alerts/${id}`),
  ignore: (id: string) => post(`/v1/monitor/alerts/${id}/ignore`, {}),
};
