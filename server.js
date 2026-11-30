// Ledgerline server. Zero dependencies: node:http + node:sqlite (Node >= 22.13).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { scryptSync, randomBytes, timingSafeEqual } from 'node:crypto';
import { openDb } from './lib/db.js';
import { makeLedger, token, today, fmt, httpError } from './lib/ledger.js';
import { parsers, seal, unseal, createCheckout } from './lib/gateways.js';
import { creditFromAlert } from './lib/statement.js';
import { invoicePage, portalPage } from './lib/pages.js';

const PORT = Number(process.env.PORT || 3000);
const BASE = process.env.BASE_URL || `http://localhost:${PORT}`;
const ROOT = new URL('.', import.meta.url).pathname;
const db = openDb();

const ledger = makeLedger(db, { baseUrl: BASE, mail: queueMail });

function queueMail(accountId, { to, subject, body, kind }) {
  const r = db.prepare('INSERT INTO outbox (account_id, to_addr, subject, body, kind) VALUES (?,?,?,?,?)').run(accountId, to, subject, body, kind);
  deliver(Number(r.lastInsertRowid)).catch(() => {});
}

// shortcut: delivery via Resend's HTTP API (one fetch, no SDK). Without RESEND_API_KEY mail stays queued in the outbox.
// Upgrade to per-user Gmail OAuth / SMTP when customers ask to send from their own mailbox.
async function deliver(id) {
  if (!process.env.RESEND_API_KEY) return;
  const m = db.prepare('SELECT o.*, a.business, a.from_email FROM outbox o JOIN accounts a ON a.id = o.account_id WHERE o.id = ?').get(id);
  const from = `${m.business || 'Billing'} <${m.from_email || process.env.MAIL_FROM || 'billing@ledgerline.app'}>`;
  const r = await fetch('https://api.resend.com/emails', { method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: [m.to_addr], subject: m.subject, text: m.body }) });
  db.prepare('UPDATE outbox SET status = ?, error = ? WHERE id = ?').run(r.ok ? 'sent' : 'failed', r.ok ? null : (await r.text()).slice(0, 300), id);
}

// ---------- auth ----------
const hashPass = (p) => { const s = randomBytes(16).toString('hex'); return `${s}:${scryptSync(p, s, 64).toString('hex')}`; };
const checkPass = (p, h) => { const [s, k] = h.split(':'); const a = scryptSync(p, s, 64); return timingSafeEqual(a, Buffer.from(k, 'hex')); };
const cookie = (req, name) => (req.headers.cookie || '').split(/;\s*/).map((c) => c.split('=')).find(([k]) => k === name)?.[1];

function authed(req) {
  const bearer = (req.headers.authorization || '').match(/^Bearer\s+(.+)$/)?.[1];
  if (bearer) return db.prepare('SELECT * FROM accounts WHERE api_key = ?').get(bearer);
  const t = cookie(req, 'sid');
  if (!t) return null;
  const s = db.prepare('SELECT * FROM sessions WHERE token = ? AND expires > ?').get(t, Date.now());
  return s && db.prepare('SELECT * FROM accounts WHERE id = ?').get(s.account_id);
}

function startSession(res, accountId) {
  const t = token(24);
  db.prepare('INSERT INTO sessions (token, account_id, expires) VALUES (?,?,?)').run(t, accountId, Date.now() + 30 * 86400000);
  res.setHeader('Set-Cookie', `sid=${t}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${BASE.startsWith('https') ? '; Secure' : ''}`);
}

const attempts = new Map(); // shortcut: in-memory limiter, per process. Move to Redis/KV when running >1 instance.
function limit(key, max = 10) {
  const now = Date.now(), a = (attempts.get(key) || []).filter((t) => now - t < 600000);
  a.push(now); attempts.set(key, a);
  if (a.length > max) throw httpError(429, 'Too many attempts. Try again in a few minutes.');
}

const publicAccount = (a) => {
  const s = unseal(a.secrets);
  return { id: a.id, email: a.email, business: a.business, tax_id: a.tax_id, address: a.address, state: a.state, currency: a.currency,
    tax_rate: a.tax_rate, tax_label: a.tax_label, brand: a.brand, from_email: a.from_email, dunning: JSON.parse(a.dunning),
    api_key: a.api_key, webhook_secret: a.webhook_secret, public_id: a.public_id,
    webhooks: Object.fromEntries(Object.keys(parsers).map((g) => [g, `${BASE}/hooks/${a.public_id}/${g}`])),
    inbound_email: `reconcile+${a.public_id}@${process.env.INBOUND_DOMAIN || 'in.ledgerline.app'}`,
    connected: Object.fromEntries(Object.entries(s).map(([k, v]) => [k, !!v])) };
};

