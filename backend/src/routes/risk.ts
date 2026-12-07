/**
 * Risk endpoints (§6.7):
 * POST /v1/risk/token        { mint, context } → token assessment
 * POST /v1/risk/transaction  { messageHash, summary } → tx assessment (hash-bound)
 */

import { Hono } from 'hono';
import { z } from 'zod';
import { assessToken, assessTransaction, isAssessmentFresh } from '../guardian/engine.js';
import { getMintFacts } from '../lib/solana.js';
import { getCoinByContract, getOnchainToken, getOnchainTokenPools } from '../lib/coingecko.js';
import { canonicalAllowlist } from '../guardian/allowlist.js';
import { fixtureForMint } from '../fixtures/index.js';
import { env } from '../lib/env.js';
import { ok, err } from '../lib/envelope.js';
import type { MarketInputs } from '../guardian/types.js';

export const riskRouter = new Hono();

const TokenBody = z.object({
  mint: z.string().min(32).max(64),
  context: z.enum(['receive', 'hold', 'pay', 'transfer', 'revoke', 'approve']).default('hold'),
});

riskRouter.post('/token', async (c) => {
  const parsed = TokenBody.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json(err('BAD_REQUEST', 'Invalid mint or context'), 400);
  const { mint, context } = parsed.data;

  // Fixture mode: labeled demo data (§4.8)
  if (env.demoFixtureMode) {
    const fx = fixtureForMint(mint);
    if (fx) {
      const a = assessToken({ mint, onChain: fx.onChain, market: fx.market, context }, { sensitivity: env.guardianSensitivity, scoringVersion: env.scoringVersion });
      return c.json({ ...ok({ ...a, fixtureLabel: fx.label, expectedBand: fx.expectedBand }, { source: 'fixture' }), fixture: true, disclaimer: 'Demo fixture data — not live market data.' });
    }
  }

  let onChain = null;
  let rpcUnavailable = false;
  try { onChain = await getMintFacts(mint); } catch { rpcUnavailable = true; }

  let market: MarketInputs | null = null;
  let marketUnavailable = false;
  try {
    const [coin, token, pools] = await Promise.allSettled([
      getCoinByContract(mint),
      getOnchainToken(mint),
      getOnchainTokenPools(mint),
    ]);
    const coinV = coin.status === 'fulfilled' ? (coin.value.value as Record<string, unknown>) : null;
    const tokenV = token.status === 'fulfilled' ? (token.value.value as Record<string, unknown>) : null;
    const poolsV = pools.status === 'fulfilled' ? (pools.value.value as Record<string, unknown>) : null;
    if (!coinV && !tokenV) marketUnavailable = true;
    const tokenData = (tokenV?.data ?? {}) as Record<string, unknown>;
    const attrs = (tokenData.attributes ?? {}) as Record<string, unknown>;
    const poolList = ((poolsV?.data ?? []) as Array<Record<string, unknown>>);
    const liquidity = typeof attrs.total_reserve_in_usd === 'number' ? attrs.total_reserve_in_usd : undefined;
    const symbol = (coinV?.symbol as string) ?? (attrs.symbol as string);
    market = {
      listed: !!coinV,
      symbol,
      name: coinV?.name as string | undefined,
      priceUsd: typeof attrs.price_usd === 'number' ? attrs.price_usd : undefined,
      marketCapUsd: typeof attrs.market_cap_usd === 'number' ? attrs.market_cap_usd : undefined,
      volume24hUsd: typeof attrs.volume_usd_24h === 'number' ? attrs.volume_usd_24h : undefined,
      liquidityUsd: liquidity,
      poolCount: poolList.length || undefined,
      tokenAgeDays: typeof attrs.pool_created_at === 'string' ? (Date.now() - new Date(attrs.pool_created_at).getTime()) / 86_400_000 : undefined,
      impersonation: canonicalAllowlist.isImpersonation(symbol, mint),
    };
  } catch { marketUnavailable = true; }

  const a = assessToken({ mint, onChain, market, context, marketUnavailable, rpcUnavailable }, { sensitivity: env.guardianSensitivity, scoringVersion: env.scoringVersion });
  return c.json(ok(a, { source: marketUnavailable ? 'rpc' : 'coingecko' }));
});

const TxBody = z.object({
  messageHash: z.string().min(8).max(128),
  summary: z.object({
    programs: z.array(z.string()).default([]),
    transfers: z.array(z.object({ mint: z.string(), amountBaseUnits: z.string(), fromOwner: z.boolean(), to: z.string() })).default([]),
    approvals: z.array(z.object({ mint: z.string(), delegate: z.string(), amountBaseUnits: z.string(), isMaxU64: z.boolean().default(false), delegateKnown: z.boolean().default(false) })).default([]),
    revokes: z.array(z.object({ mint: z.string(), delegate: z.string() })).default([]),
    setAuthorities: z.array(z.object({ mint: z.string(), newAuthority: z.string(), authorityType: z.enum(['mint', 'freeze', 'accountOwner']), known: z.boolean().default(false), mintHeld: z.boolean().default(false) })).default([]),
    closes: z.array(z.object({ account: z.string(), ownedByUser: z.boolean() })).default([]),
    hasMemo: z.boolean().default(false),
    hasAtaCreation: z.boolean().default(false),
    hasLookupTable: z.boolean().default(false),
    unknownAccountsInLut: z.boolean().default(false),
    recipientNeverSeen: z.boolean().default(false),
    transferPctOfBalance: z.number().optional(),
    existingDelegates: z.array(z.object({ mint: z.string(), delegate: z.string(), delegatedAmount: z.string(), known: z.boolean().default(false), unlimited: z.boolean().default(false) })).optional(),
    frozenAccounts: z.number().default(0),
  }),
  tokenAssessments: z.array(z.unknown()).optional(),
});

riskRouter.post('/transaction', async (c) => {
  const parsed = TxBody.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json(err('BAD_REQUEST', 'Invalid transaction summary'), 400);
  const { messageHash, summary } = parsed.data;
  // Token assessments are recomputed server-side in production; here we accept
  // pre-fetched ones from the client for the MVP and bind to the hash (§3C.7).
  const tokenAssessments = (parsed.data.tokenAssessments ?? []) as never[];
  const a = assessTransaction(summary, tokenAssessments, { sensitivity: env.guardianSensitivity, scoringVersion: env.scoringVersion });
  a.messageHash = messageHash;
  if (!isAssessmentFresh(a, messageHash)) return c.json(err('STALE_ASSESSMENT', 'Assessment hash mismatch — re-run required'), 409);
  return c.json(ok(a));
});
