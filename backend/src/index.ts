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

// Landing page (hackathon judges): self-contained, no external assets.
const landingHtml = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Pocket Spend — Your crypto spending balance, protected.</title>
<meta name="description" content="Fiat-first Solana Mobile wallet with a CoinGecko-powered risk Guardian. Payments verified on-chain. Live on devnet." />
<style>
  :root { --indigo:#4F46E5; --ink:#111827; --sub:#6B7280; --soft:#EEF0FF; }
  * { box-sizing: border-box; }
  body { margin:0; font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; background:#F5F6FC; color:var(--ink); }
  .wrap { max-width: 880px; margin: 0 auto; padding: 28px 20px 48px; }
  header { display:flex; align-items:center; gap:14px; }
  .mark { width:52px; height:52px; border-radius:14px; background:var(--indigo); color:#fff; font-weight:900; display:flex; align-items:center; justify-content:center; font-size:19px; letter-spacing:.5px; }
  h1 { font-size: 30px; letter-spacing:-.6px; margin: 0; }
  .tag { color: var(--sub); margin: 6px 0 0; font-size: 15px; }
  .pill { display:inline-block; background:#FEF3C7; color:#92400E; font-weight:800; font-size:11px; border-radius:999px; padding:3px 10px; letter-spacing:.9px; margin-left:8px; vertical-align:middle; }
  .hero { background: linear-gradient(135deg,#4F46E5,#7C3AED); border-radius:22px; color:#fff; padding:30px 26px; margin:26px 0; box-shadow: 0 18px 44px rgba(79,70,229,.35); }
  .hero h2 { margin:0 0 10px; font-size: 25px; letter-spacing:-.4px; }
  .hero p { margin:0; color:#E5E7FF; line-height:1.55; font-size:15px; }
  .cta { display:inline-block; margin-top:16px; background:#fff; color:var(--indigo); font-weight:800; border-radius:14px; padding:12px 20px; text-decoration:none; font-size:14px; }
  .grid { display:grid; grid-template-columns: repeat(auto-fit,minmax(240px,1fr)); gap:14px; }
  .card { background:#fff; border:1px solid #E7E8F3; border-radius:18px; padding:18px; }
  .card h3 { margin:0 0 6px; font-size:16px; }
  .card p { margin:0; color:var(--sub); font-size:13px; line-height:1.5; }
  .kpi { background:var(--soft); border-radius:18px; padding:16px 18px; margin:22px 0; font-size:13px; color:#3730A3; line-height:1.7; }
  .kpi code { background:#fff; border:1px solid #E0E2F6; border-radius:6px; padding:1px 6px; font-size:12px; }
  footer { color:#9CA3AF; font-size:11px; line-height:1.7; border-top:1px solid #E7E8F3; padding-top:16px; margin-top:26px; }
  a { color: var(--indigo); font-weight:700; }
</style>
</head>
<body>
<div class="wrap">
  <header><div class="mark">PS</div><div><h1>Pocket Spend<span class="pill">DEVNET</span></h1><p class="tag">Your crypto spending balance, protected.</p></div></header>
  <section class="hero"><h2>Pay with confidence.</h2><p>Fiat-first Solana Mobile wallet: a pre-sign Guardian that scores every transaction with CoinGecko market data, payments verified on-chain before the app says “paid”, and your own CoinGecko watchlist in your pocket.</p><a class="cta" href="https://github.com/michaelo27/pocket-spend">Get the code &amp; APK →</a></section>
  <div class="grid">
    <div class="card"><h3>CoinGecko Guardian</h3><p>Every token Pocket Spend touches is screened — price, liquidity (GeckoTerminal), pools, age, impersonation. Missing data raises the band, never lowers it. Fail-safe by design.</p></div>
    <div class="card"><h3>Verified on-chain</h3><p>Payments settle through Mobile Wallet Adapter signing; the backend re-checks recipient delta and memo binding before showing success. Demo tx 55yr5dQmXeAYVKcJ… (devnet).</p></div>
    <div class="card"><h3>Markets, your list</h3><p>User-curated CoinGecko watchlist: live price, 24h/7d change, market cap, volume + trending Solana pools. 30s refresh. Persisted on-device.</p></div>
    <div class="card"><h3>Privacy first</h3><p>Balances hidden by default, in-store ready. Copyable full address. No signature is ever requested from a notification.</p></div>
  </div>
  <div class="kpi"><strong>Live now (production):</strong> this site is served by the same backend the app talks to.<br/><code>GET /v1/health</code> · <code>GET /v1/prices?ids=solana&amp;vs=usd</code> · <code>GET /v1/markets</code> · <code>GET /v1/risk/token (POST)</code><br/>Market data by CoinGecko (incl. onchain data via GeckoTerminal) · Analyst tier · key never leaves the server.</div>
  <footer>Pocket Spend · Built for the Solana Seeker (Samsung/Android) · Devnet build — no real funds at risk.<br/>Security checks are automated heuristics, not a security audit, not financial advice. Always verify before you sign.<br/>Source: <a href="https://github.com/michaelo27/pocket-spend">github.com/michaelo27/pocket-spend</a></footer>
</div>
</body>
</html>`;

app.get('/', (c) => c.html(landingHtml));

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


// Installable APK for hackathon judges: streamed from disk, never loaded fully into memory.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { Readable } from 'node:stream';

app.get('/downloads/pocket-spend-devnet.apk', (c) => {
  const path = process.env.APK_DOWNLOAD_PATH ?? `${process.cwd()}/downloads/pocket-spend-devnet.apk`;
  if (!existsSync(path)) return c.json({ error: { code: 'NOT_FOUND', message: 'APK not uploaded yet' } }, 404);
  const size = statSync(path).size;
  const stream = Readable.toWeb(createReadStream(path)) as unknown as ReadableStream;
  return new Response(stream, {
    headers: {
      'content-type': 'application/vnd.android.package-archive',
      'content-disposition': 'attachment; filename="pocket-spend-devnet.apk"',
      'content-length': String(size),
      'cache-control': 'public, max-age=300',
    },
  });
});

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
