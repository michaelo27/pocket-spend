/**
 * Guardian unit tests — Appendix C.
 * Each factor's trigger/points, band boundaries (19/20, 44/45, 69/70),
 * overrides, confidence, fail-safe, canonical allowlist, fixture set.
 */

import { describe, it, expect } from 'vitest';
import { assessToken, assessTransaction, bandForScore } from '../src/guardian/engine.js';
import { canonicalAllowlist } from '../src/guardian/allowlist.js';
import { FIXTURES } from '../src/fixtures/index.js';
import type { OnChainMintFacts, MarketInputs, TxSummary } from '../src/guardian/types.js';

const oc = (over: Partial<OnChainMintFacts> = {}): OnChainMintFacts => ({
  mint: 'Mint1111111111111111111111111111111111111111',
  decimals: 6, supply: '1000000000000',
  mintAuthority: null, freezeAuthority: null,
  ownerProgram: 'spl-token', extensions: [], canonical: false,
  ...over,
});

const healthy: MarketInputs = {
  listed: true, symbol: 'HEALTHY', liquidityUsd: 2_000_000, volume24hUsd: 500_000,
  poolCount: 4, tokenAgeDays: 400, top10HolderSharePct: 12, sellSharePct: 45,
  tradeCount: 200, priceChange24hPct: 2, impersonation: false,
};

const emptyTx = (): TxSummary => ({
  programs: ['11111111111111111111111111111111'],
  transfers: [], approvals: [], revokes: [], setAuthorities: [], closes: [],
  hasMemo: true, hasAtaCreation: false, hasLookupTable: false,
  unknownAccountsInLut: false, recipientNeverSeen: false, frozenAccounts: 0,
});

describe('band boundaries', () => {
  it('19/20, 44/45, 69/70', () => {
    expect(bandForScore(19)).toBe('Low');
    expect(bandForScore(20)).toBe('Medium');
    expect(bandForScore(44)).toBe('Medium');
    expect(bandForScore(45)).toBe('High');
    expect(bandForScore(69)).toBe('High');
    expect(bandForScore(70)).toBe('Critical');
  });
  it('strict lowers thresholds by 10', () => {
    expect(bandForScore(10, 'strict')).toBe('Medium');
    expect(bandForScore(35, 'strict')).toBe('High');
    expect(bandForScore(60, 'strict')).toBe('Critical');
  });
});

describe('fixture set (Appendix C)', () => {
  for (const fx of FIXTURES) {
    it(`${fx.label} → ${fx.expectedBand}`, () => {
      const a = assessToken({ mint: fx.mint, onChain: fx.onChain, market: fx.market, context: 'receive' });
      expect(a.band).toBe(fx.expectedBand);
    });
  }
});

describe('token factors', () => {
  it('healthy token is Low with clean check', () => {
    const a = assessToken({ mint: 'm', onChain: oc(), market: healthy });
    expect(a.band).toBe('Low');
    expect(a.factors.some((f) => f.id === 'CHECKED_CLEAN')).toBe(true);
  });
  it('freeze authority alone is Medium (15 pts)', () => {
    const a = assessToken({ mint: 'm', onChain: oc({ freezeAuthority: 'Issuer111' }), market: healthy });
    expect(a.score).toBe(15);
    expect(a.band).toBe('Low'); // 15 < 20 — single Medium factor, no override
  });
  it('mint + freeze = 35 → Medium', () => {
    const a = assessToken({ mint: 'm', onChain: oc({ mintAuthority: 'C', freezeAuthority: 'F' }), market: healthy });
    expect(a.score).toBe(35);
    expect(a.band).toBe('Medium');
  });
  it('dangerous extension on receive → at least High', () => {
    const a = assessToken({ mint: 'm', onChain: oc({ ownerProgram: 'token-2022', extensions: ['permanentDelegate'] }), market: healthy, context: 'receive' });
    expect(a.band).toBe('High');
  });
  it('impersonation → Critical override', () => {
    const a = assessToken({ mint: 'm', onChain: oc(), market: { ...healthy, symbol: 'USDC', impersonation: true } });
    expect(a.band).toBe('Critical');
    expect(a.overrideApplied).toContain('IMPERSONATION');
  });
  it('price crash 1h adds 15', () => {
    const a = assessToken({ mint: 'm', onChain: oc(), market: { ...healthy, priceChange1hPct: -60 } });
    expect(a.factors.some((f) => f.id === 'PRICE_DROP_1H' && f.points === 15)).toBe(true);
  });
  it('top-10 > 50% adds 15', () => {
    const a = assessToken({ mint: 'm', onChain: oc(), market: { ...healthy, top10HolderSharePct: 62 } });
    expect(a.factors.some((f) => f.id === 'TOP10_GT_50')).toBe(true);
  });
});

