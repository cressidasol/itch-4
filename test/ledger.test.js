import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { openDb } from '../lib/db.js';
import { makeLedger } from '../lib/ledger.js';
import { universal, razorpay } from '../lib/gateways.js';

function setup() {
  const db = openDb(':memory:');
  const mails = [];
  const ledger = makeLedger(db, { mail: (a, m) => mails.push(m) });
  const id = Number(db.prepare("INSERT INTO accounts (email, pass_hash, state, public_id, api_key, webhook_secret) VALUES ('a@b.co','x','Maharashtra','p1','k1','whsec_t')").run().lastInsertRowid);
  return { db, ledger, id, mails };
}

test('GST split: same state CGST+SGST, other state IGST', () => {
  const { ledger, id } = setup();
  const acct = ledger.account(id);
  assert.deepEqual(ledger.taxSplit(acct, { state: 'maharashtra' }, 1801).map((t) => t.label), ['CGST', 'SGST']);
  assert.deepEqual(ledger.taxSplit(acct, { state: 'Karnataka' }, 1800), [{ label: 'IGST', amount: 1800 }]);
});

test('gateway payment creates a paid invoice once, and emails a receipt', () => {
  const { ledger, id, mails } = setup();
  const evt = { source: 'web', external_id: 'o1', amount: 11800, currency: 'INR', customer: { name: 'Riya', email: 'r@x.in' } };
  const a = ledger.gatewayPayment(id, evt);
  assert.equal(a.invoice.state, 'paid');
  assert.equal(a.invoice.total, 11800);
  assert.equal(a.invoice.subtotal, 10000); // tax-inclusive back-calculation at 18%
  assert.ok(ledger.gatewayPayment(id, evt).duplicate);
  assert.equal(ledger.listInvoices(id).length, 1);
  assert.equal(mails.filter((m) => m.kind === 'receipt').length, 1);
});

test('gateway payment against a hosted link pays that invoice', () => {
  const { ledger, id } = setup();
  const inv = ledger.createInvoice(id, { client: { name: 'Acme' }, items: [{ description: 'x', unit_price: 100 }] });
  const r = ledger.gatewayPayment(id, { source: 'stripe', external_id: 'pi_1', amount: inv.total, invoice_ref: inv.pay_token });
  assert.equal(r.invoice.id, inv.id);
  assert.equal(r.invoice.state, 'paid');
});

test('bank line with 10% TDS closes the invoice; re-upload is deduped', () => {
  const { ledger, id } = setup();
  const inv = ledger.createInvoice(id, { client: { name: 'Acme Solutions' }, items: [{ description: 'x', unit_price: 10000 }], issue_date: '2026-03-01' });
  const line = { date: '2026-03-10', amount: 1080000, narration: 'NEFT ACME PVT LTD' };
  assert.equal(ledger.ingestBankLines(id, [line]).matched, 1);
  const after = ledger.getInvoice(id, inv.id);
  assert.equal(after.state, 'paid');
  assert.equal(after.written_off, 100000);
  assert.equal(ledger.ingestBankLines(id, [line]).duplicates, 1);
});

test('dunning sends each step once', () => {
  const { ledger, id } = setup();
  ledger.createInvoice(id, { client: { name: 'Late Co', email: 'l@x.in' }, items: [{ description: 'x', unit_price: 50 }], issue_date: '2026-01-01', due_days: 0 });
  assert.equal(ledger.runDunning('2026-01-03'), 1);
  assert.equal(ledger.runDunning('2026-01-03'), 0);
  assert.equal(ledger.runDunning('2026-01-09'), 1);
});

test('webhook signatures: universal and razorpay reject tampering', () => {
  const body = JSON.stringify({ order_id: 'o9', amount: 10 });
  const sig = createHmac('sha256', 'whsec_t').update(body).digest('hex');
  assert.equal(universal(body, { 'x-ledgerline-signature': sig }, {}, { webhook_secret: 'whsec_t' }).amount, 1000);
  assert.throws(() => universal(body + ' ', { 'x-ledgerline-signature': sig }, {}, { webhook_secret: 'whsec_t' }));
  const rz = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_1', amount: 500, currency: 'INR', email: 'a@b.c', created_at: 1773100000 } } } });
  const rs = createHmac('sha256', 'rzs').update(rz).digest('hex');
  assert.equal(razorpay(rz, { 'x-razorpay-signature': rs }, { razorpay_webhook_secret: 'rzs' }).external_id, 'pay_1');
  assert.throws(() => razorpay(rz, { 'x-razorpay-signature': 'nope' }, { razorpay_webhook_secret: 'rzs' }));
});
