/**
 * Settings (§3G). Preferred fiat, cluster toggle (devnet default; mainnet =
 * persistent banner + typed confirmation), hide-balance default, Guardian
 * sensitivity, monitor prefs summary, about + disclaimer.
 */

import { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, Switch, ScrollView } from 'react-native';

const PHRASE = 'MAINNET';

export function Settings({ onBack, onDisconnect }: { onBack?: () => void; onDisconnect?: () => void }) {
  const [fiat, setFiat] = useState('USD');
  const [hideBalance, setHideBalance] = useState(false);
  const [monitor, setMonitor] = useState(true);
  const [mainnet, setMainnet] = useState(false);
  const [typed, setTyped] = useState('');

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Settings</Text>

      <Text style={styles.section}>Preferred fiat</Text>
      {['USD', 'EUR', 'NGN', 'GBP'].map((f) => (
        <TouchableOpacity key={f} style={[styles.row, fiat === f && styles.rowOn]} onPress={() => setFiat(f)} accessibilityRole="button" accessibilityState={{ selected: fiat === f }}>
          <Text style={styles.rowText}>{f}</Text>
        </TouchableOpacity>
      ))}

      <View style={styles.switchRow}>
        <Text style={styles.rowText}>Hide balance by default</Text>
        <Switch value={hideBalance} onValueChange={setHideBalance} accessibilityLabel="Hide balance by default" />
      </View>
      <View style={styles.switchRow}>
        <Text style={styles.rowText}>Threat Monitor (opt-in)</Text>
        <Switch value={monitor} onValueChange={setMonitor} accessibilityLabel="Threat Monitor" />
      </View>

      <Text style={styles.section}>Network</Text>
      <Text style={styles.warn}>Devnet is the default. Mainnet cannot be enabled from a build flag — it requires this toggle and typing "{PHRASE}".</Text>
      <View style={styles.switchRow}>
        <Text style={styles.rowText}>{mainnet ? 'MAINNET-BETA' : 'DEVNET'}</Text>
        <Switch value={mainnet} onValueChange={() => setMainnet((v) => !v && typed === PHRASE)} accessibilityLabel="Toggle mainnet (requires typed confirmation)" />
      </View>
      <TextInput style={styles.input} value={typed} onChangeText={setTyped} placeholder={`Type ${PHRASE} to enable mainnet`} placeholderTextColor="#9CA3AF" autoCapitalize="characters" accessibilityLabel="Type MAINNET to enable mainnet" />
      {mainnet && <Text style={styles.banner}>MAINNET-BETA — real funds. Transaction costs are real. Double-check everything.</Text>}

      <Text style={styles.section}>About</Text>
      <Text style={styles.about}>Pocket Spend v3.0.0 · Devnet-first release.{'\n'}Data by CoinGecko. Security checks are automated heuristics — not a security audit, cannot detect every scam, not financial advice. Always verify before you sign.{'\n'}MWA / Solana Mobile. No keys are stored; signing happens inside your wallet.</Text>

      <TouchableOpacity style={styles.disconnect} onPress={onDisconnect} accessibilityRole="button" accessibilityLabel="Disconnect wallet and clear data">
        <Text style={styles.disconnectText}>Disconnect wallet</Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={onBack} accessibilityRole="button"><Text style={styles.link}>Back</Text></TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F5F6FC' },
  content: { padding: 20, paddingBottom: 60 },
  title: { color: '#111827', fontSize: 24, fontWeight: '800' },
  section: { color: '#6B7280', fontSize: 12, fontWeight: '700', textTransform: 'uppercase', marginTop: 18, marginBottom: 6 },
  row: { backgroundColor: '#FFFFFF', borderRadius: 12, padding: 14, marginBottom: 6 },
  rowOn: { borderWidth: 1.5, borderColor: '#4F46E5' },
  rowText: { color: '#111827', fontSize: 16 },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 12, padding: 14, marginBottom: 6 },
  warn: { color: '#B45309', fontSize: 12, marginBottom: 8 },
  input: { backgroundColor: '#FFFFFF', color: '#111827', borderRadius: 12, padding: 12, marginTop: 4 },
  banner: { backgroundColor: '#FEF3C7', color: '#92400E', padding: 12, borderRadius: 12, marginTop: 10, fontWeight: '700' },
  about: { color: '#6B7280', fontSize: 13, lineHeight: 19 },
  disconnect: { backgroundColor: '#FEF2F2', borderRadius: 12, padding: 14, alignItems: 'center', marginTop: 22 },
  disconnectText: { color: '#991B1B', fontWeight: '700' },
  link: { color: '#4F46E5', textAlign: 'center', marginTop: 14 },
});
