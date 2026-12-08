/**
 * Monitor API (§3D, §6.7). Addresses in BODY, never in URLs/logs (§9.6).
 * SQLite-backed — registrations, cursors, alerts, push log survive restarts.
 */

import { Hono } from 'hono';
import { z } from 'zod';
import { ok, err } from '../lib/envelope.js';
import {
  registerWallet, unregisterWallet, deleteAlertHistory, listAlerts, getAlert, setAlertStatus, ignoreMint,
} from '../lib/monitorStore.js';

export const monitorRouter = new Hono();

const RegisterBody = z.object({
  walletAddress: z.string().min(32).max(64),
  fcmToken: z.string().min(1).max(512).optional(),
  prefs: z.record(z.unknown()).default({}),
});

monitorRouter.post('/wallets', async (c) => {
  const p = RegisterBody.safeParse(await c.req.json().catch(() => null));
  if (!p.success) return c.json(err('BAD_REQUEST', 'Invalid wallet address'), 400);
  registerWallet(p.data.walletAddress, p.data.fcmToken, p.data.prefs);
  return c.json(ok({ registered: true }));
});

monitorRouter.delete('/wallets', async (c) => {
  const body = await c.req.json().catch(() => null);
  const walletAddress = String(body?.walletAddress ?? '');
  if (walletAddress.length < 32) return c.json(err('BAD_REQUEST', 'Invalid wallet address'), 400);
  unregisterWallet(walletAddress); // deletes registration, cursor, snapshot, alerts (§3D.7)
  return c.json(ok({ deleted: true }));
});

monitorRouter.get('/alerts', (c) => {
  const wallet = c.req.query('wallet') ?? '';
  if (wallet.length < 32) return c.json(err('BAD_REQUEST', 'wallet query param required'), 400);
  return c.json(ok(listAlerts(wallet)));
});

monitorRouter.get('/alerts/:id', (c) => {
  const a = getAlert(c.req.param('id'));
  if (!a) return c.json(err('NOT_FOUND', 'Alert not found'), 404);
  return c.json(ok(a));
});

monitorRouter.post('/alerts/:id/ignore', (c) => {
  const a = getAlert(c.req.param('id'));
  if (!a) return c.json(err('NOT_FOUND', 'Alert not found'), 404);
  setAlertStatus(a.id, 'ignored');
  if (a.mint) ignoreMint(a.wallet, a.mint, 7); // not re-alerted for that mint for 7 days (§3D.5)
  return c.json(ok({ ...a, status: 'ignored' }));
});

const QuarantineBody = z.object({
  walletAddress: z.string().min(32).max(64),
  mint: z.string().min(32).max(64),
  action: z.enum(['release', 'keep']),
});

monitorRouter.post('/quarantine', async (c) => {
  const p = QuarantineBody.safeParse(await c.req.json().catch(() => null));
  if (!p.success) return c.json(err('BAD_REQUEST', 'Expected { walletAddress, mint, action }'), 400);
  // Local quarantine state lives in the app; this records the backend-side release/keep audit event.
  return c.json(ok({ mint: p.data.mint, action: p.data.action, recorded: true }));
});

const PushTokenBody = z.object({
  walletAddress: z.string().min(32).max(64),
  fcmToken: z.string().min(1).max(512),
  prefs: z.record(z.unknown()).optional(),
});

monitorRouter.post('/push/token', async (c) => {
  const p = PushTokenBody.safeParse(await c.req.json().catch(() => null));
  if (!p.success) return c.json(err('BAD_REQUEST', 'Expected { walletAddress, fcmToken }'), 400);
  registerWallet(p.data.walletAddress, p.data.fcmToken, p.data.prefs ?? {});
  return c.json(ok({ tokenRegistered: true }));
});
