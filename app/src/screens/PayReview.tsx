/**
 * Pay review screen (§3B.2, §3C.5) — the critical confirmation surface.
 * Order: fiat amount + recipient → token → exact token amount + rate →
 * fee → Available-to-Spend impact → risk card → quote countdown.
 * Guardian gate: Low → standard button · Medium → checkbox · High → 3s hold ·
 * Critical → blocked (override via 10s hold + typed confirmation, logged).
 *
 * Payment amount is quoted live by the backend (rounds UP so the recipient
 * never gets less); the transaction is built by the template-side kit
 * builder passed in via `buildPayment` (template-patches). If price, quote
 * or builder fail, Pay stays disabled — never sign blind.
 */

import { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Switch, ScrollView } from 'react-native';
import { requestsClient, guardianClient, pricesClient } from '../lib/api';
import { RiskCard } from '../components/RiskCard';
import { HoldToConfirm } from '../components/HoldToConfirm';
import { CriticalOverride } from '../components/CriticalOverride';
import { requestSignature } from '../lib/SigningGateway';
import type { BuiltTx } from '../lib/SigningGateway';
import type { Assessment } from '../lib/types';

export interface BuildPaymentInput {
  recipient: string;
  amountBaseUnits: string;
  decimals: number;
  requestId: string;
}

interface PayReviewProps {
  requestId: string;
  walletAddress: string;
  /** Pre-built by the caller (template route) with @solana/kit. */
  buildPayment?: (input: BuildPaymentInput) => Promise<BuiltTx>;
  tokenMint?: string;
  tokenSymbol?: string;
  decimals?: number;
  fiat: string;
  onDone: (outcome: string) => void;
}

interface Quote {
  quoteId: string;
  amountBaseUnits: string;
  decimals: number;
  rateSnapshot: { price: number; fiat: string; source: string; fetchedAt: string };
  expiresAt: string;
}

const decimalsFor = (tokenSymbol: string | undefined) => (tokenSymbol === 'SOL' || !tokenSymbol ? 9 : 6);

