/**
 * Risk card (§3C.5, §8.3). Risk is NEVER shown as color alone —
 * icon + text on every card. Low stays quiet; Medium+ is impossible to miss.
 */

import { View, Text, StyleSheet } from 'react-native';
import type { Assessment, Band } from '../lib/types';

const META: Record<Band, { icon: string; color: string; label: string }> = {
  Low: { icon: '🛡', color: '#22c55e', label: 'Low risk' },
  Medium: { icon: '⚠', color: '#f59e0b', label: 'Medium risk' },
  High: { icon: '⚠', color: '#f97316', label: 'High risk' },
  Critical: { icon: '⛔', color: '#ef4444', label: 'Critical risk' },
};

export function RiskCard({ assessment, maxReasons = 3 }: { assessment: Assessment; maxReasons?: number }) {
  const m = META[assessment.band];
  const reasons = assessment.factors.filter((f) => f.severity !== 'Info').slice(0, maxReasons);
  return (
    <View style={[styles.card, { borderColor: m.color }]} accessibilityLabel={`${m.label}. Score ${assessment.score} of 100`}>
      <Text style={styles.head}>{m.icon} {m.label} · {assessment.score}/100</Text>
      {assessment.band === 'Low' && <Text style={styles.body}>Checked: no warning signs found.</Text>}
      {reasons.map((f) => (
        <Text key={f.id} style={styles.body}>• {f.explanation}</Text>
      ))}
      {assessment.limitedData && (
        <Text style={styles.body}>Limited data — showing the safer warning level.</Text>
      )}
      <Text style={styles.foot}>Data by CoinGecko · Heuristic check, not a security audit</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1.5, borderRadius: 12, padding: 12, marginVertical: 8, backgroundColor: '#111827' },
  head: { color: '#f9fafb', fontWeight: '700', fontSize: 16, marginBottom: 4 },
  body: { color: '#e5e7eb', fontSize: 14, marginTop: 2 },
  foot: { color: '#9ca3af', fontSize: 11, marginTop: 8 },
});
