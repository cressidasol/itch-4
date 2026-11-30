// The central ledger. Every pipeline (gateway webhooks, bank lines, manual/API) ends here.
import { randomBytes } from 'node:crypto';
import { matchCredit } from './match.js';

export const token = (n = 18) => randomBytes(n).toString('base64url');
export const today = () => new Date().toISOString().slice(0, 10);
const addDays = (d, n) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);
const toMinor = (v) => Math.round(Number(v) * 100);

export function makeLedger(db, { mail = () => {}, baseUrl = '' } = {}) {
  const q = (sql) => db.prepare(sql);
  const log = (acct, kind, data = {}) => q('INSERT INTO events (account_id, kind, data) VALUES (?,?,?)').run(acct, kind, JSON.stringify(data));
  const account = (id) => q('SELECT * FROM accounts WHERE id = ?').get(id);

  function tx(fn) {
    db.exec('BEGIN');
    try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
  }

  function upsertClient(acctId, { name, email = '', tax_id = '', state = '' }) {
    name = String(name || email || 'Customer').trim().slice(0, 200);
    email = String(email || '').trim().toLowerCase().slice(0, 200);
    const found = email
      ? q('SELECT * FROM clients WHERE account_id = ? AND email = ?').get(acctId, email)
      : q('SELECT * FROM clients WHERE account_id = ? AND lower(name) = lower(?)').get(acctId, name);
    if (found) return found;
    const r = q('INSERT INTO clients (account_id, name, email, tax_id, state, portal_token) VALUES (?,?,?,?,?,?)')
      .run(acctId, name, email, String(tax_id).slice(0, 40), String(state).slice(0, 60), token());
    return q('SELECT * FROM clients WHERE id = ?').get(r.lastInsertRowid);
  }

  // Tax split for display/export: same state => CGST+SGST, otherwise IGST (India). Elsewhere one line.
  function taxSplit(acct, client, tax) {
    if (acct.tax_label !== 'GST') return [{ label: acct.tax_label, amount: tax }];
    if (!client.state || !acct.state || client.state.toLowerCase() === acct.state.toLowerCase()) {
      const half = Math.floor(tax / 2);
      return [{ label: 'CGST', amount: half }, { label: 'SGST', amount: tax - half }];
    }
    return [{ label: 'IGST', amount: tax }];
  }

  /**
   * Create an invoice. input: { client:{name,email,tax_id,state}, items:[{description,hsn,qty,unit_price(major)}],
   * issue_date, due_date | due_days, number, notes, tax_rate, currency, external_id, source, tax_inclusive }
   */
  function createInvoice(acctId, input) {
    const acct = account(acctId);
    const items = (input.items || []).slice(0, 200).map((i) => ({
      description: String(i.description || 'Item').slice(0, 300),
      hsn: String(i.hsn || '').slice(0, 20),
      qty: Math.max(0, Number(i.qty ?? 1)) || 1,
      unit_price: toMinor(i.unit_price ?? 0),
    }));
    if (!items.length) throw httpError(400, 'An invoice needs at least one item.');
    if (items.some((i) => !Number.isFinite(i.unit_price) || i.unit_price < 0)) throw httpError(400, 'Item prices must be positive numbers.');
    const rate = Number(input.tax_rate ?? acct.tax_rate) / 100;
    let gross = items.reduce((s, i) => s + Math.round(i.qty * i.unit_price), 0);
    let subtotal, tax;
    if (input.tax_inclusive) { subtotal = Math.round(gross / (1 + rate)); tax = gross - subtotal; }
    else { subtotal = gross; tax = Math.round(subtotal * rate); }
    const issue = input.issue_date || today();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(issue)) throw httpError(400, 'issue_date must be YYYY-MM-DD.');
    const due = input.due_date || addDays(issue, Number(input.due_days ?? 15));
    return tx(() => {
      const client = upsertClient(acctId, input.client || {});
      let number = input.number ? String(input.number).slice(0, 40) : null;
      if (!number) {
        const n = account(acctId).next_number;
        number = `INV-${String(n).padStart(4, '0')}`;
        q('UPDATE accounts SET next_number = next_number + 1 WHERE id = ?').run(acctId);
      }
      const r = q(`INSERT INTO invoices (account_id, client_id, number, issue_date, due_date, currency, items, subtotal, tax, total, source, external_id, pay_token, notes)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(acctId, client.id, number, issue, due,
        String(input.currency || acct.currency).toUpperCase().slice(0, 3), JSON.stringify(items), subtotal, tax, subtotal + tax,
        input.source || 'manual', input.external_id ?? null, token(), String(input.notes || '').slice(0, 2000));
      log(acctId, 'invoice.created', { invoice_id: Number(r.lastInsertRowid), number, total: subtotal + tax, source: input.source || 'manual' });
      return getInvoice(acctId, r.lastInsertRowid);
    });
  }

  function getInvoice(acctId, id) {
    const inv = q(`SELECT i.*, c.name AS client_name, c.email AS client_email, c.tax_id AS client_tax_id, c.state AS client_state, c.portal_token
      FROM invoices i JOIN clients c ON c.id = i.client_id WHERE i.account_id = ? AND i.id = ?`).get(acctId, id);
    return inv && decorate(inv);
  }

  function decorate(inv) {
    const balance = inv.status === 'void' ? 0 : inv.total - inv.paid - inv.written_off;
    const overdue = balance > 0 && inv.due_date < today();
    return { ...inv, items: JSON.parse(inv.items), balance, overdue,
      state: inv.status === 'void' ? 'void' : balance <= 0 ? 'paid' : overdue ? 'overdue' : inv.paid ? 'partial' : 'open',
      pay_url: `${baseUrl}/i/${inv.pay_token}`, portal_url: `${baseUrl}/portal/${inv.portal_token}` };
  }

  function listInvoices(acctId, { client_id } = {}) {
    const rows = client_id
      ? q(`SELECT i.*, c.name AS client_name, c.email AS client_email, c.tax_id AS client_tax_id, c.state AS client_state, c.portal_token FROM invoices i JOIN clients c ON c.id = i.client_id WHERE i.account_id = ? AND i.client_id = ? ORDER BY i.issue_date DESC, i.id DESC`).all(acctId, client_id)
      : q(`SELECT i.*, c.name AS client_name, c.email AS client_email, c.tax_id AS client_tax_id, c.state AS client_state, c.portal_token FROM invoices i JOIN clients c ON c.id = i.client_id WHERE i.account_id = ? ORDER BY i.issue_date DESC, i.id DESC LIMIT 2000`).all(acctId);
    return rows.map(decorate);
  }

  /** Apply money to an invoice. adjustment = amount accepted as settled without cash (TDS, fees). */
  function applyPayment(acctId, invoiceId, { amount, adjustment = 0, adjustment_type = null, date = today(), channel, reference = '' }) {
    const inv = getInvoice(acctId, invoiceId);
    if (!inv) throw httpError(404, 'Invoice not found.');
    if (inv.status === 'void') throw httpError(409, 'Invoice is void.');
    if (!(amount > 0)) throw httpError(400, 'Payment amount must be positive.');
    const paid = inv.paid + amount, off = inv.written_off + adjustment;
    const status = paid + off >= inv.total ? 'paid' : 'partial';
    q('INSERT INTO payments (account_id, invoice_id, amount, adjustment, adjustment_type, date, channel, reference) VALUES (?,?,?,?,?,?,?,?)')
      .run(acctId, invoiceId, amount, adjustment, adjustment_type, date, channel, String(reference).slice(0, 300));
    q('UPDATE invoices SET paid = ?, written_off = ?, status = ? WHERE id = ?').run(paid, off, status, invoiceId);
    log(acctId, 'payment.applied', { invoice_id: invoiceId, number: inv.number, amount, adjustment, adjustment_type, channel });
    const after = getInvoice(acctId, invoiceId);
    if (after.state === 'paid' && inv.state !== 'paid' && after.client_email) {
      mail(acctId, { to: after.client_email, kind: 'receipt', subject: `Receipt: ${after.number} paid`,
        body: `Thanks. We received payment for ${after.number}.\n\nDownload your tax invoice: ${after.pay_url}\nAll your invoices: ${after.portal_url}` });
    }
    return after;
  }

  /**
   * Pipeline 1: a gateway or website reports a successful payment.
   * evt: { source, external_id, amount (minor), currency, customer:{name,email}, invoice_ref?, description?, date? }
   * Idempotent on (account, source:external_id).
   */
  function gatewayPayment(acctId, evt) {
    const ext = `${evt.source}:${evt.external_id}`;
    const seen = q('SELECT id FROM invoices WHERE account_id = ? AND external_id = ?').get(acctId, ext)
      || q("SELECT invoice_id AS id FROM payments WHERE account_id = ? AND reference = ? AND channel = 'gateway'").get(acctId, ext);
    if (seen) return { duplicate: true, invoice: getInvoice(acctId, seen.id) };
    // Paying an existing invoice (hosted link or our metadata)?
    const existing = evt.invoice_ref && q('SELECT id FROM invoices WHERE account_id = ? AND (pay_token = ? OR number = ? OR CAST(id AS TEXT) = ?)')
      .get(acctId, String(evt.invoice_ref), String(evt.invoice_ref), String(evt.invoice_ref));
    if (existing) {
      const inv = getInvoice(acctId, existing.id);
      if (inv.balance <= 0) return { duplicate: true, invoice: inv };
      return { invoice: applyPayment(acctId, existing.id, { amount: Math.min(evt.amount, inv.balance), date: evt.date, channel: 'gateway', reference: ext }) };
    }
    // Website checkout: no invoice exists yet. Create a tax-inclusive one and mark it paid.
    const inv = createInvoice(acctId, {
      client: evt.customer || {}, source: evt.source, external_id: ext, currency: evt.currency, tax_inclusive: true,
      issue_date: evt.date, due_days: 0, items: [{ description: evt.description || `Online order ${evt.external_id}`, qty: 1, unit_price: evt.amount / 100 }],
    });
    return { created: true, invoice: applyPayment(acctId, inv.id, { amount: inv.total, date: evt.date, channel: 'gateway', reference: ext }) };
  }

  /** Pipeline 2: bank credits. rows: [{date, amount, narration}]. Dedupes, matches, auto-applies confident hits. */
  function ingestBankLines(acctId, rows, source = 'upload') {
    const out = { added: 0, duplicates: 0, matched: 0, suggested: 0, unmatched: 0 };
    for (const row of rows.slice(0, 5000)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date) || !Number.isInteger(row.amount) || row.amount <= 0) continue;
      const narration = String(row.narration || '').slice(0, 500);
      const fp = `${row.date}|${row.amount}|${narration}`;
      const ins = q('INSERT OR IGNORE INTO bank_lines (account_id, date, amount, narration, fingerprint, source) VALUES (?,?,?,?,?,?)')
        .run(acctId, row.date, row.amount, narration, fp, source);
      if (!ins.changes) { out.duplicates++; continue; }
      out.added++;
      out[matchLine(acctId, Number(ins.lastInsertRowid))]++;
    }
    log(acctId, 'bank.ingested', { source, ...out });
    return out;
  }

  function openForMatching(acctId) {
    return listInvoices(acctId).filter((i) => i.balance > 0).map((i) => ({
      id: i.id, number: i.number, client_name: i.client_name, balance: i.balance,
      subtotal: Math.round(i.subtotal * (i.balance / i.total)), issue_date: i.issue_date, due_date: i.due_date,
    }));
  }

  function matchLine(acctId, lineId) {
    const line = q('SELECT * FROM bank_lines WHERE id = ? AND account_id = ?').get(lineId, acctId);
    const m = matchCredit(line, openForMatching(acctId));
    if (!m) { q("UPDATE bank_lines SET status = 'unmatched', match = NULL WHERE id = ?").run(lineId); return 'unmatched'; }
    if (m.auto) { tx(() => applyMatch(acctId, line, m)); return 'matched'; }
    q("UPDATE bank_lines SET status = 'suggested', match = ? WHERE id = ?").run(JSON.stringify(m), lineId);
    return 'suggested';
  }

  function applyMatch(acctId, line, m) {
    const settles = ['tds', 'fee'].includes(m.gap?.type) && m.allocations.length === 1;
    for (const a of m.allocations) {
      applyPayment(acctId, a.invoice_id, { amount: a.amount, date: line.date, channel: 'bank', reference: line.narration,
        adjustment: settles ? m.gap.short : 0, adjustment_type: settles ? m.gap.type : null });
    }
    q("UPDATE bank_lines SET status = 'matched', match = ? WHERE id = ?").run(JSON.stringify(m), line.id);
  }

  /** Human confirms a suggestion, or picks invoices by hand. */
  function confirmLine(acctId, lineId, invoiceIds) {
    const line = q('SELECT * FROM bank_lines WHERE id = ? AND account_id = ?').get(lineId, acctId);
    if (!line) throw httpError(404, 'Bank line not found.');
    if (line.status === 'matched') throw httpError(409, 'Already matched.');
    let m = line.match && JSON.parse(line.match);
    if (invoiceIds?.length) {
      const open = openForMatching(acctId).filter((i) => invoiceIds.includes(i.id));
      if (!open.length) throw httpError(400, 'Those invoices are not open.');
      const forced = open.length === 1 ? matchCredit(line, open) : null;
      let left = line.amount;
      m = forced && forced.allocations[0]?.invoice_id === open[0].id ? { ...forced, method: 'manual' } : {
        method: 'manual', confidence: 1, gap: { type: 'manual' },
        allocations: open.map((i) => { const a = Math.min(left, i.balance); left -= a; return { invoice_id: i.id, amount: a }; }).filter((a) => a.amount > 0),
      };
    }
    if (!m) throw httpError(400, 'Pick at least one invoice.');
    tx(() => applyMatch(acctId, line, m));
    return q('SELECT * FROM bank_lines WHERE id = ?').get(lineId);
  }

  /** Pipeline 3 helper: dunning. Returns number of reminders queued. */
  function runDunning(now = today()) {
    let sent = 0;
    for (const acct of q('SELECT * FROM accounts').all()) {
      const steps = JSON.parse(acct.dunning || '[]');
      for (const inv of listInvoices(acct.id).filter((i) => i.overdue && i.client_email && i.dunning_step < steps.length)) {
        const late = Math.floor((Date.parse(now) - Date.parse(inv.due_date)) / 86400000);
        if (late < steps[inv.dunning_step]) continue;
        const tone = ['A friendly reminder', 'Second reminder', 'Final notice'][Math.min(inv.dunning_step, 2)];
        mail(acct.id, { to: inv.client_email, kind: 'dunning', subject: `${tone}: ${inv.number} is ${late} day${late === 1 ? '' : 's'} overdue`,
          body: `Hi ${inv.client_name},\n\n${inv.number} for ${fmt(inv.balance, inv.currency)} was due on ${inv.due_date}.\nPay online: ${inv.pay_url}\n\n${acct.business}` });
        q('UPDATE invoices SET dunning_step = dunning_step + 1 WHERE id = ?').run(inv.id);
        sent++;
      }
    }
    return sent;
  }

  return { createInvoice, getInvoice, listInvoices, applyPayment, gatewayPayment, ingestBankLines, matchLine, confirmLine,
    runDunning, upsertClient, taxSplit, log, account, decorate };
}

export function fmt(minor, cur = 'INR') {
  try { return new Intl.NumberFormat(cur === 'INR' ? 'en-IN' : 'en-US', { style: 'currency', currency: cur }).format(minor / 100); }
  catch { return `${cur} ${(minor / 100).toFixed(2)}`; }
}

export function httpError(status, message) { return Object.assign(new Error(message), { status }); }
