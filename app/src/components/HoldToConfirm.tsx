/**
 * Hold-to-confirm for High band (§3C.5). 3-second continuous hold with
 * accessible alternative (double-tap to arm, then tap again to confirm).
 */

import { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Animated } from 'react-native';

export function HoldToConfirm({ label, seconds = 3, onConfirm, color = '#f97316' }: {
  label: string; seconds?: number; onConfirm: () => void; color?: string;
}) {
  const [armed, setArmed] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);

  const start = () => {
    if (armed) { // accessible path: second activation confirms
      onConfirm(); setArmed(false); progress.setValue(0); return;
    }
    const started = Date.now();
    timer.current = setInterval(() => {
      const p = (Date.now() - started) / (seconds * 1000);
      if (p >= 1) {
        if (timer.current) clearInterval(timer.current);
        progress.setValue(1); onConfirm(); progress.setValue(0);
      } else progress.setValue(p);
    }, 50);
  };
  const cancel = () => {
    if (timer.current) clearInterval(timer.current);
    progress.stopAnimation(); progress.setValue(0);
  };

  const width = progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });

  return (
    <View>
      <Pressable
        style={[styles.btn, { borderColor: color }]}
        onPressIn={start}
        onPressOut={cancel}
        onLongPress={() => undefined}
        accessibilityRole="button"
        accessibilityLabel={`${label}. Hold for ${seconds} seconds, or double-tap then tap again.`}
        accessibilityHint={armed ? 'Activate again to confirm' : 'Hold to fill the bar'}
        onAccessibilityTap={() => setArmed(true)}
      >
        <View style={styles.fillWrap}>
          <Animated.View style={[styles.fill, { width, backgroundColor: color }]} />
          <Text style={styles.text}>{armed ? 'Tap again to confirm' : label}</Text>
        </View>
      </Pressable>
      <Pressable onPress={() => setArmed((v) => !v)} accessibilityRole="button" accessibilityLabel="Toggle double-tap confirm">
        <Text style={styles.alt}>Trouble holding? Use double-tap confirm</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  btn: { borderWidth: 2, borderRadius: 14, overflow: 'hidden', marginVertical: 8, minHeight: 52, justifyContent: 'center' },
  fillWrap: { paddingVertical: 14, paddingHorizontal: 16, justifyContent: 'center' },
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0.35 },
  text: { color: '#f9fafb', fontWeight: '800', textAlign: 'center', fontSize: 16 },
  alt: { color: '#9ca3af', fontSize: 12, textAlign: 'center', marginBottom: 8 },
});
