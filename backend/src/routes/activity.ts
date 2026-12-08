/**
 * GET /v1/wallets/:address/activity — mirrored transaction history (§3B.8, §6.7).
 * Backed by the local history table (populated on settle; payer-side rows
 * land when the client reports them).
 */

import { Hono } from 'hono';
import { db } from '../lib/db.js';
import { ok } from '../lib/envelope.js';

export const activityRouter = new Hono();

activityRouter.get('/:address/activity', (c) => {
  const address = c.req.param('address');
  const rows = db.prepare(
    'SELECT id, direction, fiat, fiat_amount, token_mint, token_symbol, token_amount, signature, assessment_id, explorer_url, created_at FROM history WHERE wallet = ? ORDER BY created_at DESC LIMIT 100'
  ).all(address) as Array<Record<string, unknown>>;
  return c.json(ok({
    address,
    activity: rows.map((r) => ({
      id: r.id, direction: r.direction, fiat: r.fiat ?? undefined, fiatAmount: r.fiat_amount ?? undefined,
      tokenMint: r.token_mint ?? undefined, tokenSymbol: r.token_symbol ?? undefined,
      tokenAmount: r.token_amount ?? undefined, signature: r.signature ?? undefined,
      assessmentId: r.assessment_id ?? undefined, explorerUrl: r.explorer_url ?? undefined,
      createdAt: new Date(Number(r.created_at)).toISOString(),
    })),
  }));
});
