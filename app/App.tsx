/**
 * Pocket Spend — App root with tiny state router + deep links (§6.9).
 * Devnet-first. All signing via SigningGateway; all CoinGecko via proxy.
 * MWA wiring: replace walletClient.connect/signAndSend with the Solana
 * Mobile template's wallet adapter (see docs/ARCHITECTURE.md).
 */

import { useEffect, useState, useCallback } from 'react';
import { SafeAreaView, View, Text, TouchableOpacity, StyleSheet, StatusBar, Linking, TextInput } from 'react-native';
import { walletClient } from './src/lib/wallet';
import { parseDeepLink, type Route } from './src/lib/deeplinks';
import { Dashboard } from './src/screens/Dashboard';
import { CreateRequest } from './src/screens/CreateRequest';
import { RequestStatus } from './src/screens/RequestStatus';
import { PayReview } from './src/screens/PayReview';
import { Alerts } from './src/screens/Alerts';
import { AlertDetail } from './src/screens/AlertDetail';
import { RevokeReview } from './src/screens/RevokeReview';
import { Settings } from './src/screens/Settings';
import { History } from './src/screens/History';

export default function App() {
  const [address, setAddress] = useState<string | null>(null);
  const [route, setRoute] = useState<Route>({ name: 'dashboard' });
  const [payLink, setPayLink] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Deep links: warm + cold start (§6.9)
  useEffect(() => {
    const apply = (url: string | null) => {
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
      await walletClient.connect(); // template owns the wallet connection UI; this throws by design
      // No parallel token storage or address state — the template flow re-renders with the account.
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Wallet connect failed. Install Fake Wallet or Seed Vault.');
    }
  };
  /** Dev-only session for UI review without MWA (signing will no-op → REJECTED). */
  const devConnect = () => setAddress('7xKpDevnetWa11et1111111111111111111111119fQa');

  const disconnect = async () => {
    await walletClient.deauthorize().catch(() => undefined);
    setAddress(null);
    setRoute({ name: 'dashboard' });
  };

  const navigate = useCallback((r: Route) => setRoute(r), []);

  if (!address) {
    return (
      <SafeAreaView style={styles.root}>
        <StatusBar barStyle="light-content" />
        <View style={styles.connect}>
          <Text style={styles.logo}>Pocket Spend</Text>
          <Text style={styles.tag}>Your crypto spending balance, protected.</Text>
          <View style={styles.devnet}><Text style={styles.devnetText}>DEVNET</Text></View>
          <TouchableOpacity style={styles.cta} onPress={connect} accessibilityRole="button" accessibilityLabel="Connect wallet">
            <Text style={styles.ctaText}>Connect wallet</Text>
          </TouchableOpacity>
          {__DEV__ && (
            <TouchableOpacity onPress={devConnect} accessibilityRole="button" accessibilityLabel="Dev session, no wallet">
              <Text style={styles.devLink}>Dev session (no wallet, UI only)</Text>
            </TouchableOpacity>
          )}
          {error && <Text style={styles.error}>{error}</Text>}
          <Text style={styles.foot}>Data by CoinGecko. Security checks are heuristics, not a security audit, and not financial advice. Always verify before you sign.</Text>
        </View>
      </SafeAreaView>
    );
  }

  const back = () => setRoute({ name: 'dashboard' });

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar barStyle="light-content" />
      {route.name === 'dashboard' && (
        <Dashboard walletAddress={address} fiat="USD" onNavigate={navigate as never} />
      )}

      {/* Scanner substitute: paste the pay link (camera needs expo-camera — see README) */}
      {route.name === 'pay' && (
        <View style={styles.pad}>
          <Text style={styles.title}>Pay a request</Text>
          <Text style={styles.meta}>Camera scanning ships with the template build (expo-camera). Paste the request link to continue.</Text>
          <TextInput style={styles.input} value={payLink} onChangeText={setPayLink} placeholder="pocketspend://pay?request=…&v=1" placeholderTextColor="#6b7280" autoCapitalize="none" accessibilityLabel="Paste payment request link" />
          <TouchableOpacity style={styles.cta} onPress={() => { const r = parseDeepLink(payLink); if (r) setRoute(r); else setError('Invalid request link'); }} accessibilityRole="button"><Text style={styles.ctaText}>Open request</Text></TouchableOpacity>
          {error && <Text style={styles.error}>{error}</Text>}
          <TouchableOpacity onPress={back}><Text style={styles.devLink}>Back</Text></TouchableOpacity>
        </View>
      )}

      {route.name === 'payRequest' && (
        <PayReview requestId={route.requestId} walletAddress={address}
          tokenMint="So11111111111111111111111111111111111111112" tokenSymbol="SOL"
          amountBaseUnits="81000000" decimals={9} tokenPriceFiat={61.5} fiat="USD"
          onDone={() => setRoute({ name: 'dashboard' })} />
      )}

      {route.name === 'requestNew' && <CreateRequest walletAddress={address} fiat="USD" />}
      {route.name === 'alerts' && <Alerts walletAddress={address} onOpen={(id) => setRoute({ name: 'alert', id })} onBack={back} />}
      {route.name === 'alert' && (
        <AlertDetail alertId={route.id}
          onRevoke={(mint, delegate) => setRoute({ name: 'revoke', mint, delegate })}
          onBack={() => setRoute({ name: 'alerts' })} />
      )}
      {route.name === 'revoke' && (
        <RevokeReview mint={route.mint} delegate={route.delegate}
          onDone={() => setRoute({ name: 'alerts' })}
          onCancel={() => setRoute({ name: 'alert', id: '' })} />
      )}
      {route.name === 'settings' && <Settings onBack={back} onDisconnect={disconnect} />}
      {route.name === 'history' && <History walletAddress={address} cluster="devnet" onBack={back} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0b1220' },
  connect: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  logo: { color: '#f9fafb', fontSize: 34, fontWeight: '800' },
  tag: { color: '#d1d5db', fontSize: 16, marginTop: 6, textAlign: 'center' },
  devnet: { borderWidth: 1, borderColor: '#f59e0b', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2, marginTop: 12 },
  devnetText: { color: '#f59e0b', fontWeight: '700', fontSize: 12 },
  cta: { backgroundColor: '#22c55e', borderRadius: 14, paddingVertical: 16, paddingHorizontal: 42, marginTop: 26, minHeight: 48 },
  ctaText: { color: '#052012', fontWeight: '800', fontSize: 17 },
  devLink: { color: '#9ca3af', fontSize: 13, textAlign: 'center', marginTop: 14 },
  error: { color: '#fca5a5', marginTop: 14, textAlign: 'center' },
  foot: { color: '#6b7280', fontSize: 11, marginTop: 26, textAlign: 'center' },
  pad: { flex: 1, padding: 20, justifyContent: 'center' },
  title: { color: '#f9fafb', fontSize: 24, fontWeight: '800', marginBottom: 8 },
  meta: { color: '#9ca3af', marginBottom: 10 },
  input: { backgroundColor: '#111827', color: '#f9fafb', borderRadius: 12, padding: 14, fontSize: 14 },
});
