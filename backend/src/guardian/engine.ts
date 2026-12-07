/**
 * Pre-Sign Risk Guardian — scoring engine
 * Pocket Spend v3.0 §3C.4 (transparent, rule-based, versioned)
 *
 * CoinGecko supplies inputs. This engine computes the score.
 * On-chain RPC reads are the primary source for authority/extension checks.
 * Fail-safe: missing data raises risk, never lowers it (§3C.6).
 */

import { COPY } from './explanations.js';
import type {
  Assessment, Band, Confidence, Factor, GuardianOptions,
  MarketInputs, OnChainMintFacts, TokenAssessmentInput, TxSummary,
} from './types.js';

export const SCORING_VERSION_DEFAULT = 1;

/** Known-program allowlist (§5.3). Unknown programs add risk. */
export const KNOWN_PROGRAMS = new Set([
  '11111111111111111111111111111111', // System
  'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', // SPL Token
  'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb', // Token-2022
  'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL', // Associated Token Account
  'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr', // Memo
  'ComputeBudget111111111111111111111111111111', // Compute Budget
]);

export const DANGEROUS_EXTENSIONS = new Set([
  'permanentDelegate',
  'transferHook',
  'defaultAccountState', // default frozen
  'nonTransferable',
  'pausable',
]);

const U64_MAX = '18446744073709551615';

function f(id: string, points: number, severity: Factor['severity'], evidence: Record<string, unknown> = {}): Factor {
  const c = COPY[id] ?? { title: id, explanation: '', learnMore: '' };
  return { id, points, severity, title: c.title, explanation: c.explanation, evidence };
}

export function bandForScore(score: number, sensitivity: 'standard' | 'strict' = 'standard'): Band {
  const shift = sensitivity === 'strict' ? 10 : 0;
  const s = score + shift; // strict lowers thresholds by 10
  if (s >= 70) return 'Critical';
  if (s >= 45) return 'High';
  if (s >= 20) return 'Medium';
  return 'Low';
}

export function bandRank(b: Band): number {
  return { Low: 0, Medium: 1, High: 2, Critical: 3 }[b];
}

export function raiseBand(b: Band, min: Band): Band {
  return bandRank(b) >= bandRank(min) ? b : min;
}

