/**
 * Spend route — Pocket Spend inside the Solana Mobile template.
 * Expo Router: /spend. Rendered full-screen by the app's own internal router
 * (dashboard → pay → request → alerts → revoke → settings → history).
 *
 * Registers the template wallet adapter with walletClient so SigningGateway's
 * single MWA call site reaches the wallet through @wallet-ui/react-native-kit.
 */

import { useCallback, useEffect, useState } from 'react';
import { SafeAreaView, View, Text, TouchableOpacity, StyleSheet, StatusBar, Linking, TextInput } from 'react-native';
import { useMobileWallet } from '@wallet-ui/react-native-kit';
import {
  signAndSendTransactionMessageWithSigners,
  getBase58Decoder,
  address as kitAddress,
  type TransactionMessage,
  type TransactionMessageWithSingleSendingSigner,
} from '@solana/kit';
import { useAppCluster } from '@/features/cluster/data-access/cluster-provider';
import { walletClient } from '../../lib/wallet';
import { buildSolPayment } from '../../lib/payment-tx';
import { parseDeepLink, type Route } from '../../lib/deeplinks';
import { Dashboard } from '../../screens/Dashboard';
import { CreateRequest } from '../../screens/CreateRequest';
import { PayReview } from '../../screens/PayReview';
import { Alerts } from '../../screens/Alerts';
import { AlertDetail } from '../../screens/AlertDetail';
import { RevokeReview } from '../../screens/RevokeReview';
import { Settings } from '../../screens/Settings';
import { History } from '../../screens/History';
import { Markets } from '../../screens/Markets';

