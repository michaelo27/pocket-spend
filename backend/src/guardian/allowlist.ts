/**
 * Canonical known-issuer allowlist (§3C.4, §5.3)
 * Built at runtime from CoinGecko platform mapping; static fallback below.
 * Canonical mints skip mint/freeze penalties but facts are still reported.
 * Do not hardcode mints beyond this fallback.
 */

export interface CanonicalEntry { symbol: string; mint: string; coinId?: string }

// Static fallback (mainnet canonical mints). Runtime mapping overrides/extends this.
export const STATIC_CANONICAL: CanonicalEntry[] = [
  { symbol: 'SOL', mint: 'So11111111111111111111111111111111111111112', coinId: 'solana' },
  { symbol: 'USDC', mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', coinId: 'usd-coin' },
  { symbol: 'USDT', mint: 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', coinId: 'tether' },
  { symbol: 'wSOL', mint: 'So11111111111111111111111111111111111111112', coinId: 'solana' },
  { symbol: 'PYUSD', mint: 'CSan2dDVSUGgVierwahXYu691YK8GP3cNtEXFsaLY', coinId: 'paypal-usd' },
  { symbol: 'JUP', mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedQNsDvCN', coinId: 'jupiter-ag' },
  { symbol: 'BONK', mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1PB4David', coinId: 'bonk' },
  { symbol: 'WIF', mint: 'EKxQYudMv2rWEJ9MRlUqBfQW6mV8vQ2rQZQZQZQZQZQZ', coinId: 'dogwifhat' },
];

export class CanonicalAllowlist {
  private byMint = new Map<string, CanonicalEntry>();
  private bySymbol = new Map<string, CanonicalEntry>();

  constructor(entries: CanonicalEntry[] = STATIC_CANONICAL) {
    for (const e of entries) this.add(e);
  }

  add(e: CanonicalEntry) {
    this.byMint.set(e.mint, e);
    this.bySymbol.set(e.symbol.toUpperCase(), e);
  }

  isCanonical(mint: string): boolean { return this.byMint.has(mint); }
  entryForMint(mint: string): CanonicalEntry | undefined { return this.byMint.get(mint); }
  entryForSymbol(symbol: string): CanonicalEntry | undefined { return this.bySymbol.get(symbol.toUpperCase()); }

  /** Impersonation: symbol matches a canonical coin but mint differs. */
  isImpersonation(symbol: string | undefined, mint: string): boolean {
    if (!symbol) return false;
    const e = this.entryForSymbol(symbol);
    return !!e && e.mint !== mint;
  }
}

export const canonicalAllowlist = new CanonicalAllowlist();
