/**
 * History (§3B.8). Direction, amounts, rate snapshot, assessment reference, explorer link.
 */

import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Linking } from 'react-native';
import { activityClient, type ActivityEntry } from '../lib/api';

export function History({ walletAddress, cluster = 'devnet', onBack }: { walletAddress: string; cluster?: string; onBack?: () => void }) {
  const [items, setItems] = useState<ActivityEntry[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    activityClient.list(walletAddress)
      .then((j) => setItems(j.activity ?? []))
      .catch(() => setError('Could not load activity'));
  }, [walletAddress]);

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
            {item.assessmentId && <Text style={styles.meta}>Assessment {item.assessmentId}</Text>}
          </TouchableOpacity>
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
  dir: { color: '#111827', fontWeight: '700' },
  meta: { color: '#6B7280', fontSize: 12, marginTop: 2 },
  link: { color: '#4F46E5', textAlign: 'center', marginTop: 8 },
});
