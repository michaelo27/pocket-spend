/**
 * SigningGateway — the ONLY MWA signing call site (§6.4).
 * A lint rule / CI check fails the build if any other file imports the
 * MWA signing function. See scripts/check-signing-gateway.sh.
 *
 * Pipeline: hash → assess → ensureFresh → UI tier gate → audit → sign
 *
 * Note: messageHash is SHA-256 over the base64-encoded serialized message
 * (deterministic, unique per message). expo-crypto is used so the code runs
 * on Hermes; the hash is a binding key only.
 */

import * as Crypto from 'expo-crypto';
import { guardianClient } from './api';
import { walletClient } from './wallet';
import type { Assessment, TxSummary } from './types';

export interface BuiltTx {
  /** Serialized message bytes (base64) — hashed for binding. */
  messageBase64: string;
  summary: TxSummary;
  /** Opaque tx handle passed to MWA after approval. */
  mwaPayload: unknown;
}

export interface SignContext {
  kind: 'payment' | 'transfer' | 'revoke' | 'approve';
  requestId?: string;
}

export type SignResult =
  | { status: 'SIGNED'; signature: string; assessmentId: string }
  | { status: 'REJECTED' | 'BLOCKED' | 'CANCELLED' | 'FAILED'; reason?: string };

export async function messageHash(tx: BuiltTx): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, tx.messageBase64);
}

/** UI confirmation is injected so this module stays testable without a UI. */
export type ConfirmFn = (tx: BuiltTx, a: Assessment) => Promise<{ outcome: 'APPROVED' | 'BLOCKED' | 'CANCELLED'; override?: boolean }>;

export async function requestSignature(tx: BuiltTx, ctx: SignContext, confirm: ConfirmFn): Promise<SignResult> {
  const hash = await messageHash(tx);
  let assessment = await guardianClient.assessTransaction(hash, tx.summary);

  // Re-run if stale or hash changed (§3C.2 step 6, §3C.7)
  const fresh = assessment.messageHash === hash && Date.now() <= new Date(assessment.expiresAt).getTime();
  if (!fresh) assessment = await guardianClient.assessTransaction(hash, tx.summary);

  const decision = await confirm(tx, assessment);
  if (decision.outcome !== 'APPROVED') {
    return { status: decision.outcome === 'BLOCKED' ? 'BLOCKED' : 'CANCELLED' };
  }

  // Audit log (local SQLite in production) — no sensitive detail (§9.5)
  const overrideTag = decision.override && assessment.band === 'Critical' ? 'OVERRIDE_CRITICAL' : decision.override ? 'OVERRIDE' : undefined;
  console.log('[SigningGateway] audit', { hash: hash.slice(0, 12), band: assessment.band, override: overrideTag ?? false, assessmentId: assessment.assessmentId });

  // The ONLY MWA call site in the app.
  try {
    const signature = await walletClient.signAndSend(tx.mwaPayload);
    return { status: 'SIGNED', signature, assessmentId: assessment.assessmentId };
  } catch {
    return { status: 'REJECTED' };
  }
}
