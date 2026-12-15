/**
 * Markets — your own CoinGecko watchlist + trending Solana pools.
 * Fiat-first, icon+text risk color, and an honest "stale data" banner.
 * All data flows through the backend proxy (/v1/markets*); the device never
 * calls CoinGecko directly. Watchlist ids persist on-device (SecureStore).
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, TouchableOpacity, TextInput, ActivityIndicator } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { marketsClient, type MarketCoin, type TrendingPool, type SearchCoin } from '../lib/api';

const C = {
  bg: '#F5F6FC',
  card: '#FFFFFF',
  border: '#E7E8F3',
  ink: '#111827',
  sub: '#6B7280',
  faint: '#9CA3AF',
  indigo: '#4F46E5',
  indigoSoft: '#EEF0FF',
  upBg: '#ECFDF5',
  upText: '#047857',
  downBg: '#FEF2F2',
  downText: '#B91C1C',
  warnBg: '#FFFBEB',
  warnBorder: '#FDE68A',
  warnText: '#92400E',
  dangerBg: '#FEF2F2',
};

const REFRESH_MS = 30_000;
const STORE_KEY = 'pocketspend.watchlist.v1';
const DEFAULT_IDS = ['solana', 'usd-coin', 'bonk', 'jupiter-exchange-solana', 'dogwifcoin'];
const MAX_WATCHLIST = 25;

async function readStoredIds(): Promise<string[]> {
  try {
    const raw = await SecureStore.getItemAsync(STORE_KEY);
    if (raw == null) return DEFAULT_IDS; // first launch: sensible Solana defaults
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : DEFAULT_IDS;
  } catch {
    return DEFAULT_IDS;
  }
}

function persistIds(ids: string[]): void {
  SecureStore.setItemAsync(STORE_KEY, JSON.stringify(ids)).catch(() => undefined);
}

function fmtPrice(v: number | null): string {
  if (v == null) return '—';
  if (v >= 1000) return `$${v.toLocaleString(undefined, { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`;
  if (v >= 1) return `$${v.toFixed(2)}`;
  if (v >= 0.01) return `$${v.toFixed(4)}`;
  return `$${v.toPrecision(3)}`;
}

function fmtCompact(v: number | null): string {
  if (v == null) return '—';
  const abs = Math.abs(v);
  if (abs >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `$${(v / 1e3).toFixed(1)}K`;
  return `$${v.toFixed(2)}`;
}

function fmtChange(v: number | null): { text: string; up: boolean } {
  if (v == null) return { text: '—', up: true };
  const up = v >= 0;
  return { text: `${up ? '↑' : '↓'} ${Math.abs(v).toFixed(2)}%`, up };
}

export function Markets({ onBack }: { onBack: () => void }) {
  const [ids, setIds] = useState<string[]>(DEFAULT_IDS);
  const [idsLoaded, setIdsLoaded] = useState(false);
  const [coins, setCoins] = useState<MarketCoin[]>([]);
  const [trending, setTrending] = useState<TrendingPool[] | null>(null);
  const [stale, setStale] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [editing, setEditing] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchCoin[]>([]);
  const [searching, setSearching] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const seq = useRef(0);

  // Load persisted watchlist once
  useEffect(() => {
    readStoredIds().then((stored) => {
      setIds(stored);
      setIdsLoaded(true);
    });
  }, []);

  const load = useCallback(async (currentIds: string[]) => {
    if (currentIds.length === 0) {
      setCoins([]);
      setTrending(null);
      setLoading(false);
      setRefreshing(false);
      return;
    }
    try {
      setError(null);
      const res = await marketsClient.list('usd', currentIds.join(','));
      setCoins(Array.isArray(res?.coins) ? res.coins : []);
      setTrending(Array.isArray(res?.trending) ? res.trending : null);
      setStale(Boolean(res?.stale));
      setUpdatedAt(new Date());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load market data');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!idsLoaded) return;
    void load(ids);
    if (timer.current) clearInterval(timer.current);
    timer.current = setInterval(() => { void load(ids); }, REFRESH_MS);
    return () => { if (timer.current) clearInterval(timer.current); };
  }, [idsLoaded, ids, load]);

  // Debounced CoinGecko search (edit mode only)
  useEffect(() => {
    if (!editing) return;
    const q = query.trim();
    if (q.length < 2) { setResults([]); setSearching(false); return; }
    setSearching(true);
    const mySeq = ++seq.current;
    const t = setTimeout(async () => {
      try {
        const res = await marketsClient.search(q);
        if (seq.current === mySeq) setResults(Array.isArray(res?.coins) ? res.coins : []);
      } catch {
        if (seq.current === mySeq) setResults([]);
      } finally {
        if (seq.current === mySeq) setSearching(false);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [query, editing]);

  const addCoin = (id: string) => {
    setIds((prev) => {
      if (prev.includes(id) || prev.length >= MAX_WATCHLIST) return prev;
      const next = [...prev, id];
      persistIds(next);
      return next;
    });
  };

  const removeCoin = (id: string) => {
    setIds((prev) => {
      const next = prev.filter((x) => x !== id);
      persistIds(next);
      return next;
    });
  };

  const watchlisted = new Set(ids);

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(ids); }} tintColor={C.indigo} />}
      keyboardShouldPersistTaps="handled"
    >
      {/* Header */}
      <View style={styles.headerRow}>
        <TouchableOpacity onPress={onBack} accessibilityRole="button" accessibilityLabel="Back to dashboard" style={styles.backBtn}>
          <Text style={styles.backGlyph}>←</Text>
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Markets</Text>
          <Text style={styles.sub}>Your watchlist · CoinGecko · 30s refresh</Text>
        </View>
        {updatedAt && !editing && <Text style={styles.updated}>Updated {updatedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>}
        <TouchableOpacity
          onPress={() => { setEditing((v) => !v); setQuery(''); setResults([]); }}
          accessibilityRole="button"
          accessibilityLabel={editing ? 'Done editing watchlist' : 'Edit watchlist'}
          style={[styles.editBtn, editing && styles.editBtnActive]}
        >
          <Text style={[styles.editText, editing && styles.editTextActive]}>{editing ? 'Done' : 'Edit'}</Text>
        </TouchableOpacity>
      </View>

      {/* Edit mode: search + add */}
      {editing && (
        <View style={styles.editPanel}>
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder="Search CoinGecko coins… e.g. Jito, Pyth, Render"
            placeholderTextColor={C.faint}
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel="Search coins to add"
          />
          {searching && <ActivityIndicator style={{ marginTop: 8 }} color={C.indigo} />}
          {results.length > 0 && (
            <View style={styles.resultsCard}>
              {results.map((r, i) => {
                const added = watchlisted.has(r.id);
                return (
                  <View key={r.id} style={[styles.resultRow, i > 0 && styles.rowBorder]}>
                    <View style={styles.tile}><Text style={styles.tileText}>{r.symbol.slice(0, 3)}</Text></View>
                    <View style={styles.rowMid}>
                      <Text style={styles.sym} numberOfLines={1}>{r.name}</Text>
                      <Text style={styles.meta} numberOfLines={1}>{r.symbol}{r.rank ? ` · Rank #${r.rank}` : ''} · {r.id}</Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => (added ? removeCoin(r.id) : addCoin(r.id))}
                      style={[styles.addBtn, added && styles.addBtnAdded]}
                      accessibilityRole="button"
                      accessibilityLabel={added ? `Remove ${r.name}` : `Add ${r.name}`}
                    >
                      <Text style={[styles.addBtnText, added && styles.addBtnTextAdded]}>{added ? '✓ Added' : '+ Add'}</Text>
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          )}
          <Text style={styles.editHint}>{ids.length}/{MAX_WATCHLIST} coins · saved on this device · tap ✕ on a row to remove it</Text>
        </View>
      )}

      {stale && !editing && (
        <View style={styles.staleBanner}>
          <Text style={styles.staleText}>CoinGecko is delayed — showing cached prices. Do not rely on these for execution.</Text>
        </View>
      )}

      {error && (
        <View style={styles.errorCard}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity onPress={() => { setLoading(true); void load(ids); }} accessibilityRole="button">
            <Text style={styles.retry}>Tap to retry</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Watchlist */}
      <Text style={styles.section}>Your watchlist</Text>
      <View style={styles.card}>
        {loading && coins.length === 0 && !error && <Text style={styles.empty}>Loading live prices…</Text>}
        {!loading && coins.length === 0 && !error && (
          <TouchableOpacity onPress={() => setEditing(true)} accessibilityRole="button">
            <Text style={styles.empty}>{ids.length === 0 ? 'Watchlist is empty — tap to add your first coin' : 'No market data for the selected coins'}</Text>
          </TouchableOpacity>
        )}
        {coins.map((coin, i) => {
          const chg = fmtChange(coin.change24h);
          return (
            <View key={coin.id} style={[styles.row, i > 0 && styles.rowBorder]}>
              {editing && (
                <TouchableOpacity onPress={() => removeCoin(coin.id)} accessibilityRole="button" accessibilityLabel={`Remove ${coin.name} from watchlist`} style={styles.removeBtn}>
                  <Text style={styles.removeGlyph}>✕</Text>
                </TouchableOpacity>
              )}
              <View style={styles.tile}>
                <Text style={styles.tileText}>{coin.symbol.slice(0, 3)}</Text>
              </View>
              <View style={styles.rowMid}>
                <Text style={styles.sym} numberOfLines={1}>{coin.name}</Text>
                <Text style={styles.meta} numberOfLines={1}>MCap {fmtCompact(coin.marketCap)} · Vol 24h {fmtCompact(coin.totalVolume)}</Text>
              </View>
              <View style={styles.rowRight}>
                <Text style={styles.price}>{fmtPrice(coin.currentPrice)}</Text>
                <View style={[styles.changePill, chg.up ? styles.changeUp : styles.changeDown]}>
                  <Text style={[styles.changeText, chg.up ? styles.changeUpText : styles.changeDownText]}>{chg.text}</Text>
                </View>
              </View>
            </View>
          );
        })}
      </View>

      {/* Trending pools */}
      {trending && trending.length > 0 && (
        <>
          <Text style={styles.section}>Trending Solana pools · 24h</Text>
          <View style={styles.card}>
            {trending.map((p, i) => {
              const chg = fmtChange(p.change24hPct);
              return (
                <View key={`${p.name}-${i}`} style={[styles.row, i > 0 && styles.rowBorder]}>
                  <View style={[styles.tile, styles.tilePool]}>
                    <Text style={[styles.tileText, styles.tilePoolText]}>LP</Text>
                  </View>
                  <View style={styles.rowMid}>
                    <Text style={styles.sym} numberOfLines={1}>{p.name}</Text>
                    <Text style={styles.meta} numberOfLines={1}>Reserve {fmtCompact(p.reserveUsd)} · Vol 24h {fmtCompact(p.volume24hUsd)}</Text>
                  </View>
                  <View style={styles.rowRight}>
                    <Text style={styles.price}>{fmtPrice(p.priceUsd)}</Text>
                    <View style={[styles.changePill, chg.up ? styles.changeUp : styles.changeDown]}>
                      <Text style={[styles.changeText, chg.up ? styles.changeUpText : styles.changeDownText]}>{chg.text}</Text>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        </>
      )}

      <Text style={styles.footer}>Data by CoinGecko (incl. onchain data via GeckoTerminal) · Watchlist saved on this device · Not financial advice.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  content: { padding: 18, paddingBottom: 32 },

  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14, marginTop: 4 },
  backBtn: { width: 38, height: 38, borderRadius: 12, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, alignItems: 'center', justifyContent: 'center' },
  backGlyph: { fontSize: 18, color: C.ink, fontWeight: '700' },
  title: { color: C.ink, fontSize: 22, fontWeight: '900', letterSpacing: -0.3 },
  sub: { color: C.sub, fontSize: 11, marginTop: 1 },
  updated: { color: C.faint, fontSize: 10 },
  editBtn: { borderRadius: 12, borderWidth: 1, borderColor: C.indigo, paddingHorizontal: 14, paddingVertical: 8, minHeight: 36, justifyContent: 'center' },
  editBtnActive: { backgroundColor: C.indigo },
  editText: { color: C.indigo, fontWeight: '800', fontSize: 13 },
  editTextActive: { color: '#FFFFFF' },

  editPanel: { marginBottom: 12 },
  searchInput: { backgroundColor: C.card, borderWidth: 1, borderColor: C.indigo, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 14, color: C.ink },
  resultsCard: { backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.border, paddingHorizontal: 12, paddingVertical: 4, marginTop: 8 },
  resultRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  addBtn: { borderRadius: 999, borderWidth: 1, borderColor: C.indigo, paddingHorizontal: 12, paddingVertical: 6 },
  addBtnAdded: { backgroundColor: C.indigoSoft, borderColor: C.indigoSoft },
  addBtnText: { color: C.indigo, fontWeight: '800', fontSize: 12 },
  addBtnTextAdded: { color: C.indigo },
  editHint: { color: C.faint, fontSize: 11, marginTop: 8 },

  staleBanner: { backgroundColor: C.warnBg, borderWidth: 1, borderColor: C.warnBorder, borderRadius: 14, padding: 12, marginBottom: 12 },
  staleText: { color: C.warnText, fontSize: 12, fontWeight: '600' },

  errorCard: { backgroundColor: C.dangerBg, borderRadius: 14, padding: 14, marginBottom: 12 },
  errorText: { color: '#B91C1C', fontSize: 13, fontWeight: '600' },
  retry: { color: C.indigo, fontWeight: '800', marginTop: 8 },

  section: { color: C.sub, fontSize: 12, fontWeight: '800', letterSpacing: 1.1, textTransform: 'uppercase', marginBottom: 8, marginTop: 4 },
  card: { backgroundColor: C.card, borderRadius: 18, borderWidth: 1, borderColor: C.border, paddingHorizontal: 14, marginBottom: 14 },
  empty: { color: C.sub, textAlign: 'center', paddingVertical: 22 },

  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  rowBorder: { borderTopWidth: 1, borderTopColor: C.border },
  removeBtn: { width: 26, height: 26, borderRadius: 13, backgroundColor: C.downBg, alignItems: 'center', justifyContent: 'center' },
  removeGlyph: { color: C.downText, fontWeight: '900', fontSize: 12 },
  tile: { width: 42, height: 42, borderRadius: 12, backgroundColor: C.indigoSoft, alignItems: 'center', justifyContent: 'center' },
  tilePool: { backgroundColor: '#F0FDF4' },
  tileText: { color: C.indigo, fontWeight: '900', fontSize: 12, letterSpacing: 0.5 },
  tilePoolText: { color: '#047857' },
  rowMid: { flex: 1 },
  sym: { color: C.ink, fontWeight: '800', fontSize: 14 },
  meta: { color: C.faint, fontSize: 10, marginTop: 2 },
  rowRight: { alignItems: 'flex-end', gap: 4 },
  price: { color: C.ink, fontWeight: '800', fontSize: 14, fontVariant: ['tabular-nums'] },
  changePill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  changeUp: { backgroundColor: C.upBg },
  changeDown: { backgroundColor: C.downBg },
  changeText: { fontSize: 11, fontWeight: '800', fontVariant: ['tabular-nums'] },
  changeUpText: { color: C.upText },
  changeDownText: { color: C.downText },

  footer: { color: C.faint, fontSize: 10, textAlign: 'center', marginTop: 4, lineHeight: 15 },
});
