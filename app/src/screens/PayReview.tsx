/**
 * Pay review screen (§3B.2, §3C.5) — the critical confirmation surface.
 * Order: fiat amount + recipient → token → exact token amount + rate →
 * fee/ATA rent → Available-to-Spend impact → risk card → quote countdown.
 * Guardian gate: Low → standard button · Medium → checkbox · High → 3s hold ·
 * Critical → blocked (override via 10s hold + typed confirmation, logged).
 */

import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, Switch, ScrollView } from 'react-native';
import { requestsClient, guardianClient } from '../lib/api';
import { RiskCard } from '../components/RiskCard';
import { HoldToConfirm } from '../components/HoldToConfirm';
import { CriticalOverride } from '../components/CriticalOverride';
import { requestSignature } from '../lib/SigningGateway';
import { buildPaymentTx } from '../lib/tx';
import type { Assessment } from '../lib/types';

interface PayReviewProps {
  requestId: string;
  walletAddress: string;
  tokenMint: string;         // pre-selected per §B.3 rules by caller
  tokenSymbol: string;
  amountBaseUnits: string;
  decimals: number;
  tokenPriceFiat: number;
  fiat: string;
  onDone: (outcome: string) => void;
}

export function PayReview({ requestId, tokenMint, tokenSymbol, amountBaseUnits, decimals, tokenPriceFiat, fiat, onDone }: PayReviewProps) {
  const [request, setRequest] = useState<{ amount: string; note: string; recipientWallet: string; status: string; expiresAt: string; fiat?: string } | null>(null);
  const [assessment, setAssessment] = useState<Assessment | null>(null);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<string | null>(null);
  const [quoteMsLeft, setQuoteMsLeft] = useState(60_000);

  useEffect(() => {
    requestsClient.get(requestId).then((r) => setRequest(r as never)).catch(() => setRequest(null));
  }, [requestId]);

  // Risk card on mount (§3C.2) — full Guardian run happens again inside SigningGateway at sign time.
  useEffect(() => {
    guardianClient.assessToken(tokenMint, 'pay').then(setAssessment).catch(() => setAssessment(null));
  }, [tokenMint]);

  useEffect(() => {
    const t = setInterval(() => setQuoteMsLeft((v) => Math.max(0, v - 1000)), 1000);
    return () => clearInterval(t);
  }, []);

  const pay = async (override = false) => {
    setBusy(true); setOutcome(null);
    const draft = {
      mint: tokenMint, amountBaseUnits, decimals,
      recipient: request?.recipientWallet ?? '', requestId,
      includeAtaRent: true,
      programIds: ['11111111111111111111111111111111'], // placeholder until web3.js builder is wired
    };
    // Placeholder message/payload — real builder replaces these in the template project.
    const tx = buildPaymentTx(draft, `placeholder-${requestId}-${Date.now()}`, {});
    const res = await requestSignature(tx, { kind: 'payment', requestId }, async (_tx, a) => {
      const band = a.band;
      if (band === 'Critical' && !override) return { outcome: 'BLOCKED' };
      if (band === 'High' && !checked) return { outcome: 'CANCELLED' };
      if (band === 'Medium' && !checked) return { outcome: 'CANCELLED' };
      return { outcome: 'APPROVED', override };
    });
    if (res.status === 'SIGNED') {
      try { await requestsClient.settle(requestId, res.signature); } catch { /* settle retried by backend/user */ }
      setOutcome('✓ Payment submitted');
    } else setOutcome(res.status === 'BLOCKED' ? 'Blocked by Guardian' : res.status === 'REJECTED' ? 'Rejected in wallet — no charge' : res.status);
    setBusy(false);
  };

  const a = assessment;
  const band = a?.band ?? 'Medium';
  const insufficient = false; // balance check lands with holdings wiring

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Pay</Text>
      {request && (
        <>
          <Text style={styles.amount}>{request.fiat ?? fiat} {Number(request.amount).toFixed(2)}</Text>
          <Text style={styles.note}>{request.note || 'Payment request'} → {request.recipientWallet.slice(0, 4)}…{request.recipientWallet.slice(-4)}</Text>
        </>
      )}
      <Text style={styles.line}>Token: {tokenSymbol} <Text style={styles.dim}>(change token)</Text></Text>
      <Text style={styles.line}>Amount: {(Number(amountBaseUnits) / 10 ** decimals).toFixed(4)} {tokenSymbol} · ≈ ${(Number(amountBaseUnits) / 10 ** decimals * tokenPriceFiat).toFixed(2)} <Text style={styles.dim}>at current CoinGecko rate, {Math.ceil(quoteMsLeft / 1000)}s</Text></Text>
      <Text style={styles.line}>Network fee: ~0.000005 SOL + ATA rent if new account</Text>
      <Text style={styles.line}>Available to Spend: −{(Number(amountBaseUnits) / 10 ** decimals * tokenPriceFiat).toFixed(2)} {fiat}</Text>

      {a ? <RiskCard assessment={a} maxReasons={band === 'Low' ? 1 : band === 'Medium' ? 3 : 99} /> : <Text style={styles.dim}>Running risk check…</Text>}

      {(band === 'Medium' || band === 'High') && (
        <View style={styles.checkRow}>
          <Switch value={checked} onValueChange={setChecked} accessibilityLabel="I've reviewed the reasons above" />
          <Text style={styles.checkText}>I've reviewed the reasons above</Text>
        </View>
      )}

      {band === 'Low' && (
        <TouchableOpacity style={styles.payBtn} disabled={busy || insufficient} onPress={() => pay(false)} accessibilityRole="button" accessibilityLabel="Pay now">
          <Text style={styles.payText}>{busy ? 'Signing…' : 'Pay'}</Text>
        </TouchableOpacity>
      )}
      {band === 'Medium' && (
        <TouchableOpacity style={[styles.payBtn, !checked && styles.disabled]} disabled={busy || !checked} onPress={() => pay(false)} accessibilityRole="button">
          <Text style={styles.payText}>{busy ? 'Signing…' : 'Pay'}</Text>
        </TouchableOpacity>
      )}
      {band === 'High' && checked && <HoldToConfirm label="Hold to pay" seconds={3} onConfirm={() => pay(false)} />}
      {band === 'High' && !checked && <Text style={styles.dim}>Review and tick the box to enable hold-to-pay.</Text>}
      {band === 'Critical' && (
        <CriticalOverride onOverride={() => pay(true)} />
      )}
      {outcome && <Text style={styles.outcome}>{outcome}</Text>}
      <Text style={styles.foot}>Data by CoinGecko · Heuristic check, not a security audit · Not financial advice</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0b1220' },
  content: { padding: 20, paddingBottom: 60 },
  title: { color: '#f9fafb', fontSize: 22, fontWeight: '800', marginBottom: 8 },
  amount: { color: '#f9fafb', fontSize: 44, fontWeight: '800', fontVariant: ['tabular-nums'] },
  note: { color: '#d1d5db', marginTop: 4, marginBottom: 12 },
  line: { color: '#e5e7eb', marginTop: 6, fontSize: 14 },
  dim: { color: '#9ca3af', fontSize: 12 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
  checkText: { color: '#e5e7eb', flex: 1 },
  payBtn: { backgroundColor: '#22c55e', borderRadius: 14, padding: 16, alignItems: 'center', marginTop: 14, minHeight: 48 },
  payText: { color: '#052012', fontWeight: '800', fontSize: 17 },
  disabled: { opacity: 0.4 },
  outcome: { color: '#fbbf24', marginTop: 12, fontSize: 16, fontWeight: '600' },
  foot: { color: '#6b7280', fontSize: 11, marginTop: 18, textAlign: 'center' },
});
