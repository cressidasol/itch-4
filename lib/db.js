import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export function openDb(file = process.env.DB_FILE || 'data/ledgerline.db') {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      pass_hash TEXT NOT NULL,
      business TEXT NOT NULL DEFAULT '',
      tax_id TEXT NOT NULL DEFAULT '',          -- GSTIN / VAT / EIN
      address TEXT NOT NULL DEFAULT '',
      state TEXT NOT NULL DEFAULT '',           -- for GST place of supply
      currency TEXT NOT NULL DEFAULT 'INR',
      tax_rate REAL NOT NULL DEFAULT 18,
      tax_label TEXT NOT NULL DEFAULT 'GST',
      brand TEXT NOT NULL DEFAULT '#ff5a36',
      from_email TEXT NOT NULL DEFAULT '',
      public_id TEXT UNIQUE NOT NULL,
      api_key TEXT UNIQUE NOT NULL,
      webhook_secret TEXT NOT NULL,
      secrets TEXT NOT NULL DEFAULT '',          -- encrypted JSON of gateway keys
      dunning TEXT NOT NULL DEFAULT '[1,7,14]',  -- days after due date
      next_number INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS clients (
      id INTEGER PRIMARY KEY,
      account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      tax_id TEXT NOT NULL DEFAULT '',
      state TEXT NOT NULL DEFAULT '',
      portal_token TEXT UNIQUE NOT NULL
    );
    CREATE INDEX IF NOT EXISTS clients_acct ON clients(account_id, email);
    CREATE TABLE IF NOT EXISTS invoices (
      id INTEGER PRIMARY KEY,
      account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      client_id INTEGER NOT NULL REFERENCES clients(id),
      number TEXT NOT NULL,
      issue_date TEXT NOT NULL,
      due_date TEXT NOT NULL,
      currency TEXT NOT NULL,
      items TEXT NOT NULL,                       -- JSON [{description, hsn, qty, unit_price}] minor units
      subtotal INTEGER NOT NULL,
      tax INTEGER NOT NULL,
      total INTEGER NOT NULL,
      paid INTEGER NOT NULL DEFAULT 0,
      written_off INTEGER NOT NULL DEFAULT 0,    -- TDS / fees accepted as settled
      status TEXT NOT NULL DEFAULT 'open',       -- open | partial | paid | void
      source TEXT NOT NULL DEFAULT 'manual',
      external_id TEXT,
      pay_token TEXT UNIQUE NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      dunning_step INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(account_id, number),
      UNIQUE(account_id, external_id)
    );
    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY,
      account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      invoice_id INTEGER NOT NULL REFERENCES invoices(id),
      amount INTEGER NOT NULL,
      adjustment INTEGER NOT NULL DEFAULT 0,
      adjustment_type TEXT,
      date TEXT NOT NULL,
      channel TEXT NOT NULL,                     -- gateway | bank | manual
      reference TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS bank_lines (
      id INTEGER PRIMARY KEY,
      account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      amount INTEGER NOT NULL,
      narration TEXT NOT NULL,
      fingerprint TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'unmatched',  -- matched | suggested | unmatched | ignored
      match TEXT,
      source TEXT NOT NULL DEFAULT 'upload',
      UNIQUE(account_id, fingerprint)
    );
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY,
      account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      data TEXT NOT NULL DEFAULT '{}',
      at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS outbox (
      id INTEGER PRIMARY KEY,
      account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      to_addr TEXT NOT NULL,
      subject TEXT NOT NULL,
      body TEXT NOT NULL,
      kind TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'queued',
      error TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  return db;
}