// ---------- http helpers ----------
const send = (res, status, body, type = 'application/json; charset=utf-8') => {
  res.writeHead(status, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};
const readBody = (req) => new Promise((ok, fail) => {
  const chunks = []; let n = 0;
  req.on('data', (c) => { n += c.length; if (n > 8e6) { fail(httpError(413, 'Body too large')); req.destroy(); } else chunks.push(c); });
  req.on('end', () => ok(Buffer.concat(chunks).toString('utf8')));
  req.on('error', fail);
});
const json = (raw) => { try { return raw ? JSON.parse(raw) : {}; } catch { throw httpError(400, 'Invalid JSON'); } };
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.csv': 'text/csv; charset=utf-8' };

async function file(res, path) {
  try { send(res, 200, await readFile(path), TYPES[extname(path)] || 'application/octet-stream'); }
  catch { send(res, 404, 'Not found', 'text/plain'); }
}

// ---------- routes ----------
const routes = [];
const on = (method, pattern, fn) => routes.push({ method, re: new RegExp(`^${pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)')}$`), fn });

on('POST', '/api/signup', ({ body, res, req }) => {
  limit(`s:${req.socket.remoteAddress}`, 5);
  const email = String(body.email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw httpError(400, 'Enter a valid email.');
  if (String(body.password || '').length < 10) throw httpError(400, 'Password needs at least 10 characters.');
  if (db.prepare('SELECT 1 FROM accounts WHERE email = ?').get(email)) throw httpError(409, 'That email already has an account.');
  const r = db.prepare('INSERT INTO accounts (email, pass_hash, business, currency, tax_label, tax_rate, public_id, api_key, webhook_secret) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(email, hashPass(body.password), String(body.business || '').slice(0, 200), body.currency === 'USD' ? 'USD' : body.currency === 'EUR' ? 'EUR' : 'INR',
      body.currency === 'INR' || !body.currency ? 'GST' : 'Tax', body.currency === 'INR' || !body.currency ? 18 : 0,
      token(9).replace(/[-_]/g, 'x'), `ll_live_${token(24)}`, `whsec_${token(24)}`);
  startSession(res, r.lastInsertRowid);
  return { ok: true };
});

on('POST', '/api/login', ({ body, res, req }) => {
  limit(`l:${req.socket.remoteAddress}`);
  const a = db.prepare('SELECT * FROM accounts WHERE email = ?').get(String(body.email || '').trim().toLowerCase());
  if (!a || !checkPass(String(body.password || ''), a.pass_hash)) throw httpError(401, 'Email or password is wrong.');
  startSession(res, a.id);
  return { ok: true };
});

on('POST', '/api/logout', ({ req, res }) => {
  db.prepare('DELETE FROM sessions WHERE token = ?').run(cookie(req, 'sid') || '');
  res.setHeader('Set-Cookie', 'sid=; Path=/; Max-Age=0');
  return { ok: true };
});

on('GET', '/api/me', ({ acct }) => publicAccount(acct));
on('PATCH', '/api/me', ({ acct, body }) => {
  const f = ['business', 'tax_id', 'address', 'state', 'currency', 'tax_rate', 'tax_label', 'brand', 'from_email'];
  for (const k of f) if (k in body) db.prepare(`UPDATE accounts SET ${k} = ? WHERE id = ?`).run(k === 'tax_rate' ? Number(body[k]) || 0 : String(body[k]).slice(0, 300), acct.id);
  if (Array.isArray(body.dunning)) db.prepare('UPDATE accounts SET dunning = ? WHERE id = ?').run(JSON.stringify(body.dunning.map(Number).filter((n) => n >= 0).slice(0, 6).sort((a, b) => a - b)), acct.id);
  if (body.secrets && typeof body.secrets === 'object') {
    const cur = unseal(acct.secrets);
    for (const [k, v] of Object.entries(body.secrets)) if (/^[a-z_]{3,40}$/.test(k)) cur[k] = v === '' ? undefined : String(v).slice(0, 500);
    db.prepare('UPDATE accounts SET secrets = ? WHERE id = ?').run(seal(cur), acct.id);
  }
  if (body.rotate_api_key) db.prepare('UPDATE accounts SET api_key = ? WHERE id = ?').run(`ll_live_${token(24)}`, acct.id);
  return publicAccount(ledger.account(acct.id));
});

// Account deletion (Privacy / DPDP / GDPR erasure). Requires the password again.
on('POST', '/api/me/delete', ({ acct, body, res }) => {
  if (!checkPass(String(body.password || ''), acct.pass_hash)) throw httpError(403, 'Password is wrong.');
  db.exec('BEGIN');
  try {
    for (const t of ['payments', 'bank_lines', 'events', 'outbox', 'invoices', 'clients', 'sessions']) db.prepare(`DELETE FROM ${t} WHERE account_id = ?`).run(acct.id);
    db.prepare('DELETE FROM accounts WHERE id = ?').run(acct.id);
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  res.setHeader('Set-Cookie', 'sid=; Path=/; Max-Age=0');
  return { ok: true };
});

on('GET', '/api/invoices', ({ acct }) => ledger.listInvoices(acct.id));
on('POST', '/api/invoices', ({ acct, body }) => {
  // Accepts one invoice or { invoices: [...] } for bulk (CSV upload in the browser, or an ERP push).
  if (Array.isArray(body.invoices)) {
    const out = { created: 0, errors: [] };
    body.invoices.slice(0, 1000).forEach((b, i) => { try { ledger.createInvoice(acct.id, { ...b, source: b.source || 'api' }); out.created++; } catch (e) { out.errors.push({ row: i + 1, error: e.message }); } });
    return out;
  }
  return ledger.createInvoice(acct.id, body);
});
on('GET', '/api/invoices/:id', ({ acct, p }) => {
  const inv = ledger.getInvoice(acct.id, p.id);
  if (!inv) throw httpError(404, 'Invoice not found.');
  return { ...inv, payments: db.prepare('SELECT * FROM payments WHERE invoice_id = ? ORDER BY id').all(inv.id) };
});
on('POST', '/api/invoices/:id/payments', ({ acct, p, body }) =>
  ledger.applyPayment(acct.id, Number(p.id), { amount: Math.round(Number(body.amount) * 100), date: body.date || today(), channel: 'manual', reference: body.reference || '' }));
on('POST', '/api/invoices/:id/void', ({ acct, p }) => {
  const inv = ledger.getInvoice(acct.id, p.id);
  if (!inv) throw httpError(404, 'Invoice not found.');
  if (inv.paid > 0) throw httpError(409, 'This invoice has payments. Issue a credit note instead.');
  db.prepare("UPDATE invoices SET status = 'void' WHERE id = ?").run(inv.id);
  ledger.log(acct.id, 'invoice.voided', { invoice_id: inv.id, number: inv.number });
  return ledger.getInvoice(acct.id, inv.id);
});
on('POST', '/api/invoices/:id/send', ({ acct, p }) => {
  const inv = ledger.getInvoice(acct.id, p.id);
  if (!inv?.client_email) throw httpError(400, 'This client has no email address.');
  queueMail(acct.id, { to: inv.client_email, kind: 'invoice', subject: `Invoice ${inv.number} from ${acct.business || 'us'}`,
    body: `Hi ${inv.client_name},\n\nInvoice ${inv.number} for ${fmt(inv.balance, inv.currency)} is due on ${inv.due_date}.\nView, download or pay: ${inv.pay_url}\n\n${acct.business}` });
  return { ok: true };
});

on('GET', '/api/clients', ({ acct }) => db.prepare(`SELECT c.*, COUNT(i.id) AS invoices, COALESCE(SUM(CASE WHEN i.status != 'void' THEN i.total - i.paid - i.written_off END), 0) AS balance
  FROM clients c LEFT JOIN invoices i ON i.client_id = c.id WHERE c.account_id = ? GROUP BY c.id ORDER BY c.name`).all(acct.id)
  .map((c) => ({ ...c, portal_url: `${BASE}/portal/${c.portal_token}` })));

on('GET', '/api/bank-lines', ({ acct }) => db.prepare('SELECT * FROM bank_lines WHERE account_id = ? ORDER BY date DESC, id DESC LIMIT 1000').all(acct.id)
  .map((l) => ({ ...l, match: l.match && JSON.parse(l.match) })));
on('POST', '/api/bank-lines', ({ acct, body }) => ledger.ingestBankLines(acct.id, Array.isArray(body.lines) ? body.lines : [], body.source || 'upload'));
on('POST', '/api/bank-lines/:id/confirm', ({ acct, p, body }) => ledger.confirmLine(acct.id, Number(p.id), (body.invoice_ids || []).map(Number)));
on('POST', '/api/bank-lines/:id/ignore', ({ acct, p }) => { db.prepare("UPDATE bank_lines SET status = 'ignored' WHERE id = ? AND account_id = ? AND status != 'matched'").run(p.id, acct.id); return { ok: true }; });
on('POST', '/api/bank-lines/rematch', ({ acct }) => {
  const ids = db.prepare("SELECT id FROM bank_lines WHERE account_id = ? AND status IN ('unmatched','suggested')").all(acct.id);
  const out = { matched: 0, suggested: 0, unmatched: 0 };
  for (const { id } of ids) out[ledger.matchLine(acct.id, id)]++;
  return out;
});

on('GET', '/api/events', ({ acct }) => db.prepare('SELECT * FROM events WHERE account_id = ? ORDER BY id DESC LIMIT 200').all(acct.id).map((e) => ({ ...e, data: JSON.parse(e.data) })));
on('GET', '/api/outbox', ({ acct }) => db.prepare('SELECT * FROM outbox WHERE account_id = ? ORDER BY id DESC LIMIT 200').all(acct.id));
on('POST', '/api/dunning/run', () => ({ queued: ledger.runDunning() }));

// Accountant export: one row per invoice with the tax split (GSTR-1 style columns), plus payments.
on('GET', '/api/export.csv', ({ acct, res }) => {
  const c = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const m = (v) => (v / 100).toFixed(2);
  const rows = [['Invoice No', 'Date', 'Due', 'Client', 'Client Tax ID', 'Place of Supply', 'Taxable Value', 'CGST', 'SGST', 'IGST', 'Other Tax', 'Total', 'Paid', 'TDS/Fees Settled', 'Balance', 'Status', 'Source', 'Currency']];
  for (const i of ledger.listInvoices(acct.id)) {
    const t = Object.fromEntries(ledger.taxSplit(acct, { state: i.client_state }, i.tax).map((x) => [x.label, x.amount]));
    rows.push([i.number, i.issue_date, i.due_date, i.client_name, i.client_tax_id, i.client_state || acct.state, m(i.subtotal), m(t.CGST || 0), m(t.SGST || 0), m(t.IGST || 0),
      m(acct.tax_label === 'GST' ? 0 : i.tax), m(i.total), m(i.paid), m(i.written_off), m(i.balance), i.state, i.source, i.currency]);
  }
  res.setHeader('Content-Disposition', `attachment; filename="ledgerline-export-${today()}.csv"`);
  send(res, 200, rows.map((r) => r.map(c).join(',')).join('\n'), TYPES['.csv']);
});

// ---------- pipeline 1: webhooks ----------
on('POST', '/hooks/:pid/:gw', async ({ p, raw, req }) => {
  const a = db.prepare('SELECT * FROM accounts WHERE public_id = ?').get(p.pid);
  const parse = parsers[p.gw];
  if (!a || !parse) throw httpError(404, 'Unknown endpoint');
  let evt;
  try { evt = await parse(raw, req.headers, unseal(a.secrets), a); }
  catch (e) { ledger.log(a.id, 'webhook.rejected', { gateway: p.gw, reason: e.message }); throw httpError(400, e.message); }
  if (!evt) return { ignored: true };
  if (!(evt.amount > 0) || !evt.external_id) throw httpError(400, 'Event has no amount or id');
  const r = ledger.gatewayPayment(a.id, evt);
  ledger.log(a.id, 'webhook.received', { gateway: p.gw, external_id: evt.external_id, invoice_id: r.invoice?.id, created: !!r.created, duplicate: !!r.duplicate });
  return { ok: true, invoice: r.invoice?.number, duplicate: !!r.duplicate };
});

// ---------- pipeline 2: forwarded bank alert emails (from your inbound mail provider) ----------
on('POST', '/inbound/email', ({ body, req }) => {
  if (!process.env.INBOUND_SECRET || req.headers['x-inbound-secret'] !== process.env.INBOUND_SECRET) throw httpError(401, 'Bad inbound secret');
  const pid = String(body.to || '').match(/reconcile\+([A-Za-z0-9]+)@/)?.[1];
  const from = String(body.from || '').match(/[^<\s]+@[^>\s]+/)?.[0]?.toLowerCase();
  const a = (pid && db.prepare('SELECT * FROM accounts WHERE public_id = ?').get(pid)) || (from && db.prepare('SELECT * FROM accounts WHERE email = ?').get(from));
  if (!a) throw httpError(404, 'No account for this address');
  const credit = creditFromAlert(`${body.subject || ''} ${body.text || ''}`);
  if (!credit) { ledger.log(a.id, 'email.ignored', { subject: String(body.subject || '').slice(0, 120) }); return { ignored: true }; }
  return ledger.ingestBankLines(a.id, [credit], 'email');
});

// ---------- hosted invoice, pay link, client portal ----------
on('GET', '/i/:t', ({ p, res, url }) => {
  const row = db.prepare('SELECT id, account_id FROM invoices WHERE pay_token = ?').get(p.t);
  if (!row) return send(res, 404, 'Invoice not found', 'text/plain');
  const a = ledger.account(row.account_id), inv = ledger.getInvoice(a.id, row.id);
  const s = unseal(a.secrets);
  send(res, 200, invoicePage(a, inv, ledger.taxSplit(a, { state: inv.client_state }, inv.tax),
    { canPay: !!(s.stripe_secret_key || (s.razorpay_key_id && s.razorpay_key_secret)), justPaid: url.searchParams.has('paid') }), TYPES['.html']);
});
on('POST', '/i/:t/pay', async ({ p }) => {
  const row = db.prepare('SELECT id, account_id FROM invoices WHERE pay_token = ?').get(p.t);
  if (!row) throw httpError(404, 'Invoice not found');
  const a = ledger.account(row.account_id), inv = ledger.getInvoice(a.id, row.id);
  if (inv.balance <= 0) throw httpError(409, 'This invoice is already paid.');
  const url = await createCheckout(inv, unseal(a.secrets), `${BASE}/i/${p.t}`);
  if (!url) throw httpError(409, 'Online payment is not set up for this business yet.');
  return { url };
});
on('GET', '/portal/:t', ({ p, res }) => {
  const c = db.prepare('SELECT * FROM clients WHERE portal_token = ?').get(p.t);
  if (!c) return send(res, 404, 'Portal not found', 'text/plain');
  const a = ledger.account(c.account_id);
  send(res, 200, portalPage(a, c, ledger.listInvoices(a.id, { client_id: c.id }).filter((i) => i.status !== 'void')), TYPES['.html']);
});

// ---------- static ----------
const LEGAL = new Set(['terms', 'privacy', 'cookies', 'refund', 'disclaimer', 'aup', 'dmca', 'contact', 'delete-account', 'about', 'pricing']);
const PAGES = { '/': 'public/index.html', '/app': 'public/app.html', '/login': 'public/app.html', '/signup': 'public/app.html', '/docs': 'public/docs.html' };

createServer(async (req, res) => {
  const url = new URL(req.url, BASE);
  try {
    if (req.method === 'GET' && PAGES[url.pathname]) return file(res, join(ROOT, PAGES[url.pathname]));
    if (req.method === 'GET' && LEGAL.has(url.pathname.slice(1))) return file(res, join(ROOT, 'public/legal', `${url.pathname.slice(1)}.html`));
    if (req.method === 'GET' && /^\/(public|lib)\//.test(url.pathname)) {
      const path = normalize(join(ROOT, url.pathname));
      if (!path.startsWith(join(ROOT, 'public')) && !path.startsWith(join(ROOT, 'lib'))) return send(res, 403, 'Forbidden', 'text/plain');
      if (url.pathname.startsWith('/lib/') && !['/lib/match.js', '/lib/statement.js'].includes(url.pathname)) return send(res, 404, 'Not found', 'text/plain');
      return file(res, path);
    }
    for (const r of routes) {
      const m = req.method === r.method && url.pathname.match(r.re);
      if (!m) continue;
      const raw = ['POST', 'PATCH'].includes(req.method) ? await readBody(req) : '';
      const isHook = /^\/hooks\//.test(url.pathname);
      // CSRF: browser-session writes must be JSON (cross-site forms cannot send it without a CORS preflight we never allow).
      if (raw && !isHook && !String(req.headers['content-type']).includes('application/json')) throw httpError(415, 'Send JSON');
      const ctx = { req, res, url, raw, p: m.groups || {}, body: isHook ? {} : json(raw) };
      if (url.pathname.startsWith('/api/') && !['/api/signup', '/api/login', '/api/logout'].includes(url.pathname)) {
        ctx.acct = authed(req);
        if (!ctx.acct) throw httpError(401, 'Sign in first.');
      }
      const out = await r.fn(ctx);
      if (!res.headersSent) send(res, 200, out ?? { ok: true });
      return;
    }
    send(res, 404, { error: 'Not found' });
  } catch (e) {
    if (!e.status) console.error(e);
    if (!res.headersSent) send(res, e.status || 500, { error: e.status ? e.message : 'Something broke on our side.' });
  }
}).listen(PORT, () => console.log(`Ledgerline on ${BASE}`));

setInterval(() => { try { ledger.runDunning(); } catch (e) { console.error('dunning', e); } }, 3600000).unref();
setTimeout(() => ledger.runDunning(), 5000).unref();
