/**
 * Dashboard (§3F). Top→bottom: header, hero card, action row,
 * alerts strip, holdings, recent activity, footer attribution.
 * Fiat-first, hide-chain, privacy by default.
 */

import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, TouchableOpacity } from 'react-native';
import { valuationClient, monitorClient, activityClient } from '../lib/api';
import type { ActivityEntry } from '../lib/api';
import type { Route } from '../lib/deeplinks';
import type { WidgetSnapshot } from '../lib/types';

interface Holding { mint: string; symbol?: string; units: number; valueFiat: string | null; priced: boolean; quarantined: boolean; frozen: boolean }
interface OnchainHolding { mint: string; symbol?: string; amountBaseUnits: string; decimals: number; quarantined: boolean; frozen: boolean }

const DEVNET_RPC = 'https://api.devnet.solana.com';
const TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';

async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  const res = await fetch(DEVNET_RPC, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  const body = (await res.json()) as { result?: T; error?: { message?: string } };
  if (body.error) throw new Error(body.error.message ?? `RPC ${method} failed`);
  return body.result as T;
}

async function fetchHoldings(owner: string): Promise<OnchainHolding[]> {
  const out: OnchainHolding[] = [];
  const bal = await rpc<{ value?: number }>('getBalance', [owner]);
  const lamports = Math.trunc(Number(bal?.value ?? 0));
  if (lamports > 0) {
    out.push({ mint: 'SOL', symbol: 'SOL', amountBaseUnits: String(lamports), decimals: 9, quarantined: false, frozen: false });
  }
  const tas = await rpc<{ value?: { account?: { data?: { parsed?: { info?: { mint?: string; tokenAmount?: { amount?: string; decimals?: number } } } } } }[] }>(
    'getTokenAccountsByOwner',
    [owner, { programId: TOKEN_PROGRAM }, { encoding: 'jsonParsed' }],
  );
  for (const acc of tas?.value ?? []) {
    const info = acc?.account?.data?.parsed?.info;
    const mint = info?.mint;
    const amt = info?.tokenAmount;
    const base = amt?.amount ?? '0';
    if (!mint || base === '0') continue;
    out.push({ mint, amountBaseUnits: base, decimals: amt?.decimals ?? 0, quarantined: false, frozen: false });
  }
  return out;
}

