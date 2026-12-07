/**
 * TTL cache with request coalescing (§4.6).
 * Concurrent requests for the same key share one upstream call.
 * On upstream failure, stale data is served with meta.stale = true.
 */

interface Entry<T> { value: T; expiresAt: number; staleValue?: T }

export class TtlCache<T = unknown> {
  private store = new Map<string, Entry<T>>();
  private inflight = new Map<string, Promise<T>>();

  constructor(private defaultTtlMs = 30_000) {}

  async getOrFetch(key: string, fetcher: () => Promise<T>, ttlMs = this.defaultTtlMs): Promise<{ value: T; stale: boolean; cached: boolean }> {
    const now = Date.now();
    const hit = this.store.get(key);
    if (hit && hit.expiresAt > now) return { value: hit.value, stale: false, cached: true };

    const pending = this.inflight.get(key);
    if (pending) {
      try {
        const v = await pending;
        return { value: v, stale: false, cached: true };
      } catch {
        if (hit) return { value: hit.value, stale: true, cached: true };
        throw new Error('upstream_failed');
      }
    }

    const p = (async () => {
      const v = await fetcher();
      this.store.set(key, { value: v, expiresAt: Date.now() + ttlMs, staleValue: hit?.value });
      return v;
    })();
    this.inflight.set(key, p);
    try {
      const v = await p;
      return { value: v, stale: false, cached: false };
    } catch (e) {
      if (hit) return { value: hit.value, stale: true, cached: true };
      throw e;
    } finally {
      this.inflight.delete(key);
    }
  }

  set(key: string, value: T, ttlMs = this.defaultTtlMs) {
    this.store.set(key, { value, expiresAt: Date.now() + ttlMs });
  }
  get(key: string): T | undefined {
    const e = this.store.get(key);
    return e && e.expiresAt > Date.now() ? e.value : undefined;
  }
  clear() { this.store.clear(); this.inflight.clear(); }
}

export const priceCache = new TtlCache<unknown>(30_000);
export const marketCache = new TtlCache<unknown>(300_000);
export const riskCache = new TtlCache<unknown>(300_000);
export const metadataCache = new TtlCache<unknown>(3_600_000);
