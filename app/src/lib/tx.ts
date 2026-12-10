/**
 * Transaction construction (§5.3–5.5).
 *
 * SOL: SystemProgram.transfer. SPL: createTransferCheckedInstruction +
 * idempotent ATA creation for the recipient + Memo with request id.
 * Versioned transactions preferred. ⚠️ VERIFY @solana/web3.js + MWA compat.
 *
 * NOTE: buildPaymentTx pairs a summary (built client-side, used for Guardian
 * assessment) with message bytes built by the template-side kit builder
 * (template-patches/src/lib/payment-tx.ts). The summary is what the Guardian
 * scores; the kit builder runs in the template project with @solana/kit.
 */

import type { BuiltTx } from './SigningGateway';
import type { TxSummary } from './types';

export interface PaymentDraft {
  mint: string;                 // 'SOL' for native
  amountBaseUnits: string;
  decimals: number;
  recipient: string;
  requestId?: string;
  feeSolLamports?: string;
  includeAtaRent: boolean;
  ataRentLamports?: string;
  programIds: string[];
}

// Known program IDs are scored by the backend Guardian (15 pts each, cap 30,
// MEDIUM→HIGH). Callers pass the built program list through unchanged.

export function buildTokenSummary(draft: PaymentDraft): TxSummary {
  return {
    programs: draft.programIds,
    transfers: [{ mint: draft.mint, amountBaseUnits: draft.amountBaseUnits, fromOwner: true, to: draft.recipient }],
    approvals: [], revokes: [], setAuthorities: [], closes: [],
    hasMemo: !!draft.requestId, hasAtaCreation: draft.includeAtaRent, hasLookupTable: false,
    unknownAccountsInLut: false, recipientNeverSeen: true,
    transferPctOfBalance: undefined, frozenAccounts: 0,
  };
}

export function buildPaymentTx(draft: PaymentDraft, rawMessageBase64: string, mwaPayload: unknown): BuiltTx {
  return { messageBase64: rawMessageBase64, summary: buildTokenSummary(draft), mwaPayload };
}

export function buildRevokeSummary(mint: string, delegate: string): TxSummary {
  return {
    programs: ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'],
    transfers: [], approvals: [],
    revokes: [{ mint, delegate }], // Informational — protective action (§3C.3 B)
    setAuthorities: [], closes: [],
    hasMemo: false, hasAtaCreation: false, hasLookupTable: false,
    unknownAccountsInLut: false, recipientNeverSeen: false, frozenAccounts: 0,
  };
}
