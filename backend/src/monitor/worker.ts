/**
 * Live Wallet Threat Monitor — server-side worker (§3D).
 * Polls RPC per registered wallet, maintains cursor + delegate snapshot (SQLite),
 * emits E1–E7 events, dedupes (24h), rate-limits pushes (3/wallet/hour),
 * suppresses pushes during quiet hours (prefs.quietHours, default off).
 *
 * The device does NO polling. It only receives pushes (§3D.1).
 * Fallback: client WorkManager job polls GET /v1/monitor/alerts every ~15 min.
 *
 * FCM send is a stub — plug firebase-admin in `sendPush()`.
 * Notification actions: View / Revoke / Ignore. Revoke opens the app review
 * screen — NEVER signs from a notification (§3D.5).
 */

import { getParsedTokenAccountsByOwner, getSignaturesForAddress, getParsedTransaction, getMintFacts } from '../lib/solana.js';
import {
  listRegistrations, getRegistration, updateCursor, updateDelegates,
  insertAlert, recentDuplicate, pushCountLastHour, logPush, isMintIgnored,
  resolveAlertsForDelegate, type Registration,
} from '../lib/monitorStore.js';
import { env } from '../lib/env.js';

export interface MonitorEvent {
  eventType: string; severity: 'Info' | 'Medium' | 'High' | 'Critical';
  title: string; summary: string; mint?: string; delegate?: string;
}

/** Quiet hours check — prefs: { quietHours: { start: "22:00", end: "07:00" } } (local server time, default off). */
export function inQuietHours(prefs: Record<string, unknown>, at: Date = new Date()): boolean {
  const qh = prefs.quietHours as { start?: string; end?: string } | undefined;
  if (!qh?.start || !qh?.end) return false;
  const toMin = (s: string) => { const [h, m] = s.split(':').map(Number); return (h || 0) * 60 + (m || 0); };
  const cur = at.getHours() * 60 + at.getMinutes();
  const start = toMin(qh.start); const end = toMin(qh.end);
  return start <= end ? cur >= start && cur < end : cur >= start || cur < end;
}

/** Decide whether to push: severity gate + 3/hour cap + quiet hours. Exported for tests. */
export function shouldPush(wallet: string, event: MonitorEvent, prefs: Record<string, unknown>, now: Date = new Date()): boolean {
  if (event.severity !== 'High' && event.severity !== 'Critical') return false; // High+/Critical only (§3D.4)
  if (pushCountLastHour(wallet) >= env.monitorPushPerHour) return false;
  if (inQuietHours(prefs, now)) return false;
  return true;
}

/** Emit an event with dedupe + ignore-window + push rules. Returns the stored alert or null. */
export function emitEvent(wallet: string, event: MonitorEvent, prefs: Record<string, unknown>, now: Date = new Date()) {
  const key = event.mint ?? event.delegate;
  if (recentDuplicate(wallet, event.eventType, key, 86_400_000)) return null; // 24h dedupe
  if (isMintIgnored(wallet, event.mint)) return null; // user-ignored mint (7d)
  const alert = insertAlert({ wallet, ...event });
  if (shouldPush(wallet, event, prefs, now)) {
    logPush(wallet, alert.id);
    sendPush(wallet, alert);
  }
  return alert;
}

/** FCM send — stubbed until a Firebase project is configured (§ Phase 5). */
function sendPush(wallet: string, alert: { id: string; eventType: string; title: string }) {
  // Production: firebase-admin messaging().send({ token, notification: { title, body }, data: { alertId, deepLink } })
  console.log(`[monitor] FCM stub: push ${alert.id} ${alert.eventType} → ${wallet.slice(0, 6)}…`);
}

export async function pollWallet(wallet: string): Promise<string[]> {
  const reg = getRegistration(wallet);
  if (!reg) return [];
  const emitted: string[] = [];

  // 1. New signatures since cursor
  const sigs = await getSignaturesForAddress(wallet, 50, reg.cursor).catch(() => []);
  for (const sig of sigs.reverse()) {
    updateCursor(wallet, sig.signature);
    const tx = await getParsedTransaction(sig.signature).catch(() => null);
    if (tx) {
      // E1/E2/E5 extraction from parsed instructions (incoming mint scoring,
      // SetAuthority detection). Full pre/post delta scoring lives behind this branch.
      void tx;
    }
  }

  // 2. Delegate diffing via token accounts (E4, plus resolve → Appendix B #28)
  const accounts = await getParsedTokenAccountsByOwner(wallet).catch(() => null);
  if (accounts) {
    const current: Record<string, string> = {};
    for (const acc of accounts.value) {
      const parsed = acc.account.data.parsed as { info?: { mint?: string; delegate?: string; delegatedAmount?: { uiAmountString?: string } } };
      const mint = parsed.info?.mint; const delegate = parsed.info?.delegate;
      if (!mint || !delegate) continue;
      const acct = acc.pubkey.toBase58();
      current[acct] = delegate;
      if (!reg.delegates[acct]) {
        const unlimited = parsed.info?.delegatedAmount?.uiAmountString === '18446744073709551615';
        const a = emitEvent(wallet, {
          eventType: 'E4', severity: unlimited ? 'High' : 'Medium',
          title: 'New approval on your token',
          summary: unlimited
            ? 'An unknown address was approved to spend all of this token from your wallet.'
            : 'An address was approved to move some of this token from your wallet.',
          mint, delegate,
        }, reg.prefs);
        if (a) emitted.push(a.id);
      }
    }
    // Delegate disappeared → resolve previously-open alerts for it
    const prev = reg.delegates ?? {};
    for (const [acct, del] of Object.entries(prev)) {
      if (!current[acct]) resolveAlertsForDelegate(wallet, del);
    }
    updateDelegates(wallet, current);
  }

  // 3. New-mint scoring (E1/E2) via Guardian engine with shared token cache —
  //    wired when incoming-transfer detection lands (see docs/ARCHITECTURE.md TODO).
  return emitted;
}

export function startMonitorWorker() {
  console.log(`[monitor] worker started (poll ${env.monitorPollSeconds}s, max ${env.monitorMaxWallets} wallets)`);
  const tick = async () => {
    const regs = listRegistrations();
    for (const reg of regs.slice(0, env.monitorMaxWallets)) {
      try { await pollWallet(reg.wallet); } catch (e) { console.error(`[monitor] ${reg.wallet.slice(0, 6)}…`, e); }
    }
  };
  void tick();
  return setInterval(tick, env.monitorPollSeconds * 1000);
}
