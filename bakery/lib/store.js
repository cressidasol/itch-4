// SQLite store for the bakery: menu items, orders, gift tokens, admin sessions. Money is integer pence.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomBytes, randomInt } from 'node:crypto';
import { SEED } from './seed.js';

export const CATS = [
  { id: 'cupcakes', name: 'Cupcakes' },
  { id: 'cakes', name: 'Whole cakes' },
  { id: 'cookies', name: 'Cookies & bakes' },
  { id: 'bread', name: 'Bread & pastry' },
];
export const SLOTS = ['8–10am', '10am–12pm', '12–2pm', '2–4pm'];
export const DESIGNS = ['party', 'cupcakes', 'croissants'];
export const STATUSES = ['new', 'confirmed', 'ready', 'collected', 'rejected'];
const NEXT = { new: ['confirmed', 'rejected'], confirmed: ['ready', 'rejected'], ready: ['collected', 'rejected'], collected: [], rejected: [] };

export class Bad extends Error {} // user-facing validation error, becomes HTTP 400

const str = (v, max, field, required = true) => {
  const s = String(v ?? '').trim();
  if (required && !s) throw new Bad(`${field} is required`);
  if (s.length > max) throw new Bad(`${field} is too long (max ${max} characters)`);
  return s;
};
const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// Phone to WhatsApp digits (E.164 without +). Local numbers starting with 0 get the shop's country code.
export function normPhone(v, cc = process.env.COUNTRY_CODE || '44') {
  let s = String(v ?? '').trim().replace(/[\s().-]/g, '');
  if (s.startsWith('+')) s = s.slice(1);
  else if (s.startsWith('00')) s = s.slice(2);
  else if (s.startsWith('0')) s = cc + s.slice(1);
  if (!/^\d{8,15}$/.test(s)) throw new Bad('Please enter a valid WhatsApp number');
  return s;
}

// Collection date: real date, from today, within 60 days, not a closed weekday.
export function checkDate(v, now = new Date(), closed = (process.env.CLOSED_DAYS ?? '1').split(',').filter(Boolean).map(Number)) {
  const s = String(v ?? '');
  const d = new Date(s + 'T12:00:00');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || isNaN(d) || ymd(d) !== s) throw new Bad('Please pick a collection date');
  const max = new Date(now); max.setDate(max.getDate() + 60);
  if (s < ymd(now)) throw new Bad('That date has already passed');
  if (s > ymd(max)) throw new Bad('We take orders up to 60 days ahead');
  if (closed.includes(d.getDay())) throw new Bad("We're closed that day. Please pick another");
  return s;
}

