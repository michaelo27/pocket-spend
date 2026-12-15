/**
 * Dashboard (§3F). Fiat-first, privacy by default.
 * Indigo-on-white refresh: card layout, hero balance, quick actions, holdings + activity cards.
 */

import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, TouchableOpacity, TextInput, StatusBar } from 'react-native';
import * as Clipboard from 'expo-clipboard';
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

const C = {
  bg: '#F5F6FC',
  card: '#FFFFFF',
  border: '#E7E8F3',
  ink: '#111827',
  sub: '#6B7280',
  faint: '#9CA3AF',
  indigo: '#4F46E5',
  indigoDark: '#4338CA',
  indigoSoft: '#EEF0FF',
  ok: '#10B981',
  warnBg: '#FFFBEB',
  warnBorder: '#FDE68A',
  warnText: '#92400E',
  dangerBg: '#FEF2F2',
  dangerText: '#B91C1C',
};

export function Dashboard({ walletAddress, fiat = 'USD', onNavigate }: { walletAddress: string | null; fiat?: string; onNavigate?: (r: Route) => void }) {
  const [total, setTotal] = useState<string | null>(null);
  const [available, setAvailable] = useState<string | null>(null);
  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [alerts, setAlerts] = useState<{ id: string; title: string }[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    if (!walletAddress) return;
    try {
      setError(null);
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
        setActivity([]);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load. Check connection and retry.');
    }
  };

  useEffect(() => { void load(); }, [walletAddress, fiat]);

  const copyAddr = async () => {
    if (!walletAddress) return;
    await Clipboard.setStringAsync(walletAddress);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const money = (v: string | null) => (hidden || v == null ? '••••' : `${fiat === 'NGN' ? '₦' : fiat === 'EUR' ? '€' : '$'}${Number(v).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={C.indigo} />}
    >
      <StatusBar barStyle="dark-content" />

      {/* Top bar: app mark + network pill + settings */}
      <View style={styles.topBar}>
        <View style={styles.mark}><Text style={styles.markText}>PS</Text></View>
        <View>
          <Text style={styles.appName}>Pocket Spend</Text>
          <View style={styles.pillRow}>
            <View style={styles.devnetPill}><Text style={styles.devnetText}>DEVNET</Text></View>
          </View>
        </View>
        <TouchableOpacity style={styles.settingsBtn} onPress={() => onNavigate?.({ name: 'settings' })} accessibilityRole="button" accessibilityLabel="Settings">
          <Text style={styles.settingsGlyph}>⚙</Text>
        </TouchableOpacity>
      </View>

      {/* Wallet address card with selectable full address (long-press to copy) */}
      <View style={styles.addrCard}>
        <View style={styles.addrRow}>
          <View style={styles.addrBlock}>
            <Text style={styles.addrLabel}>CONNECTED WALLET</Text>
            <TextInput
              style={styles.addrText}
              value={walletAddress ?? 'Not connected'}
              editable={false}
              selectable
              multiline
              numberOfLines={2}
            />
            {copied && <Text style={styles.copiedChip}>Copied ✓</Text>}
          </View>
          <TouchableOpacity style={styles.copyBtn} onPress={copyAddr} accessibilityRole="button" accessibilityLabel="Copy wallet address">
            <Text style={styles.copyGlyph}>{copied ? '✓' : '⧉'}</Text>
            <Text style={styles.copyText}>{copied ? 'Copied' : 'Copy'}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.eyeBtn} onPress={() => setHidden(!hidden)} accessibilityLabel="Toggle hide balance">
            <Text style={styles.eye}>{hidden ? '🙈' : '👁'}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Hero balance card */}
      <View style={styles.hero}>
        <Text style={styles.heroLabel}>TOTAL BALANCE</Text>
        <Text style={styles.heroTotal}>{money(total)}</Text>
        <View style={styles.heroDivider} />
        <View style={styles.heroBottom}>
          <View>
            <Text style={styles.heroAvailLabel}>Available to spend</Text>
            <Text style={styles.heroAvail}>{money(available)}</Text>
          </View>
          <TouchableOpacity style={styles.heroRefresh} onPress={() => { void load(); }} accessibilityLabel="Refresh">
            <Text style={styles.heroRefreshText}>↻ Refresh</Text>
          </TouchableOpacity>
        </View>
      </View>
      <Text style={styles.updated}>Updated just now · Data by CoinGecko</Text>

      {/* Quick actions */}
      <View style={styles.actions}>
        <TouchableOpacity style={[styles.action, styles.actionPrimary]} onPress={() => onNavigate?.({ name: 'pay' })} accessibilityRole="button" accessibilityLabel="Pay">
          <Text style={styles.actionPrimaryText}>Pay</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.action]} onPress={() => onNavigate?.({ name: 'requestNew' })} accessibilityRole="button" accessibilityLabel="Request payment">
          <Text style={styles.actionText}>Request</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.action} onPress={() => onNavigate?.({ name: 'history' })} accessibilityRole="button" accessibilityLabel="History">
          <Text style={styles.actionText}>History</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.action} onPress={() => onNavigate?.({ name: 'markets' })} accessibilityRole="button" accessibilityLabel="Markets">
          <Text style={styles.actionText}>Markets</Text>
        </TouchableOpacity>
      </View>

      {alerts.length > 0 && (
        <TouchableOpacity style={styles.alertStrip} onPress={() => onNavigate?.({ name: 'alerts' })} accessibilityRole="button" accessibilityLabel="View security alerts">
          <Text style={styles.alertText}>⚠ {alerts.length} alert{alerts.length > 1 ? 's' : ''} — {alerts[0].title}</Text>
        </TouchableOpacity>
      )}

      {error && <View style={styles.errorCard}><Text style={styles.error}>{error}</Text></View>}

      {/* Holdings card */}
      <Text style={styles.section}>Holdings</Text>
      <View style={styles.card}>
        {holdings.length === 0 && <Text style={styles.empty}>Receive tokens to get started</Text>}
        {holdings.map((h, i) => (
          <View key={h.mint} style={[styles.row, i > 0 && styles.rowBorder]}>
            <View style={styles.symTile}><Text style={styles.symTileText}>{(h.symbol ?? h.mint.slice(0, 4)).slice(0, 3).toUpperCase()}</Text></View>
            <View style={styles.rowMid}>
              <Text style={styles.sym}>{h.symbol ?? h.mint.slice(0, 4)}</Text>
              {(h.quarantined || !h.priced) && (
                <Text style={styles.badge}>{h.quarantined ? 'Quarantined' : 'No price'}</Text>
              )}
            </View>
            <View style={styles.rowRight}>
              <Text style={styles.val}>{money(h.valueFiat)}</Text>
              <Text style={styles.bal}>{h.units.toFixed(4)}</Text>
            </View>
          </View>
        ))}
      </View>

      {/* Activity card */}
      <Text style={styles.section}>Recent activity</Text>
      <View style={styles.card}>
        {activity.length === 0 && <Text style={styles.empty}>No activity yet</Text>}
        {activity.map((t, i) => (
          <View key={t.id} style={[styles.row, i > 0 && styles.rowBorder]}>
            <View style={[styles.dirTile, t.direction === 'received' ? styles.dirIn : styles.dirOut]}>
              <Text style={styles.dirGlyph}>{t.direction === 'received' ? '↓' : '↑'}</Text>
            </View>
            <View style={styles.rowMid}>
              <Text style={styles.actDir}>{t.direction === 'received' ? 'Received' : 'Sent'}{t.fiatAmount ? ` · ${money(t.fiatAmount)}` : ''}</Text>
              <Text style={styles.actMeta}>{[t.tokenAmount && t.tokenSymbol ? `${t.tokenAmount} ${t.tokenSymbol}` : null, new Date(t.createdAt).toLocaleString()].filter(Boolean).join(' · ')}</Text>
            </View>
          </View>
        ))}
        {activity.length > 0 && (
          <TouchableOpacity onPress={() => onNavigate?.({ name: 'history' })} accessibilityRole="button" accessibilityLabel="View all activity">
            <Text style={styles.seeAll}>See all activity →</Text>
          </TouchableOpacity>
        )}
      </View>

      <Text style={styles.footer}>Data by CoinGecko · Pocket Spend security checks are heuristics, not a security audit.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  content: { padding: 18, paddingBottom: 32 },

  topBar: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14, marginTop: 4 },
  mark: { width: 40, height: 40, borderRadius: 12, backgroundColor: C.indigo, alignItems: 'center', justifyContent: 'center', shadowColor: C.indigo, shadowOpacity: 0.35, shadowRadius: 8, elevation: 3 },
  markText: { color: '#fff', fontWeight: '900', fontSize: 15, letterSpacing: 0.5 },
  appName: { color: C.ink, fontSize: 17, fontWeight: '800' },
  pillRow: { flexDirection: 'row', marginTop: 2 },
  devnetPill: { backgroundColor: '#FEF3C7', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, alignSelf: 'flex-start' },
  devnetText: { color: '#92400E', fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
  settingsBtn: { marginLeft: 'auto', width: 38, height: 38, borderRadius: 12, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, alignItems: 'center', justifyContent: 'center' },
  settingsGlyph: { fontSize: 17, color: C.ink },

  addrCard: { backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.border, padding: 12, marginBottom: 12, shadowColor: '#1e1b4b', shadowOpacity: 0.06, shadowRadius: 6, elevation: 1 },
  addrRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  addrBlock: { flex: 1 },
  addrLabel: { color: C.faint, fontSize: 9, fontWeight: '800', letterSpacing: 0.8, marginBottom: 4 },
  addrText: { color: C.ink, fontSize: 12, fontWeight: '600', padding: 0, fontVariant: ['tabular-nums'], lineHeight: 17 },
  copiedChip: { color: '#047857', backgroundColor: '#ECFDF5', alignSelf: 'flex-start', overflow: 'hidden', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, fontSize: 10, fontWeight: '800', marginTop: 6 },
  copyBtn: { backgroundColor: '#EEF0FF', borderRadius: 12, paddingVertical: 8, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center', minWidth: 52 },
  copyGlyph: { color: '#4F46E5', fontSize: 17, fontWeight: '700', lineHeight: 20 },
  copyText: { color: '#4F46E5', fontSize: 9, fontWeight: '800', letterSpacing: 0.5, marginTop: 1 },
  eyeBtn: { padding: 8 },
  eye: { fontSize: 18 },

  hero: { backgroundColor: C.indigo, borderRadius: 22, padding: 20, shadowColor: C.indigo, shadowOpacity: 0.4, shadowRadius: 16, elevation: 6 },
  heroLabel: { color: 'rgba(255,255,255,0.65)', fontSize: 10, fontWeight: '800', letterSpacing: 1.2 },
  heroTotal: { color: '#fff', fontSize: 40, fontWeight: '900', fontVariant: ['tabular-nums'], marginTop: 6 },
  heroDivider: { height: 1, backgroundColor: 'rgba(255,255,255,0.22)', marginVertical: 14 },
  heroBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroAvailLabel: { color: 'rgba(255,255,255,0.65)', fontSize: 10, fontWeight: '700', letterSpacing: 0.6 },
  heroAvail: { color: '#fff', fontSize: 17, fontWeight: '800', marginTop: 3, fontVariant: ['tabular-nums'] },
  heroRefresh: { backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  heroRefreshText: { color: '#fff', fontWeight: '800', fontSize: 12 },
  updated: { color: C.faint, fontSize: 11, marginTop: 8, marginBottom: 14, textAlign: 'center' },

  actions: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  action: { flex: 1, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, paddingVertical: 15, borderRadius: 16, alignItems: 'center' },
  actionText: { color: C.ink, fontWeight: '800', fontSize: 14 },
  actionPrimary: { backgroundColor: C.indigo, borderColor: C.indigo },
  actionPrimaryText: { color: '#fff', fontWeight: '800', fontSize: 14 },

  alertStrip: { backgroundColor: C.warnBg, borderWidth: 1, borderColor: C.warnBorder, borderRadius: 16, padding: 14, marginBottom: 14 },
  alertText: { color: C.warnText, fontWeight: '700', fontSize: 13 },
  errorCard: { backgroundColor: C.dangerBg, borderRadius: 16, padding: 14, marginBottom: 14 },
  error: { color: C.dangerText, fontWeight: '600', fontSize: 13 },

  section: { color: C.sub, fontWeight: '800', fontSize: 12, letterSpacing: 1.1, textTransform: 'uppercase', marginTop: 6, marginBottom: 8 },
  card: { backgroundColor: C.card, borderRadius: 18, borderWidth: 1, borderColor: C.border, paddingHorizontal: 14, paddingVertical: 6, marginBottom: 16, shadowColor: '#1e1b4b', shadowOpacity: 0.05, shadowRadius: 8, elevation: 1 },
  empty: { color: C.faint, fontSize: 13, textAlign: 'center', paddingVertical: 22 },

  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  rowBorder: { borderTopWidth: 1, borderTopColor: C.border },
  symTile: { width: 40, height: 40, borderRadius: 12, backgroundColor: C.indigoSoft, alignItems: 'center', justifyContent: 'center' },
  symTileText: { color: C.indigoDark, fontWeight: '800', fontSize: 12 },
  rowMid: { flex: 1, gap: 4 },
  sym: { color: C.ink, fontWeight: '800', fontSize: 15 },
  bal: { color: C.sub, fontSize: 11, fontVariant: ['tabular-nums'] },
  rowRight: { alignItems: 'flex-end', gap: 2 },
  val: { color: C.ink, fontWeight: '800', fontVariant: ['tabular-nums'], fontSize: 15 },
  badge: { color: '#B45309', fontSize: 10, fontWeight: '800', backgroundColor: '#FEF3C7', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, alignSelf: 'flex-start' },

  dirTile: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  dirIn: { backgroundColor: '#ECFDF5' },
  dirOut: { backgroundColor: '#FFF7ED' },
  dirGlyph: { fontSize: 17, fontWeight: '900', color: C.ink },
  actDir: { color: C.ink, fontWeight: '800', fontSize: 14 },
  actMeta: { color: C.sub, fontSize: 11, marginTop: 2 },
  seeAll: { color: C.indigo, fontWeight: '800', fontSize: 13, textAlign: 'center', paddingVertical: 12 },
  footer: { color: C.faint, fontSize: 10, marginTop: 4, textAlign: 'center' },
});
