/**
 * On-chain payment verification (§3B.7, §5.6).
 *
 * verifyParsedTransaction is PURE — it takes an already-fetched parsed tx
 * (jsonParsed shape from RPC) and decides whether it settles a given request.
 * Unit tests exercise it without any network. verifyPaymentOnChain wraps it
 * with the real RPC fetch.
 *
 * Payment memo format: the Memo instruction contains the request ID (§3B.5).
 * Amount verification uses pre/post balance DELTAS for the recipient —
 * absolute balances could be pre-existing holdings.
 */

import { getParsedTransaction } from './solana.js';

export interface SettleExpectation {
  requestId: string;
  recipientWallet: string;
  /** Minimum base units the recipient must receive (quote is rounded up). Lamports if tokenMint is SOL. */
  amountBaseUnits: string;
  tokenMint: string; // 'SOL' for native SOL
}

export type SettleVerification =
  | { status: 'paid' }
  | { status: 'unconfirmed' }
  | { status: 'failed'; detail: string }
  | { status: 'mismatch'; detail: string };

interface TokenBalanceEntry { accountIndex?: number; mint?: string; owner?: string; uiTokenAmount?: { amount?: string } }

export interface ParsedTransactionLike {
  meta?: {
    err: unknown;
    preTokenBalances?: TokenBalanceEntry[];
    postTokenBalances?: TokenBalanceEntry[];
    preBalances?: number[];
    postBalances?: number[];
  } | null;
  transaction?: {
    message?: {
      accountKeys?: Array<string | { pubkey?: string }>;
      instructions?: Array<{ program?: string; programId?: string; parsed?: unknown }>;
    };
  } | null;
}

const MEMO_PROGRAMS = new Set([
  'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr',
  'Memo1UhkJRfHyvLMcVucJwxXeuD728EqVDDwQDxFMNo',
]);

function tokenDeltas(tx: ParsedTransactionLike): Map<string, bigint> {
  const pre = new Map<number, { mint: string; owner: string; amount: bigint }>();
  for (const e of tx.meta?.preTokenBalances ?? []) {
    if (e.accountIndex == null || !e.mint || !e.owner) continue;
    pre.set(e.accountIndex, { mint: e.mint, owner: e.owner, amount: BigInt(e.uiTokenAmount?.amount ?? '0') });
  }
  const deltas = new Map<string, bigint>();
  for (const e of tx.meta?.postTokenBalances ?? []) {
    if (e.accountIndex == null || !e.mint || !e.owner) continue;
    const before = pre.get(e.accountIndex)?.amount ?? 0n;
    const after = BigInt(e.uiTokenAmount?.amount ?? '0');
    const key = `${e.mint}|${e.owner}`;
    deltas.set(key, (deltas.get(key) ?? 0n) + (after - before));
  }
  return deltas;
}

function solDelta(tx: ParsedTransactionLike, wallet: string): bigint | null {
  const keys = tx.transaction?.message?.accountKeys ?? [];
  const idx = keys.findIndex((k) => (typeof k === 'string' ? k : k?.pubkey) === wallet);
  const pre = tx.meta?.preBalances; const post = tx.meta?.postBalances;
  if (idx < 0 || !pre || !post || idx >= pre.length || idx >= post.length) return null;
  return BigInt(post[idx]) - BigInt(pre[idx]);
}

export function verifyParsedTransaction(tx: ParsedTransactionLike | null, exp: SettleExpectation): SettleVerification {
  if (!tx) return { status: 'unconfirmed' };
  if (tx.meta?.err) return { status: 'failed', detail: 'Transaction failed on-chain' };

  // 1. Memo must reference the request id
  const instructions = tx.transaction?.message?.instructions ?? [];
  const memoFound = instructions.some((ix) => {
    const pid = String((ix as { programId?: string }).programId ?? '');
    const blob = typeof ix.parsed === 'string' ? ix.parsed : JSON.stringify(ix.parsed ?? '');
    return (MEMO_PROGRAMS.has(pid) || ix.program === 'spl-memo') && blob.includes(exp.requestId);
  });
  if (!memoFound) return { status: 'mismatch', detail: 'Memo does not reference this request' };

  // 2. Recipient DELTAS must cover the quoted amount
  let expected = 0n;
  try { expected = BigInt(exp.amountBaseUnits); } catch { expected = 0n; }

  const SOL_MINTS = new Set(['SOL', 'So11111111111111111111111111111111111111112']);
  if (SOL_MINTS.has(exp.tokenMint)) {
    const delta = solDelta(tx, exp.recipientWallet);
    if (delta != null && (expected === 0n ? delta > 0n : delta >= expected)) return { status: 'paid' };
    // Self-payment (payer == recipient): the delta nets to ~0 (or negative), so
    // fall back to the EXECUTED SystemProgram transfer instruction itself —
    // jsonParsed shows exactly what ran; it cannot be faked. Memo already checked.
    const instructionCovers = instructions.some((ix) => {
      if (String((ix as { program?: string }).program ?? '') !== 'system') return false;
      const parsed = (ix as { parsed?: { type?: string; info?: { destination?: string; lamports?: number | string } } }).parsed;
      if (!parsed || parsed.type !== 'transfer') return false;
      const info = parsed.info;
      if (!info || info.destination !== exp.recipientWallet) return false;
      const lamports = typeof info.lamports === 'number'
        ? BigInt(Math.trunc(info.lamports))
        : BigInt(String(info.lamports ?? '0'));
      return expected > 0n && lamports >= expected;
    });
    if (instructionCovers) return { status: 'paid' };
    if (delta == null) return { status: 'mismatch', detail: 'Could not locate recipient account in transaction' };
    if (delta <= 0n) return { status: 'mismatch', detail: 'Recipient did not receive SOL' };
    return { status: 'mismatch', detail: 'SOL amount received is less than quoted' };
  }

  const deltas = tokenDeltas(tx);
  const received = deltas.get(`${exp.tokenMint}|${exp.recipientWallet}`) ?? 0n;
  if (received <= 0n) return { status: 'mismatch', detail: 'Recipient did not receive this token' };
  if (expected > 0n && received < expected) return { status: 'mismatch', detail: 'Token amount received is less than quoted' };
  return { status: 'paid' };
}

export async function verifyPaymentOnChain(signature: string, exp: SettleExpectation): Promise<SettleVerification> {
  const tx = (await getParsedTransaction(signature).catch(() => null)) as ParsedTransactionLike | null;
  return verifyParsedTransaction(tx, exp);
}