const code = (len, alpha = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789') => Array.from({ length: len }, () => alpha[randomInt(alpha.length)]).join('');

export function openStore(file = process.env.DB_FILE || 'data/bakery.db') {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS items (
      id INTEGER PRIMARY KEY, cat TEXT NOT NULL, name TEXT NOT NULL, descr TEXT NOT NULL DEFAULT '',
      price_p INTEGER NOT NULL, tag TEXT NOT NULL DEFAULT '', photo TEXT NOT NULL DEFAULT '',
      in_stock INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY, no TEXT UNIQUE NOT NULL, name TEXT NOT NULL, phone TEXT NOT NULL, email TEXT NOT NULL DEFAULT '',
      date TEXT NOT NULL, slot TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '', subtotal_p INTEGER NOT NULL,
      token_code TEXT, token_p INTEGER NOT NULL DEFAULT 0, total_p INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'new',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS order_items (
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE, item_id INTEGER, name TEXT NOT NULL, price_p INTEGER NOT NULL, qty INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS tokens (
      code TEXT PRIMARY KEY, amount_p INTEGER NOT NULL, balance_p INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending',
      to_name TEXT NOT NULL, from_name TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '',
      design TEXT NOT NULL DEFAULT 'party', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, expires INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS orders_status ON orders(status, date);
  `);
  if (!db.prepare('SELECT COUNT(*) n FROM items').get().n) {
    const ins = db.prepare('INSERT INTO items (cat, name, descr, price_p, tag, photo) VALUES (?,?,?,?,?,?)');
    for (const i of SEED) ins.run(i.cat, i.name, i.desc, Math.round(i.price * 100), i.tag || '', i.photo);
  }

  const tx = (fn) => { db.exec('BEGIN IMMEDIATE'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } };
  const item = (id) => db.prepare('SELECT * FROM items WHERE id = ?').get(id);

  function itemInput(b, partial) {
    const out = {};
    if (!partial || 'name' in b) out.name = str(b.name, 60, 'Name');
    if (!partial || 'cat' in b) { if (!CATS.some((c) => c.id === b.cat)) throw new Bad('Pick a category'); out.cat = b.cat; }
    if (!partial || 'price' in b) {
      const p = Math.round(Number(b.price) * 100);
      if (!Number.isFinite(p) || p <= 0 || p > 100000) throw new Bad('Price must be between 0.01 and 1000');
      out.price_p = p;
    }
    if (!partial || 'desc' in b) out.descr = str(b.desc, 200, 'Description', false);
    if (!partial || 'tag' in b) out.tag = str(b.tag, 20, 'Tag', false);
    if (!partial || 'photo' in b) {
      out.photo = str(b.photo, 500, 'Photo', false);
      if (out.photo && !/^(https:\/\/|\/uploads\/[\w.-]+$)/.test(out.photo)) throw new Bad('Photo must be an https:// link or an upload');
    }
    if ('in_stock' in b) out.in_stock = b.in_stock ? 1 : 0;
    return out;
  }

  const orderWithItems = (o) => o && { ...o, items: db.prepare('SELECT item_id, name, price_p, qty FROM order_items WHERE order_id = ?').all(o.id) };

  return {
    db,
    // ---------- menu ----------
    menu: () => db.prepare('SELECT * FROM items ORDER BY cat, id').all(),
    addItem(b) {
      const v = itemInput(b, false);
      const r = db.prepare('INSERT INTO items (cat, name, descr, price_p, tag, photo, in_stock) VALUES (?,?,?,?,?,?,?)')
        .run(v.cat, v.name, v.descr, v.price_p, v.tag, v.photo, v.in_stock ?? 1);
      return item(r.lastInsertRowid);
    },
    updateItem(id, b) {
      if (!item(id)) throw new Bad('Item not found');
      const v = itemInput(b, true), keys = Object.keys(v);
      if (keys.length) db.prepare(`UPDATE items SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).run(...keys.map((k) => v[k]), id);
      return item(id);
    },
    deleteItem(id) { return db.prepare('DELETE FROM items WHERE id = ?').run(id).changes > 0; },

    // ---------- orders ----------
    createOrder(b, now = new Date()) {
      if (!Array.isArray(b.items) || !b.items.length) throw new Bad('Your basket is empty');
      const qty = new Map();
      for (const l of b.items.slice(0, 50)) {
        const id = Number(l?.id), q = Number(l?.qty);
        if (!Number.isInteger(id) || !Number.isInteger(q) || q < 1 || q > 50) throw new Bad('Invalid basket');
        qty.set(id, Math.min(50, (qty.get(id) || 0) + q));
      }
      const name = str(b.name, 60, 'Name'), phone = normPhone(b.phone);
      const email = str(b.email, 120, 'Email', false);
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Bad('Please check your email address');
      const date = checkDate(b.date, now), notes = str(b.notes, 300, 'Notes', false);
      if (!SLOTS.includes(b.slot)) throw new Bad('Please pick a collection time');
      const tokenCode = String(b.token || '').trim().toUpperCase() || null;

      return tx(() => {
        const lines = [...qty].map(([id, q]) => {
          const it = item(id);
          if (!it) throw new Bad('Something in your basket is no longer on the menu. Please refresh.');
          if (!it.in_stock) throw new Bad(`Sorry, ${it.name} has sold out. Please remove it from your basket.`);
          return { it, q };
        });
        const subtotal = lines.reduce((s, l) => s + l.it.price_p * l.q, 0);
        let tokenP = 0;
        if (tokenCode) {
          const t = db.prepare("SELECT * FROM tokens WHERE code = ? AND status = 'active'").get(tokenCode);
          if (!t || t.balance_p <= 0) throw new Bad("That gift token code isn't valid or has no balance left");
          tokenP = Math.min(t.balance_p, subtotal);
          db.prepare('UPDATE tokens SET balance_p = balance_p - ? WHERE code = ?').run(tokenP, tokenCode);
        }
        let no;
        do no = 'CG-' + code(5); while (db.prepare('SELECT 1 FROM orders WHERE no = ?').get(no));
        const r = db.prepare('INSERT INTO orders (no, name, phone, email, date, slot, notes, subtotal_p, token_code, token_p, total_p) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
          .run(no, name, phone, email, date, b.slot, notes, subtotal, tokenP ? tokenCode : null, tokenP, subtotal - tokenP);
        const li = db.prepare('INSERT INTO order_items (order_id, item_id, name, price_p, qty) VALUES (?,?,?,?,?)');
        for (const l of lines) li.run(r.lastInsertRowid, l.it.id, l.it.name, l.it.price_p, l.q);
        return orderWithItems(db.prepare('SELECT * FROM orders WHERE id = ?').get(r.lastInsertRowid));
      });
    },
    // open orders, plus everything from the last 14 days
    orders: () => db.prepare(`SELECT * FROM orders WHERE status IN ('new','confirmed','ready') OR created_at >= datetime('now','-14 days') ORDER BY
      CASE status WHEN 'new' THEN 0 WHEN 'confirmed' THEN 1 WHEN 'ready' THEN 2 ELSE 3 END, date, id DESC`).all().map(orderWithItems),
    order: (id) => orderWithItems(db.prepare('SELECT * FROM orders WHERE id = ?').get(id)),
    setStatus(id, status) {
      return tx(() => {
        const o = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
        if (!o) throw new Bad('Order not found');
        if (!NEXT[o.status].includes(status)) throw new Bad(`Can't move an order from ${o.status} to ${status}`);
        if (status === 'rejected' && o.token_p) db.prepare('UPDATE tokens SET balance_p = balance_p + ? WHERE code = ?').run(o.token_p, o.token_code); // give the token money back
        db.prepare("UPDATE orders SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(status, id);
        return orderWithItems(db.prepare('SELECT * FROM orders WHERE id = ?').get(id));
      });
    },

    // ---------- gift tokens ----------
    // Customer request: stays 'pending' until the shop takes payment and activates it. Code is not shown to the buyer until then.
    requestToken(b) {
      const amount = Number(b.amount);
      if (!Number.isInteger(amount) || amount < 5 || amount > 200) throw new Bad('Amount must be a whole number from 5 to 200');
      const t = { to: str(b.to, 30, "Their name"), from: str(b.from, 30, 'Your name'), phone: normPhone(b.phone), note: str(b.note, 140, 'Note', false),
        design: DESIGNS.includes(b.design) ? b.design : 'party' };
      const c = 'CG-' + code(4) + '-' + code(4);
      db.prepare('INSERT INTO tokens (code, amount_p, balance_p, to_name, from_name, phone, note, design) VALUES (?,?,?,?,?,?,?,?)')
        .run(c, amount * 100, amount * 100, t.to, t.from, t.phone, t.note, t.design);
      return db.prepare('SELECT rowid AS ref, * FROM tokens WHERE code = ?').get(c);
    },
    // Sold at the counter: active immediately.
    shopToken(b) {
      const amount = Number(b.amount);
      if (!Number.isInteger(amount) || amount < 1 || amount > 500) throw new Bad('Amount must be a whole number from 1 to 500');
      const c = 'CG-' + code(4) + '-' + code(4);
      db.prepare("INSERT INTO tokens (code, amount_p, balance_p, status, to_name, phone) VALUES (?,?,?,'active',?,?)")
        .run(c, amount * 100, amount * 100, str(b.to, 30, 'Name'), b.phone ? normPhone(b.phone) : '');
      return db.prepare('SELECT * FROM tokens WHERE code = ?').get(c);
    },
    activateToken(c) {
      const r = db.prepare("UPDATE tokens SET status = 'active' WHERE code = ? AND status = 'pending'").run(c);
      if (!r.changes) throw new Bad('Token not found or already active');
      return db.prepare('SELECT * FROM tokens WHERE code = ?').get(c);
    },
    cancelToken(c) {
      const r = db.prepare("UPDATE tokens SET status = 'cancelled' WHERE code = ? AND status = 'pending'").run(c);
      if (!r.changes) throw new Bad('Only pending tokens can be cancelled');
    },
    tokens: () => db.prepare("SELECT rowid AS ref, * FROM tokens ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, created_at DESC LIMIT 300").all(),
    tokenBalance(c) {
      const t = db.prepare("SELECT balance_p FROM tokens WHERE code = ? AND status = 'active'").get(String(c || '').trim().toUpperCase());
      return t ? t.balance_p : null;
    },

    // ---------- admin sessions ----------
    newSession(ttlMs = 12 * 3600e3) {
      const id = randomBytes(32).toString('hex');
      db.prepare('DELETE FROM sessions WHERE expires < ?').run(Date.now());
      db.prepare('INSERT INTO sessions (id, expires) VALUES (?, ?)').run(id, Date.now() + ttlMs);
      return id;
    },
    validSession: (id) => !!id && !!db.prepare('SELECT 1 FROM sessions WHERE id = ? AND expires > ?').get(String(id), Date.now()),
    endSession: (id) => db.prepare('DELETE FROM sessions WHERE id = ?').run(String(id || '')),
  };
}
