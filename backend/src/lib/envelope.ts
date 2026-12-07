/** Response envelope (§6.7): { data, meta } / { error: { code, message, retryAfterSec } } */

export type MetaSource = 'coingecko' | 'cache' | 'rpc' | 'fixture' | 'mixed';

export function ok<T>(data: T, meta: Partial<{ source: MetaSource; stale: boolean }> = {}) {
  return {
    data,
    meta: {
      source: meta.source ?? 'coingecko',
      fetchedAt: new Date().toISOString(),
      stale: meta.stale ?? false,
    },
  };
}

export function err(code: string, message: string, retryAfterSec?: number) {
  return { error: { code, message, ...(retryAfterSec != null ? { retryAfterSec } : {}) } };
}
