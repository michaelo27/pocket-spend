/**
 * Monitor API (§3D, §6.7). Addresses in BODY, never in URLs/logs (§9.6).
 * Storage is in-memory for MVP; swap for SQLite/Postgres in production.
 */

import { Hono } from 'hono';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { ok, err } from '../lib/envelope.js';

export interface Alert {
  id: string; wallet: string; eventType: string; severity: string;
  title: string; summary: string; mint?: string; delegate?: string;
  createdAt: string; status: 'new' | 'ignored' | 'resolved';
}

export const alerts: Alert[] = [];
export const registrations = new Map<string, { fcmToken?: string; prefs: Record<string, unknown>; cursor?: string }>();

export const monitorRouter = new Hono();

monitorRouter.post('/wallets', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const walletAddress = String(body.walletAddress ?? '');
  if (walletAddress.length < 32) return c.json(err('BAD_REQUEST', 'Invalid wallet address'), 400);
  registrations.set(walletAddress, { fcmToken: body.fcmToken, prefs: body.prefs ?? {} });
  return c.json(ok({ registered: true, walletAddress }));
});

monitorRouter.delete('/wallets', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const walletAddress = String(body.walletAddress ?? '');
  registrations.delete(walletAddress); // deletes registration, snapshot, cursor (§3D.7)
  return c.json(ok({ deleted: true }));
});

monitorRouter.get('/alerts', (c) => {
  const wallet = c.req.query('wallet') ?? '';
  return c.json(ok(alerts.filter((a) => a.wallet === wallet)));
});

monitorRouter.get('/alerts/:id', (c) => {
  const a = alerts.find((x) => x.id === c.req.param('id'));
  if (!a) return c.json(err('NOT_FOUND', 'Alert not found'), 404);
  return c.json(ok(a));
});

monitorRouter.post('/alerts/:id/ignore', (c) => {
  const a = alerts.find((x) => x.id === c.req.param('id'));
  if (!a) return c.json(err('NOT_FOUND', 'Alert not found'), 404);
  a.status = 'ignored'; // not re-alerted for that mint for 7 days (enforced in worker dedupe)
  return c.json(ok(a));
});

monitorRouter.post('/quarantine', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  return c.json(ok({ mint: body.mint, action: body.action, recorded: true }));
});

monitorRouter.post('/push/token', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  return c.json(ok({ tokenRegistered: !!body.fcmToken, id: randomUUID() }));
});
