/**
 * Solana RPC reads (§5.2). On-chain reads are the PRIMARY source for
 * authority/extension checks — more trustworthy than third-party data (§0 #8).
 */

import { Connection, PublicKey } from '@solana/web3.js';
import { env } from './env.js';
import type { OnChainMintFacts } from '../guardian/types.js';
import { canonicalAllowlist } from '../guardian/allowlist.js';

export const connection = new Connection(env.solanaRpcUrl, 'confirmed');

const TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const TOKEN_2022_PROGRAM = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
export const INCINERATOR = '1nc1nerator11111111111111111111111111111111';

type ParsedMint = {
  info?: {
    decimals?: number;
    supply?: string;
    mintAuthority?: string | null;
    freezeAuthority?: string | null;
    extensions?: Array<{ extension?: string; state?: unknown }>;
  };
};

/** Read mint facts via getAccountInfo (jsonParsed). ⚠️ VERIFY Token-2022 field names per SDK version. */
export async function getMintFacts(mint: string): Promise<OnChainMintFacts | null> {
  // jsonParsed encoding requested via RPC; cast because web3.js typings vary by version.
  const info = (await (connection.getAccountInfo as (...a: unknown[]) => Promise<unknown>)(
    new PublicKey(mint),
    { encoding: 'jsonParsed' },
  )) as unknown as {
    owner?: PublicKey; data?: ParsedMint;
  } | null;
  if (!info?.data?.info) return null;
  const owner = info.owner?.toBase58() ?? '';
  const parsed = info.data.info;
  const extensions = (parsed.extensions ?? []).map((e) => String(e.extension ?? ''));
  const canonical = canonicalAllowlist.isCanonical(mint);
  return {
    mint,
    decimals: parsed.decimals ?? 0,
    supply: parsed.supply ?? '0',
    mintAuthority: parsed.mintAuthority ?? null,
    freezeAuthority: parsed.freezeAuthority ?? null,
    ownerProgram: owner === TOKEN_PROGRAM ? 'spl-token' : owner === TOKEN_2022_PROGRAM ? 'token-2022' : 'unknown',
    extensions,
    canonical,
    canonicalSymbol: canonicalAllowlist.entryForMint(mint)?.symbol,
  };
}

export async function getParsedTokenAccountsByOwner(owner: string) {
  return connection.getParsedTokenAccountsByOwner(new PublicKey(owner), {
    programId: new PublicKey(TOKEN_PROGRAM),
  });
}

export async function getTokenLargestAccounts(mint: string) {
  return connection.getTokenLargestAccounts(new PublicKey(mint));
}

export async function getSignaturesForAddress(address: string, limit = 100, before?: string) {
  return connection.getSignaturesForAddress(new PublicKey(address), { limit, before });
}

export async function getParsedTransaction(signature: string) {
  return connection.getParsedTransaction(signature, { maxSupportedTransactionVersion: 0 });
}

export async function getBalanceLamports(owner: string): Promise<number> {
  return connection.getBalance(new PublicKey(owner));
}

export async function getLatestBlockhash() {
  return connection.getLatestBlockhash('confirmed');
}

export async function getSignatureStatuses(signatures: string[]) {
  return connection.getSignatureStatuses(signatures);
}
