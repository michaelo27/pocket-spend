/**
 * Alert feed (§3D). Unread/count, View, and per-item ignore.
 * NOTES: Ignore calls the backend; View opens detail. No signing here.
 */

import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity } from 'react-native';
import { monitorClient } from '../lib/api';

export interface AlertItem { id: string; eventType: string; severity: string; title: string; summary: string; status: string; createdAt: string; mint?: string }

export function Alerts({ walletAddress, onOpen, onBack }: { walletAddress: string; onOpen: (id: string) => void; onBack?: () => void }) {
  const [items, setItems] = useState<AlertItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      const a = (await monitorClient.alerts(walletAddress)) as AlertItem[] | { alerts?: AlertItem[] };
      setItems(Array.isArray(a) ? a : a.alerts ?? []);
    } catch { setError('Could not load alerts'); }
  };

  useEffect(() => { void load(); }, [walletAddress]);

  const ignore = async (id: string) => { setItems((xs) => xs.map((x) => (x.id === id ? { ...x, status: 'ignored' } : x))); await monitorClient.ignore(id).catch(() => undefined); };

  return (
    <View style={styles.root}>
      <Text style={styles.title}>Security alerts</Text>
      {error && <Text style={styles.error}>{error}</Text>}
      <FlatList
        data={items}
        keyExtractor={(i) => i.id}
        ListEmptyComponent={<Text style={styles.empty}>No alerts. Shield is protecting you.</Text>}
        renderItem={({ item }) => (
          <View style={[styles.card, item.status !== 'new' && styles.cardMuted]}>
            <TouchableOpacity onPress={() => onOpen(item.id)} accessibilityRole="button" accessibilityLabel={`View alert: ${item.title}`}>
              <Text style={styles.sev}>{item.severity.toUpperCase()} · {item.eventType}</Text>
              <Text style={styles.name}>{item.title}</Text>
              <Text style={styles.summary} numberOfLines={2}>{item.summary}</Text>
              <Text style={styles.time}>{new Date(item.createdAt).toLocaleString()}</Text>
            </TouchableOpacity>
            {item.status === 'new' && (
              <TouchableOpacity onPress={() => ignore(item.id)} accessibilityRole="button" accessibilityLabel="Ignore this alert for 7 days">
                <Text style={styles.ignore}>Ignore (7 days)</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      />
      <TouchableOpacity onPress={onBack} accessibilityRole="button"><Text style={styles.link}>Back</Text></TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F5F6FC', padding: 16 },
  title: { color: '#111827', fontSize: 24, fontWeight: '800', marginBottom: 8 },
  error: { color: '#B91C1C' },
  empty: { color: '#6B7280', textAlign: 'center', marginTop: 30 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 12, marginBottom: 10, borderWidth: 1, borderColor: '#E7E8F3' },
  cardMuted: { opacity: 0.55 },
  sev: { color: '#B45309', fontSize: 11, fontWeight: '700' },
  name: { color: '#111827', fontWeight: '700', fontSize: 16, marginTop: 2 },
  summary: { color: '#4B5563', marginTop: 4, fontSize: 13 },
  time: { color: '#9CA3AF', fontSize: 11, marginTop: 6 },
  ignore: { color: '#6B7280', fontSize: 12, marginTop: 8, textAlign: 'right' },
  link: { color: '#4F46E5', textAlign: 'center', marginTop: 8 },
});