export function PayReview({ requestId, tokenMint = 'So11111111111111111111111111111111111111112', tokenSymbol = 'SOL', decimals, fiat, onDone, buildPayment }: PayReviewProps) {
  const decimalsFinal = decimals ?? decimalsFor(tokenSymbol);
  const [request, setRequest] = useState<{ amount: string; note: string; recipientWallet: string; status: string; expiresAt: string; fiat?: string } | null>(null);
  const [assessment, setAssessment] = useState<Assessment | null>(null);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<string | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [price, setPrice] = useState<number | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [quoteMsLeft, setQuoteMsLeft] = useState(60_000);

  useEffect(() => {
    requestsClient.get(requestId).then((r) => setRequest(r as never)).catch(() => setRequest(null));
  }, [requestId]);

  // Risk card on mount (§3C.2) — full Guardian run happens again inside SigningGateway at sign time.
  useEffect(() => {
    guardianClient.assessToken(tokenMint, 'pay').then(setAssessment).catch(() => setAssessment(null));
  }, [tokenMint]);

  const fetchQuote = useCallback(async (tokenPriceFiat: number) => {
    setQuoteError(null);
    try {
      const quoteMint = tokenSymbol === 'SOL' ? 'SOL' : tokenMint; // backend expects the 'SOL' sentinel for native transfers
      const q = (await requestsClient.quote(requestId, { tokenMint: quoteMint, tokenPriceFiat, decimals: decimalsFinal })) as Quote;
      setQuote(q);
      setQuoteMsLeft(60_000);
    } catch (e) {
      setQuote(null);
      setQuoteError(e instanceof Error ? e.message : 'Could not get a quote — try again.');
    }
  }, [requestId, tokenMint, decimalsFinal]);

  // Live CoinGecko price via the proxy, then an exact quote (rounded up) from the backend.
  useEffect(() => {
    if (!request) return;
    let live = true;
    const vs = fiat.toLowerCase();
    pricesClient
      .simplePrice('solana', vs)
      .then((v) => {
        const p = v?.solana?.[vs];
        if (typeof p !== 'number' || !(p > 0)) throw new Error('Price unavailable');
        if (live) {
          setPrice(p);
          void fetchQuote(p);
        }
      })
      .catch(() => {
        if (live) setQuoteError('Live price unavailable — CoinGecko did not respond. Check your connection and retry.');
      });
    return () => {
      live = false;
    };
  }, [request, fiat, fetchQuote]);

  useEffect(() => {
    const t = setInterval(() => setQuoteMsLeft((v) => Math.max(0, v - 1000)), 1000);
    return () => clearInterval(t);
  }, []);

  const tokenUnits = quote ? Number(quote.amountBaseUnits) / 10 ** decimalsFinal : null;
  const fiatImpact = tokenUnits != null && price != null ? tokenUnits * price : null;
  const quoteExpired = quoteMsLeft <= 0;
  const payDisabled = busy || !quote || quoteExpired || !!quoteError;

  const pay = async (override = false) => {
    setBusy(true);
    setOutcome(null);
    if (!request || !quote) {
      setOutcome('Quote not available — try again');
      setBusy(false);
      return;
    }
    if (!buildPayment) {
      setOutcome('Payment builder not available in this build');
      setBusy(false);
      return;
    }
    try {
      const tx = await buildPayment({
        recipient: request.recipientWallet,
        amountBaseUnits: quote.amountBaseUnits,
        decimals: decimalsFinal,
        requestId,
      });
      const res = await requestSignature(tx, { kind: 'payment', requestId }, async (_tx, a) => {
        const band = a.band;
        if (band === 'Critical' && !override) return { outcome: 'BLOCKED' };
        if ((band === 'High' || band === 'Medium') && !checked) return { outcome: 'CANCELLED' };
        return { outcome: 'APPROVED', override };
      });
      if (res.status === 'SIGNED') {
        setOutcome('✓ Sent — confirming on-chain…');
        let settled = false;
        for (let attempt = 0; attempt < 8 && !settled; attempt += 1) {
          try {
            // eslint-disable-next-line no-await-in-loop
            await requestsClient.settle(requestId, res.signature);
            settled = true;
          } catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            if (/already paid/i.test(msg)) settled = true;
            else await new Promise((r) => setTimeout(r, 4000));
          }
        }
        setOutcome(settled
          ? '✓ Payment verified on-chain'
          : `✓ Sent (${res.signature.slice(0, 10)}…) — still confirming. It will show paid in History once verified.`);
      } else {
        setOutcome(res.status === 'BLOCKED' ? 'Blocked by Guardian' : res.status === 'REJECTED' ? 'Rejected in wallet — no funds moved' : res.status);
      }
    } catch (e) {
      console.log('[PayReview] failure', e);
      setOutcome(e instanceof Error ? e.message : 'Could not complete the payment');
    }
    setBusy(false);
  };

  const a = assessment;
  const band = a?.band ?? 'Medium';

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Pay</Text>
      {request && (
        <>
          <Text style={styles.amount}>{request.fiat ?? fiat} {Number(request.amount).toFixed(2)}</Text>
          <Text style={styles.note}>{request.note || 'Payment request'} → {request.recipientWallet.slice(0, 4)}…{request.recipientWallet.slice(-4)}</Text>
        </>
      )}
      {!request && <Text style={styles.dim}>Loading request…</Text>}
      <Text style={styles.line}>Token: {tokenSymbol}</Text>
      <Text style={styles.line}>
        Amount: {tokenUnits != null ? tokenUnits.toFixed(4) : '…'} {tokenSymbol}
        {price != null && quote ? <Text style={styles.dim}> · ≈ ${fiatImpact?.toFixed(2)} at CoinGecko rate</Text> : null}
      </Text>
      {quote && <Text style={styles.dim}>Quote includes the rounding-up rule (recipient never receives less) · refreshes in {Math.ceil(quoteMsLeft / 1000)}s</Text>}
      {quoteExpired && !quoteError && (
        <TouchableOpacity onPress={() => price != null && fetchQuote(price)} accessibilityRole="button">
          <Text style={styles.refresh}>Quote expired — tap to refresh</Text>
        </TouchableOpacity>
      )}
      {quoteError && <Text style={styles.error}>{quoteError}</Text>}
      <Text style={styles.line}>Network fee: ~0.000005 SOL</Text>
      <Text style={styles.line}>Available to Spend: {fiatImpact != null ? `−${fiatImpact.toFixed(2)} ${fiat}` : `−… ${fiat}`}</Text>

      {a ? <RiskCard assessment={a} maxReasons={band === 'Low' ? 1 : band === 'Medium' ? 3 : 99} /> : <Text style={styles.dim}>Running risk check…</Text>}

      {(band === 'Medium' || band === 'High') && (
        <View style={styles.checkRow}>
          <Switch value={checked} onValueChange={setChecked} accessibilityLabel="I've reviewed the reasons above" />
          <Text style={styles.checkText}>I've reviewed the reasons above</Text>
        </View>
      )}

      {band === 'Low' && (
        <TouchableOpacity style={[styles.payBtn, payDisabled && styles.disabled]} disabled={payDisabled} onPress={() => pay(false)} accessibilityRole="button" accessibilityLabel="Pay now">
          <Text style={styles.payText}>{busy ? 'Signing…' : 'Pay'}</Text>
        </TouchableOpacity>
      )}
      {band === 'Medium' && (
        <TouchableOpacity style={[styles.payBtn, (!checked || payDisabled) && styles.disabled]} disabled={busy || !checked || payDisabled} onPress={() => pay(false)} accessibilityRole="button">
          <Text style={styles.payText}>{busy ? 'Signing…' : quoteError || !quote ? 'Waiting for quote…' : 'Pay'}</Text>
        </TouchableOpacity>
      )}
      {band === 'High' && checked && !payDisabled && <HoldToConfirm label="Hold to pay" seconds={3} onConfirm={() => pay(false)} />}
      {band === 'High' && checked && payDisabled && <Text style={styles.dim}>{quoteError ?? (quoteExpired ? 'Quote expired — refresh to pay.' : 'Fetching quote…')}</Text>}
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
  refresh: { color: '#93c5fd', marginTop: 8, fontWeight: '600' },
  error: { color: '#fca5a5', marginTop: 8 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
  checkText: { color: '#e5e7eb', flex: 1 },
  payBtn: { backgroundColor: '#22c55e', borderRadius: 14, padding: 16, alignItems: 'center', marginTop: 14, minHeight: 48 },
  payText: { color: '#052012', fontWeight: '800', fontSize: 17 },
  disabled: { opacity: 0.4 },
  outcome: { color: '#fbbf24', marginTop: 12, fontSize: 16, fontWeight: '600' },
  foot: { color: '#6b7280', fontSize: 11, marginTop: 18, textAlign: 'center' },
});
