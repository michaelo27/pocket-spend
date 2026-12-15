/**
 * Pocket Spend backend — API gateway (§6.2).
 * CoinGecko adapter + Guardian engine + Request service + Monitor worker.
 * Cloudflare Worker (Hono) or Fastify on Railway; Monitor runs separately
 * (Workers are not suited to long polling loops).
 */

import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { cors } from 'hono/cors';
import { env } from './lib/env.js';
import { pricesRouter } from './routes/prices.js';
import { marketsRouter } from './routes/markets.js';
import { valuationRouter } from './routes/valuation.js';
import { riskRouter } from './routes/risk.js';
import { requestsRouter } from './routes/requests.js';
import { monitorRouter } from './routes/monitor.js';
import { activityRouter } from './routes/activity.js';
import { startMonitorWorker } from './monitor/worker.js';

const app = new Hono();
app.use('*', cors());

// Simple per-IP rate limit (MVP). Per-install tokens in production (§9.3).
const hits = new Map<string, number[]>();
app.use('/v1/*', async (c, next) => {
  const ip = c.req.header('x-forwarded-for') ?? 'local';
  const now = Date.now();
  const arr = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  if (arr.length >= env.rateLimitPerInstallPerMin) {
    return c.json({ error: { code: 'RATE_LIMITED', message: 'Too many requests', retryAfterSec: 60 } }, 429);
  }
  arr.push(now);
  hits.set(ip, arr);
  await next();
});

app.route('/v1', pricesRouter);
app.route('/v1', marketsRouter);
app.route('/v1/portfolio', valuationRouter);
app.route('/v1/risk', riskRouter);
app.route('/v1/requests', requestsRouter);
app.route('/v1/monitor', monitorRouter);
app.route('/v1/push', monitorRouter);
app.route('/v1/wallets', activityRouter);

app.notFound((c) => c.json({ error: { code: 'NOT_FOUND', message: 'Not found' } }, 404));

if (process.env.NODE_ENV !== 'test') {
  startMonitorWorker();
  // alwaysdata (and most PaaS panels) hand us the exact listen address via the
  // IP env var and a port via PORT. Fall back to 0.0.0.0 for local dev.
  const hostname = process.env.IP || '0.0.0.0';
  serve({ fetch: app.fetch, port: env.port, hostname }, () => {
    console.log(`Pocket Spend backend on http://${hostname}:${env.port} (cluster=${env.solanaCluster}, fixture=${env.demoFixtureMode})`);
  });
}

export default app;
