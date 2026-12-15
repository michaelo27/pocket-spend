/** Price + fiat endpoints (§6.7). */

import { Hono } from 'hono';
import { getSimplePrice, getSupportedVsCurrencies, getTokenPricesByMint } from '../lib/coingecko.js';
import { ok, err } from '../lib/envelope.js';

export const pricesRouter = new Hono();

pricesRouter.get('/health', (c) => c.json(ok({ status: 'ok', cluster: process.env.SOLANA_CLUSTER ?? 'devnet', fixtureMode: process.env.DEMO_FIXTURE_MODE === 'true' })));

pricesRouter.get('/fiat/currencies', async (c) => {
  try {
    const r = await getSupportedVsCurrencies();
    return c.json(ok(r.value, { source: 'coingecko', stale: r.stale }));
  } catch (e) { const s = (e as { status?: number })?.status; return c.json(err('UPSTREAM', `CoinGecko unavailable${s ? ` (${s})` : ''}`), 502); }
});

pricesRouter.get('/prices', async (c) => {
  const ids = c.req.query('ids') ?? 'solana';
  const vs = c.req.query('vs') ?? 'usd';
  try {
    const r = await getSimplePrice(ids, vs);
    return c.json(ok(r.value, { source: 'coingecko', stale: r.stale }));
  } catch (e) { const s = (e as { status?: number })?.status; return c.json(err('UPSTREAM', `CoinGecko unavailable${s ? ` (${s})` : ''}`), 502); }
});

pricesRouter.get('/tokens/prices', async (c) => {
  const mints = (c.req.query('mints') ?? '').split(',').filter(Boolean);
  const vs = c.req.query('vs') ?? 'usd';
  if (mints.length === 0) return c.json(err('BAD_REQUEST', 'mints required'), 400);
  try {
    const r = await getTokenPricesByMint(mints, vs);
    return c.json(ok(r.value, { source: 'coingecko', stale: r.stale }));
  } catch (e) { const s = (e as { status?: number })?.status; return c.json(err('UPSTREAM', `CoinGecko unavailable${s ? ` (${s})` : ''}`), 502); }
});

pricesRouter.get('/tokens/:mint/market', async (c) => {
  const { getOnchainToken } = await import('../lib/coingecko.js');
  try {
    const r = await getOnchainToken(c.req.param('mint'));
    return c.json(ok(r.value, { source: 'coingecko', stale: r.stale }));
  } catch (e) { const s = (e as { status?: number })?.status; return c.json(err('UPSTREAM', `CoinGecko unavailable${s ? ` (${s})` : ''}`), 502); }
});