/** Assess a single token/mint. Pure function — fully unit-testable. */
export function assessToken(input: TokenAssessmentInput, opts: GuardianOptions = {}): Assessment {
  const sensitivity = opts.sensitivity ?? 'standard';
  const scoringVersion = opts.scoringVersion ?? SCORING_VERSION_DEFAULT;
  const now = opts.now ?? new Date();
  const factors: Factor[] = [];
  const missingData: string[] = [];
  const oc: OnChainMintFacts | null = input.onChain ?? null;
  const m: MarketInputs | null = input.market ?? null;
  const canonical = oc?.canonical === true;

  // --- On-chain authority checks (primary source: RPC) ---
  if (oc) {
    if (oc.mintAuthority && !canonical) {
      factors.push(f('MINT_AUTHORITY_ACTIVE', 20, 'High', { mintAuthority: oc.mintAuthority, canonical: false }));
    }
    if (oc.freezeAuthority && !canonical) {
      factors.push(f('FREEZE_AUTHORITY_ACTIVE', 15, 'Medium', { freezeAuthority: oc.freezeAuthority, canonical: false }));
    }
    if (canonical && (oc.mintAuthority || oc.freezeAuthority)) {
      factors.push(f('CANONICAL_FACT', 0, 'Info', { mintAuthority: oc.mintAuthority, freezeAuthority: oc.freezeAuthority, canonical: true }));
    }
    const dangerous = oc.extensions.filter((e) => DANGEROUS_EXTENSIONS.has(e));
    if (dangerous.length > 0) {
      factors.push(f('DANGEROUS_EXTENSION', 25, 'High', { extensions: dangerous, ownerProgram: oc.ownerProgram }));
    }
  } else if (!input.rpcUnavailable) {
    missingData.push('onchain_mint_facts');
  }

  // --- Market checks (CoinGecko inputs) ---
  const marketUnavailable = input.marketUnavailable === true || m == null;
  if (m) {
    if (m.impersonation) {
      factors.push(f('IMPERSONATION', 40, 'Critical', { symbol: m.symbol, name: m.name }));
    }
    if (m.tokenAgeDays != null) {
      if (m.tokenAgeDays < 1) factors.push(f('TOKEN_AGE_LT_24H', 15, 'Medium', { ageDays: m.tokenAgeDays }));
      else if (m.tokenAgeDays < 7) factors.push(f('TOKEN_AGE_LT_7D', 8, 'Low', { ageDays: m.tokenAgeDays }));
      else if (m.tokenAgeDays < 30) factors.push(f('TOKEN_AGE_LT_30D', 3, 'Low', { ageDays: m.tokenAgeDays }));
    } else {
      missingData.push('token_age');
    }
    if (m.liquidityUsd != null) {
      if (m.liquidityUsd < 5_000) factors.push(f('LIQUIDITY_LT_5K', 20, 'High', { liquidityUsd: m.liquidityUsd }));
      else if (m.liquidityUsd < 50_000) factors.push(f('LIQUIDITY_LT_50K', 12, 'Medium', { liquidityUsd: m.liquidityUsd }));
      else if (m.liquidityUsd < 250_000) factors.push(f('LIQUIDITY_LT_250K', 5, 'Low', { liquidityUsd: m.liquidityUsd }));
    } else {
      missingData.push('liquidity');
    }
    if (input.positionUsd != null && m.liquidityUsd != null && m.liquidityUsd > 0) {
      const pct = (input.positionUsd / m.liquidityUsd) * 100;
      if (pct > 10) factors.push(f('POSITION_VS_POOL', 10, 'Medium', { positionUsd: input.positionUsd, liquidityUsd: m.liquidityUsd, pct }));
    }
    if (m.volume24hUsd != null && m.liquidityUsd != null && m.liquidityUsd > 0) {
      const ratio = m.volume24hUsd / m.liquidityUsd;
      if (ratio > 20) factors.push(f('VOLUME_LIQUIDITY_HIGH', 8, 'Medium', { ratio }));
    }
    if (m.top10HolderSharePct != null) {
      if (m.top10HolderSharePct > 50) factors.push(f('TOP10_GT_50', 15, 'High', { top10: m.top10HolderSharePct }));
      else if (m.top10HolderSharePct > 30) factors.push(f('TOP10_GT_30', 8, 'Medium', { top10: m.top10HolderSharePct }));
    } else {
      missingData.push('holder_distribution');
    }
    if (m.sellSharePct != null && m.tradeCount != null && m.tradeCount >= 50 && m.sellSharePct > 70) {
      factors.push(f('SELL_PRESSURE', 10, 'Medium', { sellSharePct: m.sellSharePct, tradeCount: m.tradeCount }));
    }
    if (m.priceChange1hPct != null && m.priceChange1hPct <= -50) {
      factors.push(f('PRICE_DROP_1H', 15, 'High', { change1h: m.priceChange1hPct }));
    }
    if (m.priceChange24hPct != null && m.priceChange24hPct <= -50) {
      factors.push(f('PRICE_DROP_24H', 10, 'Medium', { change24h: m.priceChange24hPct }));
    }
    if (m.top3TraderSharePct != null && m.top3TraderSharePct > 60) {
      factors.push(f('TOP_TRADER_CONCENTRATION', 8, 'Medium', { top3: m.top3TraderSharePct }));
    }
    if (!m.listed && (m.poolCount ?? 0) === 0) {
      factors.push(f('NO_LISTING_NO_POOLS', 15, 'Medium', { listed: false, poolCount: m.poolCount ?? 0 }));
    }
  }

  // --- Fail-safe (§3C.6): missing data raises risk ---
  let insufficientPoints = 0;
  if (marketUnavailable) {
    insufficientPoints += 10;
    missingData.push('market_data');
  }
  if (input.rpcUnavailable) {
    insufficientPoints += 10;
    missingData.push('rpc');
  }
  if (insufficientPoints > 0) {
    factors.push(f('INSUFFICIENT_DATA', insufficientPoints, 'Medium', { missing: [...missingData] }));
  }
  if (m && !m.listed && m.liquidityUsd == null && m.poolCount === 0) {
    // No market data at all (devnet / new token) — distinct label
    if (!factors.some((x) => x.id === 'NO_MARKET_DATA')) {
      factors.push(f('NO_MARKET_DATA', 0, 'Medium', { listed: false }));
    }
  }

  const rawScore = Math.min(100, factors.reduce((s, x) => s + x.points, 0));
  let band = bandForScore(rawScore, sensitivity);
  let overrideApplied: string | undefined;

  // --- Overrides (can only raise the band) ---
  const has = (id: string) => factors.some((x) => x.id === id);
  if (has('IMPERSONATION')) { band = raiseBand(band, 'Critical'); overrideApplied = 'IMPERSONATION→Critical'; }
  if (has('DANGEROUS_EXTENSION') && input.context === 'receive') { band = raiseBand(band, 'High'); overrideApplied = overrideApplied ?? 'DANGEROUS_EXTENSION(receive)→High'; }
  const highSeverityCount = factors.filter((x) => x.severity === 'High' || x.severity === 'Critical').length;
  if (highSeverityCount >= 2) { band = raiseBand(band, 'High'); overrideApplied = overrideApplied ?? '2+ High factors→High'; }

  // --- Fail-safe minimum bands ---
  let limitedData = false;
  if (marketUnavailable && !input.rpcUnavailable) { band = raiseBand(band, 'Medium'); limitedData = true; }
  if (marketUnavailable && input.rpcUnavailable) { band = raiseBand(band, 'High'); limitedData = true; }
  if (m && !m.listed && m.liquidityUsd == null) { band = raiseBand(band, 'Medium'); limitedData = true; }

  // Confidence: Low when data is missing
  let confidence: Confidence = 'High';
  if (missingData.length >= 3 || (marketUnavailable && input.rpcUnavailable)) confidence = 'Low';
  else if (missingData.length >= 1 || limitedData) confidence = 'Medium';
  // Confidence Low + computed Low → display Medium (§3C.6)
  if (confidence === 'Low' && band === 'Low') { band = 'Medium'; limitedData = true; }

  if (factors.length === 0 || factors.every((x) => x.points === 0 && x.severity === 'Info')) {
    factors.push(f('CHECKED_CLEAN', 0, 'Info', {}));
  }

  return {
    assessmentId: `ra_${now.getTime().toString(36)}${Math.random().toString(36).slice(2, 8)}`,
    band, score: rawScore, confidence, factors, missingData,
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + 60_000).toISOString(),
    scoringVersion, sensitivity,
    source: input.marketUnavailable ? 'rpc' : oc ? 'mixed' : 'coingecko',
    stale: false, limitedData, overrideApplied,
  };
}

