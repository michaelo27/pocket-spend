/**
 * Request status (requester side). Polls every 5s until PAID/EXPIRED (§3B.1).
 * Indigo-on-white refresh.
 */

import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { requestsClient } from '../lib/api';

const C = {
  bg: '#F5F6FC',
  card: '#FFFFFF',
  border: '#E7E8F3',
  ink: '#111827',
  sub: '#6B7280',
  faint: '#9CA3AF',
  indigo: '#4F46E5',
  ok: '#10B981',
  dangerText: '#B91C1C',
};

export function RequestStatus({ requestId, onBack }: { requestId: string; onBack?: () => void }) {
  const [rec, setRec] = useState<{ status: string; amount: string; fiat: string; qrPayload?: string; expiresAt: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const r = (await requestsClient.get(requestId)) as typeof rec;
        if (alive) setRec(r);
        if (r && (r.status === 'PAID' || r.status === 'EXPIRED' || r.status === 'CANCELLED')) return;
        if (alive) timer = setTimeout(tick, 5000);
      } catch (e) { if (alive) { setError('Could not load request'); timer = setTimeout(tick, 5000); } }
    };
    let timer: ReturnType<typeof setTimeout> = setTimeout(tick, 0);
    return () => { alive = false; clearTimeout(timer); };
  }, [requestId]);

  const paid = rec?.status === 'PAID';

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <Text style={styles.heading}>REQUEST STATUS</Text>
      {error && <View style={styles.errorCard}><Text style={styles.error}>{error}</Text></View>}
      {!rec && !error && <Text style={styles.meta}>Loading…</Text>}
      {rec && (
        <>
          <Text style={styles.amount}>{rec.fiat} {Number(rec.amount).toFixed(2)}</Text>
          <View style={[styles.statusChip, paid ? styles.paidChip : styles.waitingChip]}>
            <Text style={[styles.statusText, paid ? styles.paidText : styles.waitingText]}>
              {rec.status === 'PAID' ? '✓ Paid' : rec.status === 'EXPIRED' ? 'Expired' : rec.status === 'CANCELLED' ? 'Cancelled' : 'Waiting for payment…'}
            </Text>
          </View>
          {rec.status === 'CREATED' && rec.qrPayload && (
            <View style={styles.qrCard}><QRCode value={rec.qrPayload} size={180} backgroundColor="#FFFFFF" color="#111827" /></View>
          )}
          <Text style={styles.meta}>Expires {new Date(rec.expiresAt).toLocaleTimeString()}</Text>
        </>
      )}
      <TouchableOpacity style={styles.secondaryBtn} onPress={onBack} accessibilityRole="button"><Text style={styles.secondaryBtnText}>← Back to dashboard</Text></TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  content: { padding: 20, paddingBottom: 40, alignItems: 'center' },
  heading: { color: C.indigo, fontSize: 10, fontWeight: '900', letterSpacing: 1.4, marginBottom: 6, alignSelf: 'flex-start' },
  amount: { color: C.ink, fontSize: 40, fontWeight: '900', fontVariant: ['tabular-nums'] },
  statusChip: { borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8, marginTop: 12 },
  waitingChip: { backgroundColor: '#FFF7ED' },
  paidChip: { backgroundColor: '#ECFDF5' },
  statusText: { fontSize: 15, fontWeight: '800' },
  waitingText: { color: '#B45309' },
  paidText: { color: '#047857' },
  qrCard: { backgroundColor: '#FFFFFF', padding: 16, borderRadius: 20, marginTop: 18, borderWidth: 1, borderColor: C.border },
  meta: { color: C.sub, marginTop: 12 },
  errorCard: { backgroundColor: '#FEF2F2', borderRadius: 16, padding: 12 },
  error: { color: C.dangerText, fontWeight: '600' },
  secondaryBtn: { borderRadius: 16, paddingVertical: 15, paddingHorizontal: 28, marginTop: 20, borderWidth: 1, borderColor: C.border, backgroundColor: C.card },
  secondaryBtnText: { color: C.ink, fontWeight: '700', fontSize: 15 },
});
