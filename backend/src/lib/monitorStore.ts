/**
 * Shared Monitor persistence (SQLite) — used by both the API routes and the worker (§6.5).
 * Privacy: stores public addresses + FCM token only, opt-in, deleted on unregister (§3D.7).
 */

import { randomUUID } from 'node:crypto';
import { db } from './db.js';

export interface Alert {
  id: string; wallet: string; eventType: string; severity: string;
  title: string; summary: string; mint?: string; delegate?: string;
  createdAt: string; status: 'new' | 'ignored' | 'resolved';
}

export interface Registration {
  wallet: string; fcmToken?: string; prefs: Record<string, unknown>;
  cursor?: string; delegates: Record<string, string>; createdAt: string;
}

const now = () => Date.now();

export function registerWallet(wallet: string, fcmToken: string | undefined, prefs: Record<string, unknown>) {
  db.prepare(`INSERT INTO registrations (wallet, fcm_token, prefs_json, created_at)
              VALUES (?,?,?,?)
              ON CONFLICT(wallet) DO UPDATE SET
                fcm_token = excluded.fcm_token,
                prefs_json = excluded.prefs_json`)
    .run(wallet, fcmToken ?? null, JSON.stringify(prefs ?? {}), now());
}

/** Unregister = monitoring off: deletes registration, cursor, snapshot, push log.
 *  Alert history is RETAINED (deleted only on explicit request, §3D.7). */
export function unregisterWallet(wallet: string) {
  db.prepare('DELETE FROM registrations WHERE wallet = ?').run(wallet);
  db.prepare('DELETE FROM push_log WHERE wallet = ?').run(wallet);
}

/** Explicit history deletion (§3D.7 — "alert history is deleted on request"). */
export function deleteAlertHistory(wallet: string) {
  db.prepare('DELETE FROM alerts WHERE wallet = ?').run(wallet);
  db.prepare('DELETE FROM ignored_mints WHERE wallet = ?').run(wallet);
}

export function listRegistrations(): Registration[] {
  const rows = db.prepare('SELECT * FROM registrations').all() as Array<{ wallet: string; fcm_token: string | null; prefs_json: string; cursor: string | null; delegates_json: string; created_at: number }>;
  return rows.map((r) => ({
    wallet: r.wallet, fcmToken: r.fcm_token ?? undefined, prefs: JSON.parse(r.prefs_json || '{}'),
    cursor: r.cursor ?? undefined, delegates: JSON.parse(r.delegates_json || '{}'),
    createdAt: new Date(r.created_at).toISOString(),
  }));
}

export function getRegistration(wallet: string): Registration | undefined {
  const r = db.prepare('SELECT * FROM registrations WHERE wallet = ?').get(wallet) as
    | { wallet: string; fcm_token: string | null; prefs_json: string; cursor: string | null; delegates_json: string; created_at: number }
    | undefined;
  if (!r) return undefined;
  return { wallet: r.wallet, fcmToken: r.fcm_token ?? undefined, prefs: JSON.parse(r.prefs_json || '{}'), cursor: r.cursor ?? undefined, delegates: JSON.parse(r.delegates_json || '{}'), createdAt: new Date(r.created_at).toISOString() };
}

export function updateCursor(wallet: string, cursor: string) {
  db.prepare('UPDATE registrations SET cursor = ? WHERE wallet = ?').run(cursor, wallet);
}

export function updateDelegates(wallet: string, delegates: Record<string, string>) {
  db.prepare('UPDATE registrations SET delegates_json = ? WHERE wallet = ?').run(JSON.stringify(delegates), wallet);
}

export function insertAlert(a: Omit<Alert, 'id' | 'createdAt' | 'status'> & { id?: string }): Alert {
  const id = a.id ?? `al_${randomUUID().slice(0, 8)}${now().toString(36)}`;
  db.prepare('INSERT INTO alerts (id, wallet, event_type, severity, title, summary, mint, delegate, created_at, status) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .run(id, a.wallet, a.eventType, a.severity, a.title, a.summary, a.mint ?? null, a.delegate ?? null, now(), 'new');
  return { ...a, id, createdAt: new Date(now()).toISOString(), status: 'new' };
}

export function listAlerts(wallet: string): Alert[] {
  const rows = db.prepare('SELECT * FROM alerts WHERE wallet = ? ORDER BY created_at DESC').all(wallet) as Array<Record<string, unknown>>;
  return rows.map(rowToAlert);
}

export function getAlert(id: string): Alert | undefined {
  const r = db.prepare('SELECT * FROM alerts WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  return r ? rowToAlert(r) : undefined;
}

export function setAlertStatus(id: string, status: Alert['status']) {
  db.prepare('UPDATE alerts SET status = ? WHERE id = ?').run(status, id);
}

export function resolveAlertsForDelegate(wallet: string, delegate: string) {
  db.prepare(`UPDATE alerts SET status = 'resolved' WHERE wallet = ? AND delegate = ? AND status = 'new'`).run(wallet, delegate);
}

/** 24h dedupe: same wallet + eventType + mint/delegate within window → duplicate. */
export function recentDuplicate(wallet: string, eventType: string, key: string | undefined, windowMs = 86_400_000): boolean {
  const since = now() - windowMs;
  const row = db.prepare(
    `SELECT 1 FROM alerts WHERE wallet = ? AND event_type = ? AND (mint = ? OR delegate = ?) AND created_at > ? LIMIT 1`
  ).get(wallet, eventType, key ?? '', key ?? '', since) as { 1?: number } | undefined;
  return !!row;
}

export function pushCountLastHour(wallet: string): number {
  const since = now() - 3_600_000;
  const row = db.prepare('SELECT COUNT(*) AS n FROM push_log WHERE wallet = ? AND sent_at > ?').get(wallet, since) as { n: number };
  return row.n;
}

export function logPush(wallet: string, alertId: string) {
  db.prepare('INSERT INTO push_log (wallet, alert_id, sent_at) VALUES (?,?,?)').run(wallet, alertId, now());
}

export function ignoreMint(wallet: string, mint: string, days = 7) {
  db.prepare('INSERT INTO ignored_mints (wallet, mint, until) VALUES (?,?,?) ON CONFLICT(wallet, mint) DO UPDATE SET until = excluded.until')
    .run(wallet, mint, now() + days * 86_400_000);
}

export function isMintIgnored(wallet: string, mint: string | undefined): boolean {
  if (!mint) return false;
  const row = db.prepare('SELECT until FROM ignored_mints WHERE wallet = ? AND mint = ?').get(wallet, mint) as { until: number } | undefined;
  return !!row && row.until > now();
}

function rowToAlert(r: Record<string, unknown>): Alert {
  return {
    id: String(r.id), wallet: String(r.wallet), eventType: String(r.event_type),
    severity: String(r.severity), title: String(r.title), summary: String(r.summary),
    mint: (r.mint as string) ?? undefined, delegate: (r.delegate as string) ?? undefined,
    createdAt: new Date(Number(r.created_at)).toISOString(),
    status: r.status as Alert['status'],
  };
}
