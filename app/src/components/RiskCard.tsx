/**
 * Risk card (§3C.5, §8.3). Risk is NEVER shown as color alone —
 * icon + text on every card. Low stays quiet; Medium+ is impossible to miss.
 * Indigo-on-white refresh.
 */

import { View, Text, StyleSheet } from 'react-native';
import type { Assessment, Band } from '../lib/types';

const META: Record<Band, { icon: string; chipBg: string; chipText: string; border: string; label: string }> = {
  Low: { icon: '🛡', chipBg: '#ECFDF5', chipText: '#047857', border: '#A7F3D0', label: 'Low risk' },
  Medium: { icon: '⚠', chipBg: '#FFFBEB', chipText: '#B45309', border: '#FDE68A', label: 'Medium risk' },
  High: { icon: '⚠', chipBg: '#FFF7ED', chipText: '#C2410C', border: '#FDBA74', label: 'High risk' },
  Critical: { icon: '⛔', chipBg: '#FEF2F2', chipText: '#B91C1C', border: '#FECACA', label: 'Critical risk' },
};

export function RiskCard({ assessment, maxReasons = 3 }: { assessment: Assessment; maxReasons?: number }) {
  const m = META[assessment.band];
  const reasons = assessment.factors.filter((f) => f.severity !== 'Info').slice(0, maxReasons);
  return (
    <View style={[styles.card, { borderColor: m.border }]} accessibilityLabel={`${m.label}. Score ${assessment.score} of 100`}>
      <View style={[styles.chip, { backgroundColor: m.chipBg }]}>
        <Text style={[styles.chipText, { color: m.chipText }]}>{m.icon} {m.label} · {assessment.score}/100</Text>
      </View>
      {assessment.band === 'Low' && <Text style={styles.body}>Checked: no warning signs found.</Text>}
      {reasons.map((f) => (
        <Text key={f.id} style={styles.body}>• {f.explanation}</Text>
      ))}
      {assessment.limitedData && (
        <Text style={styles.limited}>Limited data — showing the safer warning level.</Text>
      )}
      <Text style={styles.foot}>Data by CoinGecko · Heuristic check, not a security audit</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1.5, borderRadius: 18, padding: 14, marginVertical: 10, backgroundColor: '#FFFFFF' },
  chip: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, marginBottom: 8 },
  chipText: { fontWeight: '800', fontSize: 13 },
  body: { color: '#111827', fontSize: 13, marginTop: 2, lineHeight: 19 },
  limited: { color: '#B45309', fontSize: 12, marginTop: 6, fontWeight: '600' },
  foot: { color: '#9CA3AF', fontSize: 10, marginTop: 10 },
});
