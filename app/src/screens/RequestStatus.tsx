/**
 * Request status (requester side). Polls every 5s until PAID/EXPIRED (§3B.1).
 */

import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { requestsClient } from '../lib/api';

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

  return (
    <View style={styles.root}>
      <Text style={styles.title}>Request status</Text>
      {error && <Text style={styles.error}>{error}</Text>}
      {!rec && !error && <Text style={styles.meta}>Loading…</Text>}
      {rec && (
        <>
          <Text style={styles.amount}>{rec.fiat} {Number(rec.amount).toFixed(2)}</Text>
          <Text style={[styles.status, rec.status === 'PAID' && styles.paid]}>{rec.status === 'PAID' ? '✓ Paid' : rec.status === 'EXPIRED' ? 'Expired' : rec.status === 'CANCELLED' ? 'Cancelled' : 'Waiting for payment…'}</Text>
          {rec.status === 'CREATED' && rec.qrPayload && (
            <View style={styles.qrWrap}><QRCode value={rec.qrPayload} size={180} backgroundColor="#f9fafb" color="#0b1220" /></View>
          )}
          <Text style={styles.meta}>Expires {new Date(rec.expiresAt).toLocaleTimeString()}</Text>
        </>
      )}
      <TouchableOpacity onPress={onBack} accessibilityRole="button"><Text style={styles.link}>Back to dashboard</Text></TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0b1220', padding: 20, justifyContent: 'center', alignItems: 'center' },
  title: { color: '#f9fafb', fontSize: 22, fontWeight: '800', marginBottom: 10 },
  amount: { color: '#f9fafb', fontSize: 40, fontWeight: '800', fontVariant: ['tabular-nums'] },
  status: { color: '#fdba74', fontSize: 18, marginTop: 8 },
  paid: { color: '#22c55e' },
  qrWrap: { backgroundColor: '#f9fafb', padding: 12, borderRadius: 14, marginTop: 14 },
  meta: { color: '#9ca3af', marginTop: 10 },
  error: { color: '#fca5a5' },
  link: { color: '#60a5fa', marginTop: 16 },
});