/** Assess a built transaction (local decode summary + token assessments). */
export function assessTransaction(
  tx: TxSummary,
  tokenAssessments: Assessment[],
  opts: GuardianOptions = {},
): Assessment {
  const sensitivity = opts.sensitivity ?? 'standard';
  const scoringVersion = opts.scoringVersion ?? SCORING_VERSION_DEFAULT;
  const now = opts.now ?? new Date();
  const factors: Factor[] = [];
  const missingData: string[] = [];

  // Merge token-level factors (dedupe by id, keep max points)
  const byId = new Map<string, Factor>();
  for (const a of tokenAssessments) {
    for (const x of a.factors) {
      const prev = byId.get(x.id);
      if (!prev || x.points > prev.points) byId.set(x.id, x);
    }
    for (const md of a.missingData) if (!missingData.includes(md)) missingData.push(md);
  }
  for (const x of byId.values()) factors.push(x);

  // --- Transaction-level checks ---
  for (const a of tx.approvals) {
    const unlimited = a.isMaxU64 || a.amountBaseUnits === U64_MAX;
    if (unlimited && !a.delegateKnown) {
      factors.push(f('UNLIMITED_DELEGATE_UNKNOWN', 25, 'High', { mint: a.mint, delegate: a.delegate }));
    } else if (!a.delegateKnown) {
      factors.push(f('DELEGATE_UNKNOWN', 8, 'Medium', { mint: a.mint, delegate: a.delegate }));
    }
  }
  for (const s of tx.setAuthorities) {
    if (!s.known) {
      factors.push(f('SET_AUTHORITY_UNKNOWN', 30, 'High', { mint: s.mint, newAuthority: s.newAuthority, type: s.authorityType, mintHeld: s.mintHeld }));
    }
  }
  const unknownPrograms = tx.programs.filter((p) => !KNOWN_PROGRAMS.has(p));
  if (unknownPrograms.length > 0) {
    const pts = Math.min(30, unknownPrograms.length * 15);
    factors.push(f('UNKNOWN_PROGRAM', pts, unknownPrograms.length > 2 ? 'High' : 'Medium', { programs: unknownPrograms }));
  }
  for (const c of tx.closes) {
    if (!c.ownedByUser) factors.push(f('CLOSE_NOT_OWNED', 15, 'Medium', { account: c.account }));
  }
  if (tx.recipientNeverSeen) {
    const pct = tx.transferPctOfBalance ?? 0;
    if (pct > 50) factors.push(f('TRANSFER_NEVER_SEEN_LARGE', 10, 'Medium', { pct }));
    else factors.push(f('TRANSFER_NEVER_SEEN', 0, 'Low', { pct }));
  }
  if (tx.hasAtaCreation) factors.push(f('ATA_CREATION', 0, 'Info', {}));
  if (!tx.hasMemo && tx.transfers.length > 0) factors.push(f('MEMO_MISSING', 0, 'Low', {}));
  if (tx.hasLookupTable && tx.unknownAccountsInLut) factors.push(f('LUT_UNKNOWN', 0, 'Medium', {}));

  // Existing delegates on user's accounts
  for (const d of tx.existingDelegates ?? []) {
    if (!d.known && d.unlimited) factors.push(f('EXISTING_UNLIMITED_DELEGATE', 0, 'High', { mint: d.mint, delegate: d.delegate }));
    else if (!d.known) factors.push(f('EXISTING_DELEGATE_UNKNOWN', 0, 'Medium', { mint: d.mint, delegate: d.delegate }));
  }
  if ((tx.frozenAccounts ?? 0) > 0) factors.push(f('FROZEN_ACCOUNT', 0, 'Info', { count: tx.frozenAccounts }));

  // Revoke is protective — informational, never penalized
  const isPureRevoke = tx.revokes.length > 0 && tx.transfers.length === 0 && tx.approvals.length === 0;
  if (isPureRevoke) factors.push(f('REVOKE_PROTECTIVE', 0, 'Info', { revokes: tx.revokes }));

  const rawScore = Math.min(100, factors.reduce((s, x) => s + x.points, 0));
  let band = bandForScore(rawScore, sensitivity);
  let overrideApplied: string | undefined;
  const has = (id: string) => factors.some((x) => x.id === id);

  if (has('IMPERSONATION')) { band = raiseBand(band, 'Critical'); overrideApplied = 'IMPERSONATION→Critical'; }
  if (has('UNLIMITED_DELEGATE_UNKNOWN')) { band = raiseBand(band, 'High'); overrideApplied = overrideApplied ?? 'UNLIMITED_DELEGATE→High'; }
  if (tx.setAuthorities.some((s) => !s.known && s.mintHeld)) { band = raiseBand(band, 'Critical'); overrideApplied = overrideApplied ?? 'SET_AUTHORITY(held)→Critical'; }
  const highCount = factors.filter((x) => x.severity === 'High' || x.severity === 'Critical').length;
  if (highCount >= 2) { band = raiseBand(band, 'High'); overrideApplied = overrideApplied ?? '2+ High factors→High'; }

  // Pure revoke of a known-bad delegate should never be blocked as Critical on its own;
  // token factors still apply, but the protective action itself adds no risk.
  if (isPureRevoke && band === 'Critical' && !has('IMPERSONATION') && !tx.setAuthorities.some((s) => !s.known && s.mintHeld)) {
    band = 'High';
  }

  let confidence: Confidence = missingData.length >= 3 ? 'Low' : missingData.length >= 1 ? 'Medium' : 'High';
  const limitedData = missingData.length > 0;
  if (confidence === 'Low' && band === 'Low') band = 'Medium';

  if (factors.length === 0) factors.push(f('CHECKED_CLEAN', 0, 'Info', {}));

  return {
    assessmentId: `ra_${now.getTime().toString(36)}${Math.random().toString(36).slice(2, 8)}`,
    band, score: rawScore, confidence, factors, missingData,
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + 60_000).toISOString(),
    scoringVersion, sensitivity,
    source: tokenAssessments[0]?.source ?? 'mixed',
    stale: false, limitedData, overrideApplied,
  };
}

/** UI tier gate (§3C.5). */
export function uiTierFor(band: Band): 'Low' | 'Medium' | 'High' | 'Critical' {
  return band;
}

/** Freshness check for assessment binding (§3C.7). */
export function isAssessmentFresh(a: Assessment, messageHash: string, now = new Date()): boolean {
  if (a.messageHash && a.messageHash !== messageHash) return false;
  return now.getTime() <= new Date(a.expiresAt).getTime();
}