export function Dashboard({ walletAddress, fiat = 'USD', onNavigate }: { walletAddress: string | null; fiat?: string; onNavigate?: (r: Route) => void }) {
  const [total, setTotal] = useState<string | null>(null);
  const [available, setAvailable] = useState<string | null>(null);
  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [alerts, setAlerts] = useState<{ id: string; title: string }[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    if (!walletAddress) return;
    try {
      setError(null);
      // Holdings are read on-chain (SOL + SPL token accounts) via devnet RPC; valuation via backend proxy.
      const onchain = await fetchHoldings(walletAddress);
      const v = (await valuationClient.value(fiat, onchain)) as { totalFiat: string; availableFiat: string; holdings: Holding[] };
      setTotal(v.totalFiat);
      setAvailable(v.availableFiat);
      setHoldings(v.holdings ?? []);
      const a = (await monitorClient.alerts(walletAddress)) as { id: string; title: string }[];
      setAlerts(Array.isArray(a) ? a : []);
      try {
        const act = await activityClient.list(walletAddress);
        setActivity((act?.activity ?? []).slice(0, 5));
      } catch {
        setActivity([]); // activity is best-effort; never block the dashboard
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load. Check connection and retry.');
    }
  };

  useEffect(() => { void load(); }, [walletAddress, fiat]);

  const money = (v: string | null) => (hidden || v == null ? '••••' : `${fiat === 'NGN' ? '₦' : fiat === 'EUR' ? '€' : '$'}${Number(v).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);

  return (
    <ScrollView
      style={styles.root}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
    >
      <View style={styles.header}>
        <Text style={styles.addr}>{walletAddress ? `${walletAddress.slice(0, 4)}…${walletAddress.slice(-4)}` : 'Not connected'}</Text>
        <Text style={styles.devnet}>DEVNET</Text>
        <TouchableOpacity onPress={() => setHidden(!hidden)} accessibilityLabel="Toggle hide balance">
          <Text style={styles.eye}>{hidden ? '👁‍🗨' : '👁'}</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.hero}>
        <Text style={styles.heroTotal}>{money(total)}</Text>
        <Text style={styles.heroAvail}>Available to spend: {money(available)}</Text>
        <Text style={styles.updated}>Updated just now · Data by CoinGecko</Text>
      </View>

      <View style={styles.actions}>
        <TouchableOpacity onPress={() => onNavigate?.({ name: 'pay' })} accessibilityRole="button" accessibilityLabel="Pay">
          <Text style={styles.action}>Pay</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => onNavigate?.({ name: 'requestNew' })} accessibilityRole="button" accessibilityLabel="Request payment">
          <Text style={styles.action}>Request</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => { void load(); }} accessibilityRole="button" accessibilityLabel="Refresh">
          <Text style={styles.action}>Refresh</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => onNavigate?.({ name: 'history' })} accessibilityRole="button" accessibilityLabel="History">
          <Text style={styles.action}>History</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => onNavigate?.({ name: 'settings' })} accessibilityRole="button" accessibilityLabel="Settings">
          <Text style={styles.action}>Settings</Text>
        </TouchableOpacity>
      </View>

      {alerts.length > 0 && (
        <TouchableOpacity style={styles.alertStrip} onPress={() => onNavigate?.({ name: 'alerts' })} accessibilityRole="button" accessibilityLabel="View security alerts">
          <Text style={styles.alertText}>⚠ {alerts.length} alert{alerts.length > 1 ? 's' : ''} — {alerts[0].title}</Text>
        </TouchableOpacity>
      )}

      {error && <Text style={styles.error}>{error}</Text>}

      <Text style={styles.section}>Holdings</Text>
      {holdings.length === 0 && <Text style={styles.empty}>Receive tokens to get started</Text>}
      {holdings.map((h) => (
        <View key={h.mint} style={styles.row}>
          <Text style={styles.sym}>{h.symbol ?? h.mint.slice(0, 4)}</Text>
          <Text style={styles.bal}>{h.units.toFixed(4)}</Text>
          <Text style={styles.val}>{money(h.valueFiat)}</Text>
          {h.quarantined && <Text style={styles.badge}>Quarantined</Text>}
          {!h.priced && <Text style={styles.badge}>No price</Text>}
        </View>
      ))}

      <Text style={styles.section}>Recent activity</Text>
      {activity.length === 0 && <Text style={styles.empty}>No activity yet</Text>}
      {activity.map((t) => (
        <View key={t.id} style={styles.actRow}>
          <Text style={styles.actDir}>{t.direction === 'received' ? '↓ Received' : '↑ Sent'}{t.fiatAmount ? ` · ${money(t.fiatAmount)}` : ''}</Text>
          <Text style={styles.actMeta}>{[t.tokenAmount && t.tokenSymbol ? `${t.tokenAmount} ${t.tokenSymbol}` : null, new Date(t.createdAt).toLocaleString()].filter(Boolean).join(' · ')}</Text>
        </View>
      ))}
      {activity.length > 0 && (
        <TouchableOpacity onPress={() => onNavigate?.({ name: 'history' })} accessibilityRole="button" accessibilityLabel="View all activity">
          <Text style={styles.seeAll}>See all →</Text>
        </TouchableOpacity>
      )}

      <Text style={styles.footer}>Data by CoinGecko · Pocket Spend security checks are heuristics, not a security audit.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0b1220', padding: 16 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  addr: { color: '#f9fafb', fontWeight: '600' },
  devnet: { color: '#f59e0b', borderWidth: 1, borderColor: '#f59e0b', borderRadius: 6, paddingHorizontal: 6, fontSize: 11, fontWeight: '700' },
  eye: { fontSize: 20, marginLeft: 'auto' },
  hero: { backgroundColor: '#111827', borderRadius: 16, padding: 20, marginBottom: 12 },
  heroTotal: { color: '#f9fafb', fontSize: 44, fontWeight: '800', fontVariant: ['tabular-nums'] },
  heroAvail: { color: '#d1d5db', fontSize: 15, marginTop: 4 },
  updated: { color: '#9ca3af', fontSize: 12, marginTop: 8 },
  actions: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  action: { backgroundColor: '#1f2937', color: '#f9fafb', padding: 14, borderRadius: 12, fontWeight: '700', minWidth: 90, textAlign: 'center' },
  alertStrip: { backgroundColor: '#451a03', borderRadius: 12, padding: 12, marginBottom: 12 },
  alertText: { color: '#fdba74', fontWeight: '600' },
  error: { color: '#fca5a5', marginBottom: 8 },
  section: { color: '#f9fafb', fontWeight: '700', fontSize: 17, marginTop: 12, marginBottom: 6 },
  empty: { color: '#9ca3af', fontSize: 14 },
  actRow: { paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#1f2937' },
  actDir: { color: '#f9fafb', fontWeight: '700' },
  actMeta: { color: '#9ca3af', fontSize: 12, marginTop: 2 },
  seeAll: { color: '#60a5fa', marginTop: 6, textAlign: 'right' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#1f2937' },
  sym: { color: '#f9fafb', fontWeight: '700', width: 70 },
  bal: { color: '#d1d5db', flex: 1, fontVariant: ['tabular-nums'] },
  val: { color: '#f9fafb', fontWeight: '600', fontVariant: ['tabular-nums'] },
  badge: { color: '#fbbf24', fontSize: 11, borderWidth: 1, borderColor: '#fbbf24', borderRadius: 6, paddingHorizontal: 5 },
  footer: { color: '#6b7280', fontSize: 11, marginTop: 20, textAlign: 'center' },
});
