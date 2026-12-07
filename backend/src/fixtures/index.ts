/**
 * Devnet fixture mode (§4.8, Appendix D).
 * Replays CoinGecko-shaped responses for devnet mints. ALWAYS labeled "Demo fixture data".
 * Release builds must fail if DEMO_FIXTURE_MODE=true (Appendix B #32).
 */

import type { MarketInputs, OnChainMintFacts } from '../guardian/types.js';

export interface FixtureToken {
  mint: string;
  label: string;
  onChain: OnChainMintFacts;
  market: MarketInputs;
  expectedBand: string;
}

const base = (mint: string, symbol: string): OnChainMintFacts => ({
  mint, decimals: 6, supply: '1000000000000',
  mintAuthority: null, freezeAuthority: null,
  ownerProgram: 'spl-token', extensions: [], canonical: false, canonicalSymbol: symbol,
});

export const FIXTURES: FixtureToken[] = [
  {
    mint: 'FixtureHealthy1111111111111111111111111111111111',
    label: 'Healthy test token (pool, deep liquidity)',
    expectedBand: 'Low',
    onChain: base('FixtureHealthy1111111111111111111111111111111111', 'HEALTHY'),
    market: { listed: true, symbol: 'HEALTHY', liquidityUsd: 2_000_000, volume24hUsd: 500_000, poolCount: 4, tokenAgeDays: 400, top10HolderSharePct: 12, sellSharePct: 45, tradeCount: 200, priceChange24hPct: 2, impersonation: false },
  },
  {
    mint: 'FixtureFreeze11111111111111111111111111111111111',
    label: 'Token with active freeze authority',
    // Freeze (15) + thin liquidity (5) + young age (3) = 23 → Medium.
    // Note: freeze authority alone scores 15 (Low band); the Appendix C
    // fixture combines it with realistic minor signals to land in Medium.
    expectedBand: 'Medium',
    onChain: { ...base('FixtureFreeze11111111111111111111111111111111111', 'FRZ'), freezeAuthority: 'Issuer1111111111111111111111111111111111111' },
    market: { listed: true, symbol: 'FRZ', liquidityUsd: 200_000, volume24hUsd: 100_000, poolCount: 2, tokenAgeDays: 20, top10HolderSharePct: 18, impersonation: false },
  },
  {
    mint: 'FixtureRisky1111111111111111111111111111111111111',
    label: 'Mint authority + low liquidity',
    expectedBand: 'High',
    onChain: { ...base('FixtureRisky1111111111111111111111111111111111111', 'RISK'), mintAuthority: 'Creator111111111111111111111111111111111111' },
    market: { listed: true, symbol: 'RISK', liquidityUsd: 8_000, volume24hUsd: 20_000, poolCount: 1, tokenAgeDays: 10, top10HolderSharePct: 55, impersonation: false },
  },
  {
    mint: 'FixturePermDel11111111111111111111111111111111111',
    label: 'Token-2022 permanent delegate',
    expectedBand: 'High',
    onChain: { ...base('FixturePermDel11111111111111111111111111111111111', 'PERM'), ownerProgram: 'token-2022', extensions: ['permanentDelegate'] },
    market: { listed: true, symbol: 'PERM', liquidityUsd: 500_000, volume24hUsd: 80_000, poolCount: 2, tokenAgeDays: 90, top10HolderSharePct: 20, impersonation: false },
  },
  {
    mint: 'FixtureFakeUSDC1111111111111111111111111111111111',
    label: 'Impersonation (USDC symbol, wrong mint)',
    expectedBand: 'Critical',
    onChain: base('FixtureFakeUSDC1111111111111111111111111111111111', 'USDC'),
    market: { listed: false, symbol: 'USDC', name: 'USD Coin', liquidityUsd: 50_000, poolCount: 1, tokenAgeDays: 5, impersonation: true },
  },
  {
    mint: 'FixtureNoData111111111111111111111111111111111111',
    label: 'No market data (devnet token)',
    expectedBand: 'Medium',
    onChain: base('FixtureNoData111111111111111111111111111111111111', 'NODATA'),
    market: { listed: false, symbol: 'NODATA', poolCount: 0, impersonation: false },
  },
];

export function fixtureForMint(mint: string): FixtureToken | undefined {
  return FIXTURES.find((f) => f.mint === mint);
}
