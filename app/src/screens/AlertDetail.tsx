/**
 * Alert detail (§3D.5). Plain-English explanation + evidence + suggested step.
 * Actions: Revoke (opens revoke review) or Back. NEVER signs here.
 */

import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { monitorClient } from '../lib/api';
import type { AlertItem } from './Alerts';

export function AlertDetail({ alertId, onRevoke, onBack }: { alertId: string; onRevoke: (mint: string, delegate: string) => void; onBack?: () => void }) {
  const [a, setA] = useState<AlertItem & { delegate?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    monitorClient.alertsDetail?.(alertId)
      .then((r) => setA(r as never))
      .catch(() => setError('Could not load alert'));
  }, [alertId]);

  if (error) return <View style={styles.root}><Text style={styles.error}>{error}</Text><TouchableOpacity onPress={onBack}><Text style={styles.link}>Back</Text></TouchableOpacity></View>;
  if (!a) return <View style={styles.root}><Text style={styles.meta}>Loading…</Text></View>;

  const canRevoke = a.eventType === 'E4' && a.mint && a.delegate;

  return (
    <View style={styles.root}>
      <Text style={styles.sev}>{a.severity.toUpperCase()} · {a.eventType}</Text>
      <Text style={styles.title}>{a.title}</Text>
      <Text style={styles.body}>{a.summary}</Text>
      <View style={styles.evidence}>
        <Text style={styles.evRow}>Mint: {a.mint ?? '—'}</Text>
        <Text style={styles.evRow}>Delegate: {a.delegate ?? '—'}</Text>
        <Text style={styles.evRow}>Detected: {new Date(a.createdAt).toLocaleString()}</Text>
        <Text style={styles.evRow}>Status: {a.status}</Text>
      </View>
      <Text style={styles.suggest}>Suggested step: review the approval and revoke it if you do not recognise it.</Text>
      {canRevoke && (
        <TouchableOpacity style={styles.revoke} accessibilityRole="button" accessibilityLabel="Revoke this approval" onPress={() => onRevoke(a.mint!, a.delegate!)}>
          <Text style={styles.revokeText}>Revoke</Text>
        </TouchableOpacity>
      )}
      <Text style={styles.foot}>Data by CoinGecko · Heuristic checks — not a security audit</Text>
      <TouchableOpacity onPress={onBack} accessibilityRole="button"><Text style={styles.link}>Back to alerts</Text></TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0b1220', padding: 20 },
  sev: { color: '#fdba74', fontSize: 12, fontWeight: '700' },
  title: { color: '#f9fafb', fontSize: 24, fontWeight: '800', marginTop: 4 },
  body: { color: '#e5e7eb', marginTop: 10, fontSize: 15 },
  evidence: { backgroundColor: '#111827', borderRadius: 12, padding: 12, marginTop: 14 },
  evRow: { color: '#9ca3af', fontSize: 12, marginTop: 2 },
  suggest: { color: '#d1d5db', marginTop: 14 },
  revoke: { backgroundColor: '#f97316', borderRadius: 14, padding: 16, alignItems: 'center', marginTop: 14, minHeight: 48 },
  revokeText: { color: '#221200', fontWeight: '800', fontSize: 17 },
  foot: { color: '#6b7280', fontSize: 11, marginTop: 16 },
  link: { color: '#60a5fa', marginTop: 12 },
  meta: { color: '#9ca3af' },
  error: { color: '#fca5a5' },
});
