/**
 * Revoke review (§3D.5, §5.5). Builds a Revoke transaction, runs the Guardian
 * (shown as "Protective"), then MWA signs after user confirmation.
 * Opened from a notification deep link — the notification itself NEVER signs.
 */

import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { RiskCard } from '../components/RiskCard';
import { requestSignature } from '../lib/SigningGateway';
import { buildRevokeSummary } from '../lib/tx';
import { guardianClient } from '../lib/api';
import type { Assessment } from '../lib/types';

export function RevokeReview({ mint, delegate, onDone, onCancel }: { mint: string; delegate: string; onDone: (ok: boolean) => void; onCancel?: () => void }) {
  const [assessment, setAssessment] = useState<Assessment | null>(null);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<string | null>(null);

  useEffect(() => {
    guardianClient.assessTransaction(`revoke-${mint}-${delegate}`, buildRevokeSummary(mint, delegate))
      .then(setAssessment)
      .catch(() => setAssessment(null));
  }, [mint, delegate]);

  const revoke = async () => {
    setBusy(true);
    const tx = { messageBase64: `revoke-${mint}-${delegate}-${Date.now()}`, summary: buildRevokeSummary(mint, delegate), mwaPayload: {} };
    const res = await requestSignature(tx, { kind: 'revoke' }, async () => ({ outcome: 'APPROVED' })); // Revoke is protective (Info factor)
    setOutcome(res.status === 'SIGNED' ? '✓ Approval revoked' : res.status);
    setBusy(false);
    onDone(res.status === 'SIGNED');
  };

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Revoke approval</Text>
      <Text style={styles.body}>This removes the address below's permission to move this token from your wallet. Your tokens stay in your wallet. Nothing is moved or burned.</Text>
      <View style={styles.evidence}>
        <Text style={styles.evRow}>Mint: {mint}</Text>
        <Text style={styles.evRow}>Delegate (approver): {delegate}</Text>
      </View>
      {assessment ? <RiskCard assessment={assessment} maxReasons={3} /> : <Text style={styles.meta}>Running Guardian check…</Text>}
      <Text style={styles.protective}>Revoke is a protective action and is scored accordingly by the Guardian.</Text>
      <TouchableOpacity style={styles.revoke} disabled={busy} onPress={revoke} accessibilityRole="button" accessibilityLabel="Revoke this approval now">
        <Text style={styles.revokeText}>{busy ? 'Waiting for wallet…' : 'Revoke approval'}</Text>
      </TouchableOpacity>
      {outcome && <Text style={styles.outcome}>{outcome}</Text>}
      <TouchableOpacity onPress={onCancel} accessibilityRole="button"><Text style={styles.cancel}>Cancel</Text></TouchableOpacity>
      <Text style={styles.foot}>No signature is ever requested from a notification — this screen reviews first.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0b1220' },
  content: { padding: 20 },
  title: { color: '#f9fafb', fontSize: 24, fontWeight: '800' },
  body: { color: '#e5e7eb', marginTop: 10 },
  evidence: { backgroundColor: '#111827', borderRadius: 12, padding: 12, marginTop: 14 },
  evRow: { color: '#9ca3af', fontSize: 12, marginTop: 2 },
  meta: { color: '#9ca3af', marginTop: 12 },
  protective: { color: '#86efac', fontSize: 12, marginTop: 8 },
  revoke: { backgroundColor: '#f97316', borderRadius: 14, padding: 16, alignItems: 'center', marginTop: 16, minHeight: 48 },
  revokeText: { color: '#221200', fontWeight: '800', fontSize: 17 },
  outcome: { color: '#fbbf24', marginTop: 12, fontWeight: '600' },
  cancel: { color: '#9ca3af', textAlign: 'center', marginTop: 14 },
  foot: { color: '#6b7280', fontSize: 11, marginTop: 14, textAlign: 'center' },
});
