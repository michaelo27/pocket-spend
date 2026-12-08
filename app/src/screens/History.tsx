/**
 * History (§3B.8). Direction, amounts, rate snapshot, Guardian band at signing,
 * explorer link (devnet cluster parameter).
 */

import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Linking } from 'react-native';

interface TxEntry { id: string; direction: string; fiat?: string; fiatAmount?: string; tokenSymbol?: string; tokenAmount?: string; createdAt: string; signature?: string; assessmentId?: string; band?: string }

export function History({ walletAddress, cluster = 'devnet', onBack }: { walletAddress: string; cluster?: string; onBack?: () => void }) {
  const [items, setItems] = useState<TxEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const BASE = process.env.EXPO_PUBLIC_BACKEND_BASE_URL ?? 'http://10.0.2.2:8787';

  useEffect(() => {
    fetch(`${BASE}/v1/wallets/${walletAddress}/activity`)
      .then((r) => r.json())
      .then((j) => setItems(j?.data?.activity ?? []))
      .catch(() => setError('Could not load activity'));
  }, [walletAddress, BASE]);

  return (
    <View style={styles.root}>
      <Text style={styles.title}>History</Text>
      {error && <Text style={styles.error}>{error}</Text>}
      <FlatList
        data={items}
        keyExtractor={(i) => i.id}
        ListEmptyComponent={<Text style={styles.empty}>No activity yet</Text>}
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.card} onPress={item.signature ? () => Linking.openURL(`https://explorer.solana.com/tx/${item.signature}?cluster=${cluster}`) : undefined} accessibilityRole="button" accessibilityLabel={`View transaction on explorer`}>
            <Text style={styles.dir}>{item.direction === 'received' ? '↓ Received' : '↑ Sent'} · {item.fiat} {item.fiatAmount}</Text>
            <Text style={styles.meta}>{item.tokenAmount ?? ''} {item.tokenSymbol ?? ''} · {new Date(item.createdAt).toLocaleString()}</Text>
            {item.band && <Text style={styles.band}>Guardian band at signing: {item.band}</Text>}
            {item.assessmentId && <Text style={styles.meta}>Assessment {item.assessmentId}</Text>}
          </TouchableOpacity>
        )}
      />
      <TouchableOpacity onPress={onBack} accessibilityRole="button"><Text style={styles.link}>Back</Text></TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0b1220', padding: 16 },
  title: { color: '#f9fafb', fontSize: 24, fontWeight: '800', marginBottom: 8 },
  error: { color: '#fca5a5' },
  empty: { color: '#9ca3af', textAlign: 'center', marginTop: 30 },
  card: { backgroundColor: '#111827', borderRadius: 12, padding: 12, marginBottom: 10 },
  dir: { color: '#f9fafb', fontWeight: '700' },
  meta: { color: '#9ca3af', fontSize: 12, marginTop: 2 },
  band: { color: '#fcd34d', fontSize: 12, marginTop: 4 },
  link: { color: '#60a5fa', textAlign: 'center', marginTop: 8 },
});
