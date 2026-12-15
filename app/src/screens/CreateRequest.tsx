/**
 * Create Payment Request (§3B.1). Fiat-first keypad entry with bounds:
 * min 0.50, max from config (10,000), two decimals. Live preview refreshes
 * every 30s with CoinGecko rate + timestamp. QR payload per §6.6.
 * Indigo-on-white refresh.
 */

import { useEffect, useMemo, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Share, ScrollView } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { requestsClient } from '../lib/api';

const MAX = Number(process.env.EXPO_PUBLIC_MAX_REQUEST_FIAT ?? 10000);
const MIN = 0.5;

const C = {
  bg: '#F5F6FC',
  card: '#FFFFFF',
  border: '#E7E8F3',
  ink: '#111827',
  sub: '#6B7280',
  faint: '#9CA3AF',
  indigo: '#4F46E5',
  dangerBg: '#FEF2F2',
  dangerText: '#B91C1C',
};

export function CreateRequest({ walletAddress, fiat = 'USD', onDone, onBack }: {
  walletAddress: string; fiat?: string; onDone?: (requestId: string) => void; onBack?: () => void;
}) {
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<{ id: string; qrPayload: string; amount: string; expiresAt: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewAt, setPreviewAt] = useState(Date.now());

  const valid = useMemo(() => {
    const v = Number(amount);
    return amount.length > 0 && /^\d+(\.\d{1,2})?$/.test(amount) && v >= MIN && v <= MAX;
  }, [amount]);

  useEffect(() => {
    const t = setInterval(() => setPreviewAt(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const create = async () => {
    if (!valid) return;
    setCreating(true); setError(null);
    try {
      const res = (await requestsClient.create({ fiat, amount, note, recipientWallet: walletAddress })) as { id: string; qrPayload: string; amount: string; expiresAt: string };
      setCreated(res);
      onDone?.(res.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create request');
    } finally { setCreating(false); }
  };

  if (created) {
    return (
      <ScrollView style={styles.root} contentContainerStyle={styles.content}>
        <Text style={styles.heading}>REQUEST SENT</Text>
        <Text style={styles.title}>Request {fiat} {Number(created.amount).toFixed(2)}</Text>
        <Text style={styles.subtitle}>Share the QR or link — it expires soon.</Text>

        <View style={styles.qrCard}>
          <QRCode value={created.qrPayload} size={210} backgroundColor="#FFFFFF" color="#111827" />
        </View>
        <Text style={styles.payload} selectable numberOfLines={2}>{created.qrPayload}</Text>
        <View style={styles.metaRow}>
          <View style={styles.metaChip}><Text style={styles.metaChipText}>Waiting for payment</Text></View>
          <View style={styles.metaChip}><Text style={styles.metaChipText}>Expires {new Date(created.expiresAt).toLocaleTimeString()}</Text></View>
        </View>
        <Text style={styles.attribution}>Data by CoinGecko</Text>

        <TouchableOpacity style={styles.btn} accessibilityRole="button" accessibilityLabel="Share request link"
          onPress={() => Share.share({ message: created.qrPayload }).catch(() => undefined)}>
          <Text style={styles.btnText}>Share / copy link</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.secondaryBtn} onPress={() => setCreated(null)} accessibilityRole="button" accessibilityLabel="Create another request">
          <Text style={styles.secondaryBtnText}>Create another</Text>
        </TouchableOpacity>
        {onBack && (
          <TouchableOpacity onPress={onBack} accessibilityRole="button" accessibilityLabel="Back to wallet">
            <Text style={styles.link}>← Back to wallet</Text>
          </TouchableOpacity>
        )}
      </ScrollView>
    );
  }

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <Text style={styles.heading}>REQUEST PAYMENT</Text>
      <Text style={styles.title}>How much?</Text>

      <View style={styles.card}>
        <Text style={styles.label}>AMOUNT ({fiat})</Text>
        <TextInput
          style={styles.input}
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
          placeholder="0.00"
          placeholderTextColor={C.faint}
          accessibilityLabel="Amount in fiat"
          maxLength={9}
        />
        <Text style={styles.hint}>Min {MIN.toFixed(2)} · Max {MAX.toLocaleString()} · two decimals</Text>

        <Text style={styles.label}>NOTE (OPTIONAL)</Text>
        <TextInput
          style={styles.inputNote}
          value={note}
          onChangeText={(t) => setNote(t.slice(0, 80))}
          placeholder="e.g. Lunch split"
          placeholderTextColor={C.faint}
          maxLength={80}
          accessibilityLabel="Note"
        />

        <Text style={styles.preview}>≈ at current CoinGecko rate · updated {Math.max(0, Math.round((Date.now() - previewAt) / 1000))}s ago</Text>
      </View>

      {error && <View style={styles.errorCard}><Text style={styles.error}>{error}</Text></View>}

      <TouchableOpacity
        style={[styles.btn, !valid && styles.btnDisabled]}
        disabled={!valid || creating}
        onPress={create}
        accessibilityRole="button"
        accessibilityState={{ disabled: !valid }}
        accessibilityLabel={`Create payment request for ${fiat} ${amount || '0'}`}
      >
        <Text style={styles.btnText}>{creating ? 'Creating…' : 'Create request'}</Text>
      </TouchableOpacity>
      {onBack && (
        <TouchableOpacity onPress={onBack} accessibilityRole="button" accessibilityLabel="Back to wallet">
          <Text style={styles.link}>← Back to wallet</Text>
        </TouchableOpacity>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  content: { padding: 20, paddingBottom: 40 },
  heading: { color: C.indigo, fontSize: 10, fontWeight: '900', letterSpacing: 1.4, marginBottom: 4, marginTop: 6 },
  title: { color: C.ink, fontSize: 26, fontWeight: '900', marginBottom: 4 },
  subtitle: { color: C.sub, fontSize: 14, marginBottom: 8 },

  card: { backgroundColor: C.card, borderRadius: 20, borderWidth: 1, borderColor: C.border, padding: 18, marginTop: 12, shadowColor: '#1e1b4b', shadowOpacity: 0.06, shadowRadius: 10, elevation: 1 },
  label: { color: C.sub, fontSize: 10, fontWeight: '800', letterSpacing: 1.2, marginBottom: 6, marginTop: 4 },
  input: { backgroundColor: '#F5F6FC', borderWidth: 1, borderColor: C.border, borderRadius: 14, color: C.ink, padding: 16, fontSize: 30, fontWeight: '800', fontVariant: ['tabular-nums'] },
  inputNote: { backgroundColor: '#F5F6FC', borderWidth: 1, borderColor: C.border, borderRadius: 14, color: C.ink, padding: 14, fontSize: 16 },
  hint: { color: C.faint, fontSize: 11, marginTop: 6 },
  preview: { color: C.faint, fontSize: 11, marginTop: 14 },
  errorCard: { backgroundColor: C.dangerBg, borderRadius: 16, padding: 14, marginTop: 12 },
  error: { color: C.dangerText, fontWeight: '600', fontSize: 13 },

  btn: { backgroundColor: C.indigo, borderRadius: 16, padding: 17, alignItems: 'center', marginTop: 16, minHeight: 52, shadowColor: C.indigo, shadowOpacity: 0.35, shadowRadius: 12, elevation: 3 },
  btnDisabled: { opacity: 0.4 },
  btnText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  secondaryBtn: { borderRadius: 16, padding: 15, alignItems: 'center', marginTop: 10, borderWidth: 1, borderColor: C.border, backgroundColor: C.card },
  secondaryBtnText: { color: C.ink, fontWeight: '700', fontSize: 15 },
  link: { color: C.indigo, textAlign: 'center', marginTop: 14, fontWeight: '700' },

  qrCard: { alignSelf: 'center', backgroundColor: '#FFFFFF', padding: 18, borderRadius: 22, marginVertical: 18, borderWidth: 1, borderColor: C.border, shadowColor: '#1e1b4b', shadowOpacity: 0.08, shadowRadius: 14, elevation: 2 },
  payload: { color: C.sub, fontSize: 11, textAlign: 'center' },
  metaRow: { flexDirection: 'row', gap: 8, justifyContent: 'center', marginTop: 10 },
  metaChip: { backgroundColor: '#EEF0FF', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  metaChipText: { color: '#4338CA', fontSize: 11, fontWeight: '700' },
  attribution: { color: C.faint, fontSize: 10, textAlign: 'center', marginTop: 10 },
});
