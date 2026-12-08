/**
 * Monitor store + push rules — Appendix C (unit, in-memory SQLite).
 */

import './setup.js';
import { describe, it, expect, beforeEach } from 'vitest';
import {
  registerWallet, unregisterWallet, listAlerts, insertAlert, recentDuplicate,
  pushCountLastHour, logPush, ignoreMint, isMintIgnored, getRegistration,
  updateCursor, resolveAlertsForDelegate, deleteAlertHistory,
} from '../src/lib/monitorStore.js';
import { inQuietHours, shouldPush } from '../src/monitor/worker.js';
import { wipeAll, db } from '../src/lib/db.js';

const W = 'WalletTest1111111111111111111111111111111';

beforeEach(() => wipeAll());

describe('registrations', () => {
  it('register → get → unregister removes cursor/snapshot but keeps nothing needed', () => {
    registerWallet(W, 'fcm_x', { quietHours: { start: '22:00', end: '07:00' } });
    expect(getRegistration(W)?.fcmToken).toBe('fcm_x');
    updateCursor(W, 'sig_abc');
    expect(getRegistration(W)?.cursor).toBe('sig_abc');
    unregisterWallet(W);
    expect(getRegistration(W)).toBeUndefined();
  });

  it('deleteAlertHistory wipes alerts and ignore rules', () => {
    registerWallet(W, 'fcm_x', {});
    ignoreMint(W, 'MintA', 7);
    insertAlert({ wallet: W, eventType: 'E4', severity: 'High', title: 't', summary: 's', mint: 'MintA' });
    deleteAlertHistory(W);
    expect(listAlerts(W)).toHaveLength(0);
    expect(isMintIgnored(W, 'MintA')).toBe(false);
  });
});

describe('dedupe & ignore windows', () => {
  it('recentDuplicate is true within 24h for same wallet+type+key', () => {
    insertAlert({ wallet: W, eventType: 'E4', severity: 'High', title: 't', summary: 's', delegate: 'Del1' });
    expect(recentDuplicate(W, 'E4', 'Del1')).toBe(true);
    expect(recentDuplicate(W, 'E4', 'Del2')).toBe(false);
    expect(recentDuplicate(W, 'E1', 'Del1')).toBe(false);
  });

  it('ignored mint suppresses re-alerts for 7 days', () => {
    ignoreMint(W, 'MintB', 7);
    expect(isMintIgnored(W, 'MintB')).toBe(true);
    expect(isMintIgnored(W, 'MintC')).toBe(false);
  });
});

describe('push rules', () => {
  it('only High/Critical push', () => {
    registerWallet(W, 'fcm_x', {});
    expect(shouldPush(W, { eventType: 'E4', severity: 'Medium', title: 't', summary: 's' }, {})).toBe(false);
    expect(shouldPush(W, { eventType: 'E4', severity: 'High', title: 't', summary: 's' }, {})).toBe(true);
  });

  it('rate limit: 3 pushes per hour', () => {
    registerWallet(W, 'fcm_x', {});
    for (let i = 0; i < 3; i++) {
      const a = insertAlert({ wallet: W, eventType: 'E4', severity: 'High', title: 't', summary: 's', delegate: `D${i}` });
      logPush(W, a.id);
    }
    expect(pushCountLastHour(W)).toBe(3);
    expect(shouldPush(W, { eventType: 'E4', severity: 'High', title: 't', summary: 's' }, {})).toBe(false);
  });

  it('quiet hours suppress pushes but not alert creation', () => {
    const prefs = { quietHours: { start: '22:00', end: '07:00' } };
    const at = new Date('2026-12-07T23:30:00');
    expect(inQuietHours(prefs, at)).toBe(true);
    expect(inQuietHours(prefs, new Date('2026-12-07T12:00:00'))).toBe(false);
    expect(shouldPush(W, { eventType: 'E4', severity: 'High', title: 't', summary: 's' }, prefs, at)).toBe(false);
  });

  it('default (no quietHours pref) never suppresses', () => {
    expect(inQuietHours({})).toBe(false);
  });
});

describe('delegate resolution', () => {
  it('resolveAlertsForDelegate marks open alerts resolved', () => {
    registerWallet(W, 'fcm_x', {});
    const a = insertAlert({ wallet: W, eventType: 'E4', severity: 'High', title: 't', summary: 's', delegate: 'DelX' });
    resolveAlertsForDelegate(W, 'DelX');
    const row = db.prepare('SELECT status FROM alerts WHERE id = ?').get(a.id) as { status: string };
    expect(row.status).toBe('resolved');
  });
});
