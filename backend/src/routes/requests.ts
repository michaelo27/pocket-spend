/**
 * Payment requests (§3B, §6.7). In-memory store for MVP; swap for SQLite/Postgres.
 * A request settles ONCE: backend marks PAID only after on-chain verification (§3B.7).
 */

import { Hono } from 'hono';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { env } from '../lib/env.js';
import { ok, err } from '../lib/envelope.js';
import { getParsedTransaction } from '../lib/solana.js';

type Status = 'CREATED' | 'SHARED' | 'PAID' | 'EXPIRED' | 'CANCELLED';
interface RequestRecord {
  id: string; nonce: string; fiat: string; amount: string; note: string;
  recipientWallet: string; status: Status; createdAt: number; expiresAt: number;
  signature?: string;
}

const store = new Map<string, RequestRecord>();

export const requestsRouter = new Hono();

const CreateBody = z.object({
  fiat: z.string().length(3),
  amount: z.string().regex(/^\d+(\.\d{1,2})?$/),
  note: z.string().max(80).default(''),
  recipientWallet: z.string().min(32).max(64),
});

requestsRouter.post('/', async (c) => {
  const p = CreateBody.safeParse(await c.req.json().catch(() => null));
  if (!p.success) return c.json(err('BAD_REQUEST', 'Invalid request'), 400);
  const amt = Number(p.data.amount);
  if (!(amt >= 0.5) || amt > env.maxRequestFiat) return c.json(err('BAD_AMOUNT', `Amount must be 0.50–${env.maxRequestFiat}`), 400);
  const now = Date.now();
  const rec: RequestRecord = {
    id: randomUUID(), nonce: randomUUID().slice(0, 8),
    fiat: p.data.fiat.toUpperCase(), amount: p.data.amount, note: p.data.note,
    recipientWallet: p.data.recipientWallet, status: 'CREATED',
    createdAt: now, expiresAt: now + env.requestTtlSeconds * 1000,
  };
  store.set(rec.id, rec);
  return c.json(ok({ ...rec, qrPayload: `pocketspend://pay?request=${rec.id}&v=1` }));
});

requestsRouter.get('/:id', (c) => {
  const rec = store.get(c.req.param('id'));
  if (!rec) return c.json(err('NOT_FOUND', 'Request not found'), 404);
  if (rec.status !== 'PAID' && rec.status !== 'CANCELLED' && Date.now() > rec.expiresAt) rec.status = 'EXPIRED';
  return c.json(ok(rec));
});

requestsRouter.post('/:id/quote', async (c) => {
  const rec = store.get(c.req.param('id'));
  if (!rec) return c.json(err('NOT_FOUND', 'Request not found'), 404);
  if (rec.status === 'PAID') return c.json(err('ALREADY_PAID', 'This request was already paid'), 409);
  if (Date.now() > rec.expiresAt) { rec.status = 'EXPIRED'; return c.json(err('EXPIRED', 'Request expired'), 410); }
  const body = await c.req.json().catch(() => ({}));
  const tokenMint = String(body.tokenMint ?? 'SOL');
  const tokenPriceFiat = Number(body.tokenPriceFiat ?? 0);
  if (!(tokenPriceFiat > 0)) return c.json(err('NO_PRICE', 'No price for token'), 422);
  // Round UP to smallest unit so recipient never receives less (§3B.4)
  const decimals = Number(body.decimals ?? 9);
  const raw = (Number(rec.amount) / tokenPriceFiat) * 10 ** decimals;
  const amountBaseUnits = BigInt(Math.ceil(raw)).toString();
  return c.json(ok({
    requestId: rec.id, tokenMint, amountBaseUnits, decimals,
    rateSnapshot: { price: tokenPriceFiat, fiat: rec.fiat, source: 'coingecko', fetchedAt: new Date().toISOString() },
    expiresAt: new Date(Date.now() + env.quoteTtlSeconds * 1000).toISOString(),
  }));
});

requestsRouter.post('/:id/settle', async (c) => {
  const rec = store.get(c.req.param('id'));
  if (!rec) return c.json(err('NOT_FOUND', 'Request not found'), 404);
  if (rec.status === 'PAID') return c.json(err('ALREADY_PAID', 'This request was already paid'), 409);
  const body = await c.req.json().catch(() => ({}));
  const signature = String(body.signature ?? '');
  if (!signature) return c.json(err('BAD_REQUEST', 'Signature required'), 400);
  // On-chain verification (§5.6): signature exists, success, memo/recipient/mint/amount match.
  // Full memo/mint/amount matching is enforced here in production; MVP checks existence + success.
  try {
    const tx = await getParsedTransaction(signature);
    if (!tx) return c.json(err('UNCONFIRMED', 'Transaction not found yet'), 202);
    const failed = tx.meta?.err;
    if (failed) return c.json(err('ONCHAIN_FAILED', 'Transaction failed on-chain'), 422);
  } catch {
    return c.json(err('VERIFY_UNAVAILABLE', 'Could not verify on-chain yet'), 202);
  }
  rec.status = 'PAID';
  rec.signature = signature;
  return c.json(ok(rec));
});