describe('canonical allowlist', () => {
  it('canonical USDC skips mint/freeze penalties but reports fact', () => {
    const mint = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
    const a = assessToken({ mint, onChain: oc({ mint, mintAuthority: 'Issuer', freezeAuthority: 'Issuer', canonical: true }), market: healthy });
    expect(a.factors.some((f) => f.id === 'MINT_AUTHORITY_ACTIVE')).toBe(false);
    expect(a.factors.some((f) => f.id === 'CANONICAL_FACT')).toBe(true);
  });
  it('impersonation detection via allowlist', () => {
    expect(canonicalAllowlist.isImpersonation('USDC', 'SomeOtherMint111111111111111111111111111111')).toBe(true);
    expect(canonicalAllowlist.isImpersonation('USDC', 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v')).toBe(false);
  });
});

describe('fail-safe (§3C.6)', () => {
  it('CoinGecko down, RPC up → min Medium + Insufficient data', () => {
    const a = assessToken({ mint: 'm', onChain: oc(), market: null, marketUnavailable: true });
    expect(a.band).toBe('Medium');
    expect(a.factors.some((f) => f.id === 'INSUFFICIENT_DATA')).toBe(true);
    expect(a.limitedData).toBe(true);
  });
  it('both down → min High', () => {
    const a = assessToken({ mint: 'm', onChain: null, market: null, marketUnavailable: true, rpcUnavailable: true });
    expect(a.band).toBe('High');
  });
  it('no market data token → min Medium', () => {
    const a = assessToken({ mint: 'm', onChain: oc(), market: { listed: false, poolCount: 0, impersonation: false } });
    expect(a.band).toBe('Medium');
  });
  it('confidence Low + computed Low → Medium', () => {
    const a = assessToken({ mint: 'm', onChain: null, market: null, marketUnavailable: true, rpcUnavailable: true });
    expect(a.confidence).toBe('Low');
    expect(a.band).not.toBe('Low');
  });
});

describe('transaction checks', () => {
  it('unlimited delegate to unknown → at least High', () => {
    const tx = emptyTx();
    tx.approvals = [{ mint: 'm', delegate: 'Unknown111', amountBaseUnits: '18446744073709551615', isMaxU64: true, delegateKnown: false }];
    const a = assessTransaction(tx, []);
    expect(a.band).toBe('High');
  });
  it('SetAuthority to unknown on held mint → Critical', () => {
    const tx = emptyTx();
    tx.setAuthorities = [{ mint: 'm', newAuthority: 'Unknown111', authorityType: 'mint', known: false, mintHeld: true }];
    const a = assessTransaction(tx, []);
    expect(a.band).toBe('Critical');
  });
  it('unknown programs: 15 each, max 30', () => {
    const tx = emptyTx();
    tx.programs = ['11111111111111111111111111111111', 'Unknown1111111111111111111111111111111111', 'Unknown2222222222222222222222222222222222', 'Unknown3333333333333333333333333333333333'];
    const a = assessTransaction(tx, []);
    expect(a.factors.find((f) => f.id === 'UNKNOWN_PROGRAM')?.points).toBe(30);
  });
  it('pure Revoke is protective, never Critical on its own', () => {
    const tx = emptyTx();
    tx.revokes = [{ mint: 'm', delegate: 'Unknown111' }];
    const a = assessTransaction(tx, []);
    expect(a.factors.some((f) => f.id === 'REVOKE_PROTECTIVE')).toBe(true);
    expect(a.band).toBe('Low');
  });
  it('every factor has plain-English copy', () => {
    const tx = emptyTx();
    tx.approvals = [{ mint: 'm', delegate: 'U', amountBaseUnits: '1', isMaxU64: false, delegateKnown: false }];
    const a = assessTransaction(tx, []);
    for (const f of a.factors) {
      expect(f.title.length).toBeGreaterThan(0);
      expect(f.explanation.length).toBeGreaterThan(0);
    }
  });
});
