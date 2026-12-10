/**
 * Payment transaction builder (§5.3–5.5) — real @solana/kit v8 implementation.
 *
 * Builds the EXACT message the Guardian assesses and the wallet signs:
 * SystemProgram.transfer (native SOL) + Memo(requestId) as a single
 * version-0 transaction message with one sending signer (the wallet).
 * The message bytes (base64) are handed to the SigningGateway for the
 * binding hash, so what is scored is what is signed.
 *
 * Every step is stage-tagged: if anything throws, the error message names
 * the exact stage (buildSolPayment(client|memo|encode|…)).
 */

import {
  AccountRole,
  appendTransactionMessageInstruction,
  assertIsTransactionMessageWithSingleSendingSigner,
  compileTransactionMessage,
  createTransactionMessage,
  getBase64Decoder,
  getCompiledTransactionMessageEncoder,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  address,
  type Address,
  type Instruction,
  type TransactionMessage,
  type TransactionMessageWithSingleSendingSigner,
  type TransactionSendingSigner,
} from '@solana/kit';
import { getAddMemoInstruction } from '@solana-program/memo';
import type { SolanaClient } from '@/features/cluster/data-access/create-solana-client';
import { buildTokenSummary } from './tx';
import type { PaymentDraft } from './tx';
import type { TxSummary } from './types';

export const SYSTEM_PROGRAM = address('11111111111111111111111111111111');
export const MEMO_PROGRAM = address('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');

/** SystemInstruction::Transfer (index 2): u32 LE discriminator + u64 LE lamports. No DataView (Hermes-safe). */
export function encodeSystemTransfer(lamports: bigint): Uint8Array {
  const data = new Uint8Array(12);
  data[0] = 2; // SystemInstruction::Transfer, little-endian u32
  let rest = lamports;
  for (let i = 0; i < 8; i++) {
    data[4 + i] = Number(rest & 0xffn);
    rest = rest >> 8n;
  }
  return data;
}

export function buildTransferSolInstruction(args: {
  source: Address;
  destination: Address;
  lamports: bigint;
}): Instruction {
  return {
    programAddress: SYSTEM_PROGRAM,
    accounts: [
      { address: args.source, role: AccountRole.WRITABLE_SIGNER },
      { address: args.destination, role: AccountRole.WRITABLE },
    ],
    data: encodeSystemTransfer(args.lamports),
  };
}

export interface BuiltSolPayment {
  message: TransactionMessage & TransactionMessageWithSingleSendingSigner;
  messageBase64: string;
  summary: TxSummary;
}

function stage<T>(name: string, run: () => T): T {
  try {
    return run();
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e);
    throw new Error(`${name}: ${detail}`);
  }
}

async function stageAsync<T>(name: string, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e);
    throw new Error(`${name}: ${detail}`);
  }
}

export async function buildSolPayment(args: {
  client: SolanaClient;
  payerAddress: Address;
  recipient: string;
  amountBaseUnits: string;
  decimals: number;
  requestId: string;
  getTransactionSigner: (address: Address, minContextSlot: bigint) => TransactionSendingSigner;
}): Promise<BuiltSolPayment> {
  if (!/^\d+$/.test(args.amountBaseUnits)) throw new Error('validate: Amount must be a base-unit integer');
  const lamports = BigInt(args.amountBaseUnits);
  if (lamports <= 0n) throw new Error('validate: Amount must be greater than zero');

  const recipient = stage('address', () => address(args.recipient));

  const {
    context: { slot: minContextSlot },
    value: latestBlockhash,
  } = await stageAsync('rpc.getLatestBlockhash', () => args.client.rpc.getLatestBlockhash({ commitment: 'confirmed' }).send());

  const transactionSigner = stage('getTransactionSigner', () => args.getTransactionSigner(args.payerAddress, minContextSlot));

  const transferIx = stage('transferInstruction', () =>
    buildTransferSolInstruction({ source: args.payerAddress, destination: recipient, lamports }),
  );
  const memoIx = stage('memoInstruction', () => getAddMemoInstruction({ memo: args.requestId }));

  const message = stage('pipe', () =>
    pipe(
      createTransactionMessage({ version: 0 }),
      (m) => setTransactionMessageFeePayerSigner(transactionSigner, m),
      (m) => setTransactionMessageLifetimeUsingBlockhash(latestBlockhash, m),
      (m) => appendTransactionMessageInstruction(transferIx, m),
      (m) => appendTransactionMessageInstruction(memoIx, m),
    ),
  );

  stage('assertSingleSendingSigner', () => assertIsTransactionMessageWithSingleSendingSigner(message));

  const compiled = stage('compile', () => compileTransactionMessage(message));
  const encoded = stage('encodeMessage', () => getCompiledTransactionMessageEncoder().encode(compiled));
  const messageBase64 = stage('base64', () => getBase64Decoder().decode(encoded) as string);

  const summary = stage('summary', () => {
    const draft: PaymentDraft = {
      mint: 'SOL',
      amountBaseUnits: lamports.toString(),
      decimals: args.decimals,
      recipient: args.recipient,
      requestId: args.requestId,
      includeAtaRent: false,
      programIds: [String(SYSTEM_PROGRAM), String(MEMO_PROGRAM)],
    };
    return buildTokenSummary(draft);
  });

  return { message, messageBase64, summary };
}
