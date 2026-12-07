/**
 * Pocket Spend — App root.
 * Devnet-first. Connect via MWA (wired through the Solana Mobile template's
 * wallet adapter — see docs/ARCHITECTURE.md and README.md). Every signing
 * call goes through SigningGateway. All CoinGecko traffic goes through the
 * backend proxy.
 */

import { useEffect, useState } from 'react';
import { SafeAreaView, View, Text, TouchableOpacity, StyleSheet, StatusBar } from 'react-native';
import { walletClient } from './src/lib/wallet';
import { Dashboard } from './src/screens/Dashboard';

export default function App() {
  const [address, setAddress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Restore session on launch: reauthorize with stored MWA token (§3E.1)
    walletClient.reauthorize().then(async (ok) => {
      if (ok) {
        // Address is restored from AsyncStorage in the template wiring; keep null-safe.
        setAddress(null);
      }
    }).catch(() => { /* show connect screen */ });
  }, []);

  const connect = async () => {
    try {
      setError(null);
      const s = await walletClient.connect();
      await walletClient.storeAuthToken(s.authToken);
      setAddress(s.address);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Wallet connect failed. Is a wallet app installed?');
    }
  };

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar barStyle="light-content" />
      {!address ? (
        <View style={styles.connect}>
          <Text style={styles.logo}>Pocket Spend</Text>
          <Text style={styles.tag}>Your crypto spending balance, protected.</Text>
          <View style={styles.devnet}><Text style={styles.devnetText}>DEVNET</Text></View>
          <TouchableOpacity style={styles.cta} onPress={connect} accessibilityLabel="Connect wallet">
            <Text style={styles.ctaText}>Connect wallet</Text>
          </TouchableOpacity>
          {error && <Text style={styles.error}>{error}</Text>}
          <Text style={styles.foot}>
            Data by CoinGecko. Pocket Spend security checks are heuristics, not a security audit, and not financial advice. Always verify before you sign.
          </Text>
        </View>
      ) : (
        <View style={styles.flex}>
          <Dashboard walletAddress={address} fiat="USD" />
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0b1220' },
  flex: { flex: 1 },
  connect: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  logo: { color: '#f9fafb', fontSize: 34, fontWeight: '800' },
  tag: { color: '#d1d5db', fontSize: 16, marginTop: 6, textAlign: 'center' },
  devnet: { borderWidth: 1, borderColor: '#f59e0b', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2, marginTop: 12 },
  devnetText: { color: '#f59e0b', fontWeight: '700', fontSize: 12 },
  cta: { backgroundColor: '#22c55e', borderRadius: 14, paddingVertical: 16, paddingHorizontal: 42, marginTop: 26, minHeight: 48 },
  ctaText: { color: '#052012', fontWeight: '800', fontSize: 17 },
  error: { color: '#fca5a5', marginTop: 14, textAlign: 'center' },
  foot: { color: '#6b7280', fontSize: 11, marginTop: 26, textAlign: 'center' },
});
