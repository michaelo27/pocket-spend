/**
 * Payment settle verification — Appendix C (unit, no network).
 * Pure verification over parsed transactions.
 */

import { describe, it, expect } from 'vitest';
import { verifyParsedTransaction, type ParsedTransactionLike, type SettleExpectation } from '../src/lib/settle.js';

const REQ: SettleExpectation = { requestId: 'req_test_123', recipientWallet: 'RecipientWallet1111111111111111111111111111', tokenMint: 'MintXYZ', amountBaseUnits: '2500000' };

const baseTx = (over: Partial<ParsedTransactionLike> = {}): ParsedTransactionLike => ({
  meta: {
    err: null,
    preTokenBalances: [],
    postTokenBalances: [
      { accountIndex: 1, mint: 'MintXYZ', owner: 'RecipientWallet1111111111111111111111111111', uiTokenAmount: { amount: '2500000' } },
    ],
  },
  transaction: {
    message: {
      accountKeys: ['PayerWallet1111111111111111111111111111111', 'RecipientWallet1111111111111111111111111111'],
      instructions: [
        { programId: 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr', parsed: 'pocketspend:req_test_123' },
      ],
    },
  },
  ...over,
} as ParsedTransactionLike);

describe('settle verification', () => {
  it('valid payment → paid', () => {
    expect(verifyParsedTransaction(baseTx(), REQ)).toEqual({ status: 'paid' });
  });

  it('missing memo → mismatch', () => {
    const tx = baseTx();
    tx.transaction!.message!.instructions = [{ programId: '11111111111111111111111111111111', parsed: {} }];
    const r = verifyParsedTransaction(tx, REQ);
    expect(r).toMatchObject({ status: 'mismatch' });
  });

  it('wrong recipient → mismatch', () => {
    const tx = baseTx();
    tx.meta!.postTokenBalances![0].owner = 'SomeoneElse1111111111111111111111111111111';
    expect(verifyParsedTransaction(tx, REQ)).toMatchObject({ status: 'mismatch' });
  });

  it('amount too small → mismatch', () => {
    const tx = baseTx();
    tx.meta!.postTokenBalances![0].uiTokenAmount!.amount = '100';
    expect(verifyParsedTransaction(tx, REQ)).toMatchObject({ status: 'mismatch', detail: expect.stringContaining('less than quoted') });
  });

  it('amount equal to pre-existing holding, zero delta → mismatch', () => {
    const tx = baseTx();
    tx.meta!.preTokenBalances = [{ accountIndex: 1, mint: 'MintXYZ', owner: 'RecipientWallet1111111111111111111111111111', uiTokenAmount: { amount: '2500000' } }];
    expect(verifyParsedTransaction(tx, REQ)).toMatchObject({ status: 'mismatch' });
  });

  it('failed on-chain → failed', () => {
    const tx = baseTx({ meta: { err: { InstructionError: [0, 'Custom'] } } as never });
    expect(verifyParsedTransaction(tx, REQ)).toMatchObject({ status: 'failed' });
  });

  it('unknown signature → unconfirmed', () => {
    expect(verifyParsedTransaction(null, REQ)).toEqual({ status: 'unconfirmed' });
  });

  it('SOL path: recipient delta >= expected → paid', () => {
    const tx: ParsedTransactionLike = {
      meta: { err: null, preBalances: [5000, 100], postBalances: [4990, 100 + 1_000_000] },
      transaction: {
        message: {
          accountKeys: ['Payer1111111111111111111111111111111111111', 'RecipientWallet1111111111111111111111111111'],
          instructions: [{ programId: 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr', parsed: 'req_test_123' }],
        },
      },
    };
    expect(verifyParsedTransaction(tx, { ...REQ, tokenMint: 'SOL', amountBaseUnits: '1000000' })).toEqual({ status: 'paid' });
  });

  it('SOL self-payment (payer == recipient): delta nets to ~0, parsed transfer covers → paid', () => {
    const tx: ParsedTransactionLike = {
      meta: { err: null, preBalances: [5_000_000_000], postBalances: [4_999_995_000] },
      transaction: {
        message: {
          accountKeys: ['PayerIsAlsoRecipient1111111111111111111111'],
          instructions: [
            { program: 'system', programId: '11111111111111111111111111111111', parsed: { type: 'transfer', info: { source: 'PayerIsAlsoRecipient1111111111111111111111', destination: 'RecipientWallet1111111111111111111111111111', lamports: 370_600_000 } } },
            { program: 'spl-memo', programId: 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr', parsed: 'req_test_123' },
          ] as never,
        },
      },
    };
    expect(verifyParsedTransaction(tx, { ...REQ, tokenMint: 'SOL', amountBaseUnits: '370600000' })).toEqual({ status: 'paid' });
  });

  it('SOL transfer instruction smaller than quote → mismatch', () => {
    const tx: ParsedTransactionLike = {
      meta: { err: null, preBalances: [5_000_000_000], postBalances: [4_999_995_000] },
      transaction: {
        message: {
          accountKeys: ['PayerIsAlsoRecipient1111111111111111111111'],
          instructions: [
            { program: 'system', programId: '11111111111111111111111111111111', parsed: { type: 'transfer', info: { source: 'PayerIsAlsoRecipient1111111111111111111111', destination: 'RecipientWallet1111111111111111111111111111', lamports: 100 } } },
            { program: 'spl-memo', programId: 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr', parsed: 'req_test_123' },
          ] as never,
        },
      },
    };
    expect(verifyParsedTransaction(tx, { ...REQ, tokenMint: 'SOL', amountBaseUnits: '370600000' })).toMatchObject({ status: 'mismatch' });
  });

  it('wrapped-SOL mint (So111…12) is treated as native SOL', () => {
    const tx: ParsedTransactionLike = {
      meta: { err: null, preBalances: [5_000_000_000], postBalances: [4_999_995_000] },
      transaction: {
        message: {
          accountKeys: ['PayerIsAlsoRecipient1111111111111111111111'],
          instructions: [
            { program: 'system', programId: '11111111111111111111111111111111', parsed: { type: 'transfer', info: { source: 'PayerIsAlsoRecipient1111111111111111111111', destination: 'RecipientWallet1111111111111111111111111111', lamports: 83_700_000 } } },
            { program: 'spl-memo', programId: 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr', parsed: 'req_test_123' },
          ] as never,
        },
      },
    };
    expect(verifyParsedTransaction(tx, { ...REQ, tokenMint: 'So11111111111111111111111111111111111111112', amountBaseUnits: '83700000' })).toEqual({ status: 'paid' });
  });
});
