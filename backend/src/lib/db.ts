/**
 * SQLite storage (§6.2). Single process shares this connection —
 * API and Monitor worker both use it.
 *
 * DATABASE_URL formats:
 *   sqlite://./data/pocketspend.db   (default path ./data/pocketspend.db)
 *   sqlite://:memory:                (tests / ephemeral)
 *
 * Never stores: private keys, seeds, balances paired with device identifiers.
 * Alerts/registrations hold PUBLIC wallet addresses only (opted in, §3D.7).
 */

import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

type BetterSqlite3Database = InstanceType<typeof Database>;

function resolvePath(): string {
  const raw = process.env.DATABASE_URL || 'sqlite://./data/pocketspend.db';
  if (raw.includes(':memory:')) return ':memory:';
  return raw.replace(/^sqlite:\/\//, '');
}

const dbPath = resolvePath();
if (dbPath !== ':memory:') mkdirSync(dirname(dbPath), { recursive: true });

export const db: BetterSqlite3Database = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS requests (
  id TEXT PRIMARY KEY,
  nonce TEXT NOT NULL,
  fiat TEXT NOT NULL,
  amount TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  recipient_wallet TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'CREATED',
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  signature TEXT
);
CREATE INDEX IF NOT EXISTS idx_requests_status ON requests(status);

CREATE TABLE IF NOT EXISTS quotes (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL REFERENCES requests(id),
  token_mint TEXT NOT NULL,
  decimals INTEGER NOT NULL,
  amount_base_units TEXT NOT NULL,
  rate_json TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_quotes_request ON quotes(request_id);

CREATE TABLE IF NOT EXISTS alerts (
  id TEXT PRIMARY KEY,
  wallet TEXT NOT NULL,
  event_type TEXT NOT NULL,
  severity TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  mint TEXT,
  delegate TEXT,
  created_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'new'
);
CREATE INDEX IF NOT EXISTS idx_alerts_wallet ON alerts(wallet);
CREATE INDEX IF NOT EXISTS idx_alerts_dedupe ON alerts(wallet, event_type, mint, delegate, created_at);

CREATE TABLE IF NOT EXISTS registrations (
  wallet TEXT PRIMARY KEY,
  fcm_token TEXT,
  prefs_json TEXT NOT NULL DEFAULT '{}',
  cursor TEXT,
  delegates_json TEXT NOT NULL DEFAULT '{}',
  snapshot_json TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS push_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  wallet TEXT NOT NULL,
  alert_id TEXT NOT NULL,
  sent_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_push_log_wallet ON push_log(wallet, sent_at);

CREATE TABLE IF NOT EXISTS ignored_mints (
  wallet TEXT NOT NULL,
  mint TEXT NOT NULL,
  until INTEGER NOT NULL,
  PRIMARY KEY (wallet, mint)
);

CREATE TABLE IF NOT EXISTS history (
  id TEXT PRIMARY KEY,
  wallet TEXT NOT NULL,
  direction TEXT NOT NULL,
  fiat TEXT,
  fiat_amount TEXT,
  token_mint TEXT,
  token_symbol TEXT,
  token_amount TEXT,
  signature TEXT,
  assessment_id TEXT,
  explorer_url TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_history_wallet ON history(wallet, created_at DESC);
`);

export function wipeAll() {
  for (const t of ['quotes', 'requests', 'alerts', 'registrations', 'push_log', 'ignored_mints', 'history']) {
    db.prepare(`DELETE FROM ${t}`).run();
  }
}
