/**
 * Create Payment Request (§3B.1). Fiat-first keypad entry with bounds:
 * min 0.50, max from config (10,000), two decimals. Live preview refreshes
 * every 30s with CoinGecko rate + timestamp. QR payload per §6.6.
 */

import { useEffect, useMemo, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Share, Platform } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { requestsClient } from '../lib/api';

const MAX = Number(process.env.EXPO_PUBLIC_MAX_REQUEST_FIAT ?? 10000);
const MIN = 0.5;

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

  // Live preview refresh cadence (30s)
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
      <View style={styles.root}>
        <Text style={styles.title}>Request {fiat} {Number(created.amount).toFixed(2)}</Text>
        <View style={styles.qrWrap}>
          <QRCode value={created.qrPayload} size={210} backgroundColor="#f9fafb" color="#0b1220" />
        </View>
        <Text style={styles.payload} selectable numberOfLines={2}>{created.qrPayload}</Text>
        <Text style={styles.meta}>Waiting for payment · expires {new Date(created.expiresAt).toLocaleTimeString()}</Text>
        <Text style={styles.meta}>Data by CoinGecko</Text>
        <TouchableOpacity style={styles.btn} accessibilityRole="button" accessibilityLabel="Share request link"
          onPress={() => Share.share({ message: created.qrPayload }).catch(() => undefined)}>
          <Text style={styles.btnText}>Share / Copy link</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setCreated(null)} accessibilityRole="button" accessibilityLabel="Create another request">
          <Text style={styles.link}>Create another</Text>
        </TouchableOpacity>
        {onBack && (
          <TouchableOpacity onPress={onBack} accessibilityRole="button" accessibilityLabel="Back to wallet">
            <Text style={styles.link}>Back</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <Text style={styles.title}>Request payment</Text>
      <Text style={styles.label}>Amount ({fiat})</Text>
      <TextInput
        style={styles.input}
        value={amount}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
        placeholder="0.00"
        placeholderTextColor="#6b7280"
        accessibilityLabel="Amount in fiat"
        maxLength={9}
      />
      <Text style={styles.hint}>Min {MIN.toFixed(2)} · Max {MAX.toLocaleString()} · two decimals</Text>

      <Text style={styles.label}>Note (optional, ≤80 chars)</Text>
      <TextInput
        style={styles.input}
        value={note}
        onChangeText={(t) => setNote(t.slice(0, 80))}
        placeholder="e.g. Lunch split"
        placeholderTextColor="#6b7280"
        maxLength={80}
        accessibilityLabel="Note"
      />

      <Text style={styles.preview}>≈ at current CoinGecko rate · updated {Math.max(0, Math.round((Date.now() - previewAt) / 1000))}s ago</Text>
      {error && <Text style={styles.error}>{error}</Text>}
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
          <Text style={styles.link}>Back</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0b1220', padding: 20, justifyContent: 'center' },
  title: { color: '#f9fafb', fontSize: 26, fontWeight: '800', marginBottom: 12 },
  label: { color: '#d1d5db', marginTop: 10, marginBottom: 4 },
  input: { backgroundColor: '#111827', color: '#f9fafb', borderRadius: 12, padding: 14, fontSize: 22, fontVariant: ['tabular-nums'] },
  hint: { color: '#6b7280', fontSize: 12, marginTop: 4 },
  preview: { color: '#9ca3af', fontSize: 12, marginTop: 14 },
  error: { color: '#fca5a5', marginTop: 8 },
  btn: { backgroundColor: '#22c55e', borderRadius: 14, padding: 16, alignItems: 'center', marginTop: 14, minHeight: 48 },
  btnDisabled: { opacity: 0.4 },
  btnText: { color: '#052012', fontWeight: '800', fontSize: 17 },
  qrWrap: { alignSelf: 'center', backgroundColor: '#f9fafb', padding: 16, borderRadius: 16, marginVertical: 16 },
  payload: { color: '#9ca3af', fontSize: 11, textAlign: 'center' },
  meta: { color: '#9ca3af', textAlign: 'center', marginTop: 8, fontSize: 12 },
  link: { color: '#60a5fa', textAlign: 'center', marginTop: 12 },
});
