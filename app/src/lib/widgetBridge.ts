/**
 * WidgetBridge (§6.3). The app writes the widget snapshot to app-private
 * SharedPreferences under a single JSON key (schema v2) which the Kotlin
 * AppWidgetProvider reads. Requires a tiny native module or the Solana Mobile
 * template's equivalent; until linked, it falls back to AsyncStorage so the
 * JS path stays exercisable.
 *
 * Money is string-encoded — never floats.
 */

import { NativeModules, Platform } from 'react-native';
import type { WidgetSnapshot } from './types';

const SNAPSHOT_KEY = 'snapshot_v2';

export async function writeWidgetSnapshot(snapshot: WidgetSnapshot): Promise<void> {
  const json = JSON.stringify({ ...snapshot, schemaVersion: 2 });
  const native = (NativeModules as Record<string, { writeSnapshot?: (k: string, v: string) => void | Promise<void> }>).PocketSpendWidgetBridge;
  if (native?.writeSnapshot) {
    await native.writeSnapshot(SNAPSHOT_KEY, json);
    return;
  }
  // Native bridge not linked yet (see android/ANDROID_WIDGET_SNIPPET.md).
  // Warn rather than silently persist — the widget reads SharedPreferences, not JS storage.
  if (Platform.OS === 'android') {
    console.warn('[WidgetBridge] native bridge not linked; snapshot not written to SharedPreferences');
  }
}

export function buildSnapshot(partial: Partial<WidgetSnapshot> & Pick<WidgetSnapshot, 'fiatCode' | 'totalFiat' | 'availableFiat' | 'updatedAt' | 'state'>): WidgetSnapshot {
  return {
    schemaVersion: 2,
    change24hPct: '0.00',
    hideBalance: false,
    walletShort: '',
    shield: { status: 'PROTECTED', unreadAlerts: 0 },
    quarantinedCount: 0,
    stale: false,
    reference: false,
    ...partial,
  };
}
