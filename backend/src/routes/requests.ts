/**
 * Payment requests (§3B, §6.7). SQLite-backed (§6.2) — survives restarts.
 * A request settles ONCE: backend marks PAID only after on-chain verification (§3B.7).
 */

import { Hono } from 'hono';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { env } from '../lib/env.js';
import { ok, err } from '../lib/envelope.js';
import { db } from '../lib/db.js';
import { verifyPaymentOnChain } from '../lib/settle.js';

type Status = 'CREATED' | 'SHARED' | 'PAID' | 'EXPIRED' | 'CANCELLED';

interface RequestRow {
  id: string; nonce: string; fiat: string; amount: string; note: string;
  recipient_wallet: string; status: Status; created_at: number; expires_at: number;
  signature: string | null;
}

const toJson = (r: RequestRow) => ({
  id: r.id, nonce: r.nonce, fiat: r.fiat, amount: r.amount, note: r.note,
  recipientWallet: r.recipient_wallet, status: r.status,
  createdAt: new Date(r.created_at).toISOString(),
  expiresAt: new Date(r.expires_at).toISOString(),
  signature: r.signature ?? undefined,
});

const getReq = (id: string) => db.prepare('SELECT * FROM requests WHERE id = ?').get(id) as RequestRow | undefined;
const markExpired = () => db.prepare(`UPDATE requests SET status = 'EXPIRED' WHERE status NOT IN ('PAID','CANCELLED','EXPIRED') AND expires_at < ?`).run(Date.now());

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
  const rec: RequestRow = {
    id: randomUUID(), nonce: randomUUID().slice(0, 8),
    fiat: p.data.fiat.toUpperCase(), amount: p.data.amount, note: p.data.note,
    recipient_wallet: p.data.recipientWallet, status: 'CREATED',
    created_at: now, expires_at: now + env.requestTtlSeconds * 1000, signature: null,
  };
  db.prepare('INSERT INTO requests (id, nonce, fiat, amount, note, recipient_wallet, status, created_at, expires_at) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(rec.id, rec.nonce, rec.fiat, rec.amount, rec.note, rec.recipient_wallet, rec.status, rec.created_at, rec.expires_at);
  return c.json(ok({ ...toJson(rec), qrPayload: `pocketspend://pay?request=${rec.id}&v=1` }));
});

requestsRouter.get('/:id', (c) => {
  markExpired();
  const rec = getReq(c.req.param('id'));
  if (!rec) return c.json(err('NOT_FOUND', 'Request not found'), 404);
  return c.json(ok(toJson(rec)));
});

const QuoteBody = z.object({
  tokenMint: z.string().min(1).max(64),
  tokenPriceFiat: z.number().positive(),
  decimals: z.number().int().min(0).max(18).default(9),
});

requestsRouter.post('/:id/quote', async (c) => {
  markExpired();
  const rec = getReq(c.req.param('id'));
  if (!rec) return c.json(err('NOT_FOUND', 'Request not found'), 404);
  if (rec.status === 'PAID') return c.json(err('ALREADY_PAID', 'This request was already paid'), 409);
  if (rec.status === 'EXPIRED' || Date.now() > rec.expires_at) return c.json(err('EXPIRED', 'Request expired'), 410);
  const parsed = QuoteBody.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json(err('BAD_REQUEST', 'Expected { tokenMint, tokenPriceFiat, decimals }'), 400);
  const { tokenMint, tokenPriceFiat, decimals } = parsed.data;

  // Round UP to smallest unit so the recipient never receives less (§3B.4)
  const raw = (Number(rec.amount) / tokenPriceFiat) * 10 ** decimals;
  const amountBaseUnits = BigInt(Math.ceil(raw)).toString();
  const now = Date.now();
  const quoteId = randomUUID();
  db.prepare('INSERT INTO quotes (id, request_id, token_mint, decimals, amount_base_units, rate_json, created_at, expires_at) VALUES (?,?,?,?,?,?,?,?)').run(
    quoteId, rec.id, tokenMint, decimals, amountBaseUnits,
    JSON.stringify({ price: tokenPriceFiat, fiat: rec.fiat, source: 'coingecko', fetchedAt: new Date(now).toISOString() }),
    now, now + env.quoteTtlSeconds * 1000,
  );
  return c.json(ok({
    quoteId, requestId: rec.id, tokenMint, amountBaseUnits, decimals,
    rateSnapshot: { price: tokenPriceFiat, fiat: rec.fiat, source: 'coingecko', fetchedAt: new Date(now).toISOString() },
    expiresAt: new Date(now + env.quoteTtlSeconds * 1000).toISOString(),
  }));
});

const SettleBody = z.object({ signature: z.string().min(64).max(128) });

requestsRouter.post('/:id/settle', async (c) => {
  markExpired();
  const rec = getReq(c.req.param('id'));
  if (!rec) return c.json(err('NOT_FOUND', 'Request not found'), 404);
  if (rec.status === 'PAID') return c.json(err('ALREADY_PAID', 'This request was already paid'), 409);
  if (rec.status === 'CANCELLED') return c.json(err('CANCELLED', 'Request was cancelled'), 410);
  const parsed = SettleBody.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json(err('BAD_REQUEST', 'Signature required'), 400);
  const { signature } = parsed.data;

  // Expected payment from the latest quote for this request (§5.6)
  const quote = db.prepare('SELECT * FROM quotes WHERE request_id = ? ORDER BY created_at DESC LIMIT 1').get(rec.id) as
    | { token_mint: string; decimals: number; amount_base_units: string } | undefined;

  const verification = await verifyPaymentOnChain(signature, {
    requestId: rec.id,
    recipientWallet: rec.recipient_wallet,
    amountBaseUnits: quote?.amount_base_units ?? '0',
    tokenMint: quote?.token_mint ?? 'SOL',
  });

  if (verification.status === 'unconfirmed') return c.json(err('UNCONFIRMED', 'Transaction not found yet — retry shortly', 30), 202);
  if (verification.status === 'failed') return c.json(err('ONCHAIN_FAILED', verification.detail), 422);
  if (verification.status === 'mismatch') return c.json(err('VERIFY_MISMATCH', verification.detail), 422);

  db.prepare(`UPDATE requests SET status = 'PAID', signature = ? WHERE id = ?`).run(signature, rec.id);
  db.prepare(`INSERT INTO history (id, wallet, direction, fiat, fiat_amount, token_mint, token_amount, signature, created_at)
              VALUES (?,?,?,?,?,?,?,?,?)`).run(randomUUID(), rec.recipient_wallet, 'received', rec.fiat, rec.amount, quote?.token_mint ?? null, quote?.amount_base_units ?? null, signature, Date.now());
  const updated = getReq(rec.id)!;
  return c.json(ok(toJson(updated)));
});