export default function SpendScreen() {
  const wallet = useMobileWallet();
  const { client, cluster } = useAppCluster();
  const account = wallet.account ?? null;
  const address = account ? String(account.address) : null;

  const [route, setRoute] = useState<Route>({ name: 'dashboard' });
  const [payLink, setPayLink] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Register the template wallet adapter for SigningGateway's single MWA call site.
  useEffect(() => {
    walletClient.registerTemplateAdapter({
      address: () => (wallet.account ? String(wallet.account.address) : null),
      disconnect: () => wallet.disconnect(),
      sign: async (mwaPayload: unknown) => {
        // Pocket Spend hands over the exact kit message it built and scored
        // (template-patches/src/lib/payment-tx.ts). Anything else is rejected.
        const message = (mwaPayload as { message?: TransactionMessage & TransactionMessageWithSingleSendingSigner } | null)?.message;
        if (!message) {
          throw new Error('Unsupported payload — expected a transaction message built by payment-tx');
        }
        const signatureBytes = await signAndSendTransactionMessageWithSigners(message);
        return getBase58Decoder().decode(signatureBytes);
      },
    });
  }, [client, cluster, wallet]);

  // Deep links (§6.9)
  useEffect(() => {
    const apply = (url?: string | null) => {
      const r = parseDeepLink(url);
      if (r) setRoute(r);
    };
    Linking.getInitialURL().then(apply).catch(() => undefined);
    const sub = Linking.addEventListener('url', (e) => apply(e.url));
    return () => sub.remove();
  }, []);

  const connect = async () => {
    try {
      setError(null);
      await wallet.connect();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Wallet connect failed. Is Fake Wallet installed?');
    }
  };
  const disconnect = async () => {
    try { await wallet.disconnect(); } catch { /* session already gone */ }
    setRoute({ name: 'dashboard' });
  };

  const navigate = useCallback((r: Route) => setRoute(r), []);
  const back = () => setRoute({ name: 'dashboard' });

  if (!address) {
    return (
      <SafeAreaView style={styles.root}>
        <StatusBar barStyle="dark-content" />
        <View style={styles.connect}>
          <Text style={styles.logo}>Pocket Spend</Text>
          <Text style={styles.tag}>Your crypto spending balance, protected.</Text>
          <View style={styles.devnet}><Text style={styles.devnetText}>DEVNET</Text></View>
          <TouchableOpacity style={styles.cta} onPress={connect} accessibilityRole="button" accessibilityLabel="Connect wallet">
            <Text style={styles.ctaText}>Connect wallet</Text>
          </TouchableOpacity>
          {error && <Text style={styles.error}>{error}</Text>}
          <Text style={styles.foot}>Data by CoinGecko. Security checks are heuristics, not a security audit, and not financial advice. Always verify before you sign.</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar barStyle="dark-content" />
      {route.name === 'dashboard' && <Dashboard walletAddress={address} fiat="USD" onNavigate={navigate as never} />}

      {route.name === 'pay' && (
        <View style={styles.pad}>
          <Text style={styles.title}>Pay a request</Text>
          <Text style={styles.meta}>Camera scanning ships with expo-camera. Paste the request link to continue.</Text>
          <TextInput style={styles.input} value={payLink} onChangeText={setPayLink} placeholder="pocketspend://pay?request=…&v=1" placeholderTextColor="#6b7280" autoCapitalize="none" accessibilityLabel="Paste payment request link" />
          <TouchableOpacity style={styles.cta} onPress={() => { const r = parseDeepLink(payLink); if (r) setRoute(r); else setError('Invalid request link'); }} accessibilityRole="button"><Text style={styles.ctaText}>Open request</Text></TouchableOpacity>
          {error && <Text style={styles.error}>{error}</Text>}
          <TouchableOpacity onPress={back}><Text style={styles.devLink}>Back</Text></TouchableOpacity>
        </View>
      )}

      {route.name === 'payRequest' && (
        <PayReview requestId={route.requestId} walletAddress={address}
          tokenMint="So11111111111111111111111111111111111111112" tokenSymbol="SOL"
          fiat="USD"
          buildPayment={async ({ recipient, amountBaseUnits, decimals, requestId }) => {
            const built = await buildSolPayment({
              client,
              payerAddress: kitAddress(address),
              recipient,
              amountBaseUnits,
              decimals,
              requestId,
              getTransactionSigner: wallet.getTransactionSigner,
            });
            return { messageBase64: built.messageBase64, summary: built.summary, mwaPayload: { message: built.message } };
          }}
          onDone={() => setRoute({ name: 'dashboard' })} />
      )}

      {route.name === 'requestNew' && <CreateRequest walletAddress={address} fiat="USD" onBack={back} />}
      {route.name === 'alerts' && <Alerts walletAddress={address} onOpen={(id) => setRoute({ name: 'alert', id })} onBack={back} />}
      {route.name === 'alert' && (
        <AlertDetail alertId={route.id}
          onRevoke={(mint, delegate) => setRoute({ name: 'revoke', mint, delegate })}
          onBack={() => setRoute({ name: 'alerts' })} />
      )}
      {route.name === 'revoke' && (
        <RevokeReview mint={route.mint} delegate={route.delegate}
          onDone={() => setRoute({ name: 'alerts' })}
          onCancel={() => setRoute({ name: 'alerts' })} />
      )}
      {route.name === 'settings' && <Settings onBack={back} onDisconnect={disconnect} />}
      {route.name === 'history' && <History walletAddress={address} cluster="devnet" onBack={back} />}
      {route.name === 'markets' && <Markets onBack={back} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F5F6FC' },
  connect: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 },
  logo: { color: '#111827', fontSize: 34, fontWeight: '900', letterSpacing: -0.5 },
  tag: { color: '#6B7280', fontSize: 15, marginTop: 8, textAlign: 'center', lineHeight: 21 },
  devnet: { backgroundColor: '#FEF3C7', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4, marginTop: 14 },
  devnetText: { color: '#92400E', fontWeight: '800', fontSize: 11, letterSpacing: 1 },
  cta: { backgroundColor: '#4F46E5', borderRadius: 18, paddingVertical: 17, paddingHorizontal: 44, marginTop: 28, minHeight: 52, alignItems: 'center', shadowColor: '#4F46E5', shadowOpacity: 0.4, shadowRadius: 14, elevation: 4 },
  ctaText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  devLink: { color: '#4F46E5', fontSize: 13, textAlign: 'center', marginTop: 16, fontWeight: '700' },
  error: { color: '#B91C1C', marginTop: 14, textAlign: 'center', fontWeight: '600' },
  foot: { color: '#9CA3AF', fontSize: 10, marginTop: 28, textAlign: 'center', lineHeight: 16 },
  pad: { flex: 1, padding: 20, justifyContent: 'center' },
  title: { color: '#111827', fontSize: 24, fontWeight: '900', marginBottom: 8 },
  meta: { color: '#6B7280', marginBottom: 12 },
  input: { backgroundColor: '#FFFFFF', color: '#111827', borderRadius: 14, borderWidth: 1, borderColor: '#E7E8F3', padding: 15, fontSize: 14 },
});
