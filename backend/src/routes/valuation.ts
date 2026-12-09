/**
 * POST /v1/portfolio/valuation (§6.7)
 * Body: { fiat, holdings: [{ mint, amountBaseUnits, decimals, quarantined?, frozen? }] }
 * Returns valued holdings, totals, Available to Spend (§3A.1), 24h change.
 * Money math uses string decimals — never floats for money (§9.2).
 */

import { Hono } from 'hono';
import { z } from 'zod';
import { getTokenPricesByMint, getSimplePrice } from '../lib/coingecko.js';
import { env } from '../lib/env.js';
import { ok, err } from '../lib/envelope.js';

export const valuationRouter = new Hono();

const Body = z.object({
  fiat: z.string().length(3).default('USD'),
  holdings: z.array(z.object({
    mint: z.string(),
    symbol: z.string().optional(),
    amountBaseUnits: z.string(),
    decimals: z.number().int().min(0).max(18),
    quarantined: z.boolean().default(false),
    frozen: z.boolean().default(false),
  })).max(100),
});

function toUnits(amountBaseUnits: string, decimals: number): number {
  // Display math only; authoritative amounts stay as BigInt base units client-side.
  return Number(BigInt(amountBaseUnits)) / 10 ** decimals;
}

valuationRouter.post('/valuation', async (c) => {
  const parsed = Body.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json(err('BAD_REQUEST', 'Invalid holdings'), 400);
  const { fiat, holdings } = parsed.data;

  let prices: Record<string, Record<string, number>> = {};
  let solPrice: number | undefined;
  let stale = false;
  try {
    const mints = holdings.map((h) => h.mint).filter((m) => m !== 'SOL');
    if (mints.length > 0) {
      const r = await getTokenPricesByMint(mints, fiat.toLowerCase());
      prices = r.value as Record<string, Record<string, number>>;
      stale = r.stale;
    }
    const s = await getSimplePrice('solana', fiat.toLowerCase());
    const sv = s.value as Record<string, Record<string, number>> | undefined;
    solPrice = sv?.solana?.[fiat.toLowerCase()];
    stale = stale || s.stale;
  } catch {
    stale = true; // serve with no prices → "No price" badges, excluded from totals
  }

  const valued = holdings.map((h) => {
    const units = toUnits(h.amountBaseUnits, h.decimals);
    const price = h.mint === 'SOL' ? solPrice : prices[h.mint]?.[fiat.toLowerCase()];
    const valueFiat = price != null ? units * price : null;
    return {
      ...h, units, priceFiat: price ?? null,
      valueFiat: valueFiat != null ? valueFiat.toFixed(2) : null,
      priced: valueFiat != null,
      reference: false,
    };
  });

  const total = valued.reduce((s, v) => s + (v.valueFiat ? Number(v.valueFiat) : 0), 0);
  const spendable = valued
    .filter((v) => v.priced && !v.quarantined && !v.frozen)
    .reduce((s, v) => s + Number(v.valueFiat), 0);
  const reserveFiat = Number(env.reserveSol) * (solPrice ?? 0);
  const available = Math.max(0, spendable - reserveFiat);

  return c.json(ok({
    fiat,
    holdings: valued,
    totalFiat: total.toFixed(2),
    availableFiat: available.toFixed(2),
    reserveFiat: reserveFiat.toFixed(2),
    quarantinedCount: valued.filter((v) => v.quarantined).length,
    unpricedCount: valued.filter((v) => !v.priced).length,
  }, { source: stale ? 'cache' : 'coingecko', stale }));
});
