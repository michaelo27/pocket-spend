/**
 * Guardian types — Pocket Spend v3.0 §3C
 * The Guardian computes its own transparent, rule-based score.
 * CoinGecko supplies inputs; it does not return a risk verdict.
 */

export type Band = 'Low' | 'Medium' | 'High' | 'Critical';
export type Confidence = 'High' | 'Medium' | 'Low';
export type Sensitivity = 'standard' | 'strict';
export type RiskContext = 'receive' | 'hold' | 'pay' | 'transfer' | 'revoke' | 'approve';

/** On-chain facts read directly from Solana RPC (primary source for authority checks). */
export interface OnChainMintFacts {
  mint: string;
  decimals: number;
  supply: string;
  mintAuthority: string | null; // null = revoked / no authority
  freezeAuthority: string | null;
  ownerProgram: 'spl-token' | 'token-2022' | 'unknown';
  /** Token-2022 extension names, e.g. 'permanentDelegate', 'transferHook', 'defaultAccountState' */
  extensions: string[];
  /** True when the mint is a canonical known-issuer mint (allowlist). */
  canonical: boolean;
  canonicalSymbol?: string;
}

/** Market inputs from CoinGecko (via proxy). Every field is optional — missing = unknown. */
export interface MarketInputs {
  priceUsd?: number;
  marketCapUsd?: number;
  fdvUsd?: number;
  volume24hUsd?: number;
  liquidityUsd?: number; // total reserve USD across pools
  poolCount?: number;
  topPoolSharePct?: number; // % of liquidity in the largest pool (0-100)
  tokenAgeDays?: number;
  top10HolderSharePct?: number; // excluding pools/vaults/incinerator
  holderCount?: number;
  sellSharePct?: number; // recent trades: % sells (0-100)
  tradeCount?: number;
  priceChange1hPct?: number;
  priceChange24hPct?: number;
  top3TraderSharePct?: number; // % of recent volume by top-3 traders
  listed: boolean; // present in CoinGecko coin lookup
  symbol?: string;
  name?: string;
  /** Symbol matches a canonical coin but mint differs → impersonation. */
  impersonation: boolean;
  trending?: boolean;
}

export interface TokenAssessmentInput {
  mint: string;
  onChain?: OnChainMintFacts | null;
  market?: MarketInputs | null;
  /** User's position value in USD (for position-vs-pool check). */
  positionUsd?: number;
  context?: RiskContext;
  /** True when CoinGecko was unreachable / returned nothing usable. */
  marketUnavailable?: boolean;
  /** True when RPC was unreachable. */
  rpcUnavailable?: boolean;
}

/** Transaction-level summary decoded locally (no network). */
export interface TxSummary {
  programs: string[];
  transfers: Array<{ mint: string | 'SOL'; amountBaseUnits: string; fromOwner: boolean; to: string }>;
  approvals: Array<{ mint: string; delegate: string; amountBaseUnits: string; isMaxU64: boolean; delegateKnown: boolean }>;
  revokes: Array<{ mint: string; delegate: string }>;
  setAuthorities: Array<{ mint: string; newAuthority: string; authorityType: 'mint' | 'freeze' | 'accountOwner'; known: boolean; mintHeld: boolean }>;
  closes: Array<{ account: string; ownedByUser: boolean }>;
  hasMemo: boolean;
  hasAtaCreation: boolean;
  hasLookupTable: boolean;
  unknownAccountsInLut: boolean;
  /** Recipient has never interacted with this wallet before. */
  recipientNeverSeen: boolean;
  /** Transfer amount as % of wallet balance for that mint (0-100+). */
  transferPctOfBalance?: number;
  /** Existing delegates on the user's token accounts. */
  existingDelegates?: Array<{ mint: string; delegate: string; delegatedAmount: string; known: boolean; unlimited: boolean }>;
  frozenAccounts?: number;
}

export interface Factor {
  id: string;
  points: number;
  severity: 'Low' | 'Medium' | 'High' | 'Critical' | 'Info';
  title: string;
  explanation: string;
  evidence: Record<string, unknown>;
}

export interface Assessment {
  assessmentId: string;
  messageHash?: string;
  band: Band;
  score: number; // 0-100, capped
  confidence: Confidence;
  factors: Factor[];
  missingData: string[];
  createdAt: string;
  expiresAt: string;
  scoringVersion: number;
  sensitivity: Sensitivity;
  source: 'coingecko' | 'cache' | 'rpc' | 'fixture' | 'mixed';
  stale: boolean;
  limitedData: boolean;
  overrideApplied?: string;
}

export interface GuardianOptions {
  sensitivity?: Sensitivity;
  scoringVersion?: number;
  now?: Date;
}
