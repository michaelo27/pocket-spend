/**
 * Critical override (§3C.5). Blocked by default. Override requires:
 *  - typing exactly "I UNDERSTAND THE RISK"
 *  - a 10-second hold-to-confirm
 * Logged as OVERRIDE_CRITICAL (see SigningGateway audit log).
 */

import { useState } from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';
import { HoldToConfirm } from './HoldToConfirm';

const PHRASE = 'I UNDERSTAND THE RISK';

export function CriticalOverride({ onOverride }: { onOverride: () => void }) {
  const [typed, setTyped] = useState('');
  const ok = typed.trim().toUpperCase() === PHRASE;
  return (
    <View style={styles.box}>
      <Text style={styles.title}>Blocked by the Guardian</Text>
      <Text style={styles.body}>This transaction shows strong indicators of fraud or an unsafe approval. Pocket Spend is not signing it by default. Choose a safer option or cancel.</Text>
      <Text style={styles.advanced}>Advanced: to override, type "{PHRASE}" below, then hold 10 seconds. This is logged as OVERRIDE_CRITICAL.</Text>
      <TextInput
        style={styles.input}
        value={typed}
        onChangeText={setTyped}
        autoCapitalize="characters"
        placeholder={PHRASE}
        placeholderTextColor="#7f1d1d"
        accessibilityLabel="Type the override phrase"
      />
      {ok && <HoldToConfirm label="Hold 10 seconds to override" seconds={10} color="#ef4444" onConfirm={onOverride} />}
      {!ok && <Text style={styles.hint}>Override locked until the phrase matches exactly.</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { backgroundColor: '#450a0a', borderRadius: 14, padding: 16, marginTop: 12, borderWidth: 1.5, borderColor: '#ef4444' },
  title: { color: '#fecaca', fontWeight: '800', fontSize: 17 },
  body: { color: '#fecaca', marginTop: 6, fontSize: 14 },
  advanced: { color: '#fca5a5', marginTop: 10, fontSize: 12 },
  input: { backgroundColor: '#1f0a0a', color: '#fecaca', borderRadius: 10, padding: 12, marginTop: 8, fontSize: 15 },
  hint: { color: '#fca5a5', fontSize: 11, marginTop: 6 },
});
