import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchCredit, nameScore, classifyGap } from '../lib/match.js';
import { parseCSV, creditsFromGrid, parseDate, parseAmount, creditFromAlert, creditsFromLines } from '../lib/statement.js';

const inv = (o) => ({ issue_date: '2026-03-01', due_date: '2026-03-15', ...o, subtotal: o.subtotal ?? o.balance });
const book = [
  inv({ id: 1, number: 'INV-0042', client_name: 'Acme Solutions', balance: 5000000, subtotal: 4237288 }),
  inv({ id: 2, number: 'INV-0043', client_name: 'Globex Corporation', balance: 1180000, subtotal: 1000000 }),
  inv({ id: 3, number: 'INV-0044', client_name: 'Initech', balance: 250000 }),
  inv({ id: 4, number: 'INV-0045', client_name: 'Initech', balance: 300000 }),
  inv({ id: 5, number: 'INV-0046', client_name: 'Umbrella Health', balance: 777700 }),
];

test('fuzzy name: ACME PVT LTD matches Acme Solutions', () => {
  assert.equal(nameScore('Acme Solutions', 'NEFT CR-HDFC0001-ACME PVT LTD-N123'), 1);
  assert.equal(nameScore('Globex Corporation', 'NEFT ACME PVT LTD'), 0);
});

test('reference in narration wins', () => {
  const m = matchCredit({ date: '2026-03-10', amount: 5000000, narration: 'NEFT/ACME/INV0042' }, book);
  assert.equal(m.method, 'reference');
  assert.deepEqual(m.allocations, [{ invoice_id: 1, amount: 5000000 }]);
  assert.ok(m.auto);
});

test('exact amount + date window', () => {
  const m = matchCredit({ date: '2026-03-20', amount: 777700, narration: 'IMPS 6012 UMBRELLA' }, book);
  assert.equal(m.method, 'amount_date');
  assert.equal(m.allocations[0].invoice_id, 5);
  assert.ok(m.auto);
  assert.equal(matchCredit({ date: '2026-05-20', amount: 777700, narration: 'IMPS 6012' }, book), null);
});

test('10% TDS withheld on pre-tax value closes the invoice', () => {
  // 11,800 incl. 18% GST; 10% TDS on 10,000 => client pays 10,800
  const m = matchCredit({ date: '2026-03-12', amount: 1080000, narration: 'RTGS GLOBEX CORP' }, book);
  assert.equal(m.method, 'name');
  assert.equal(m.gap.type, 'tds');
  assert.equal(m.gap.rate, 0.1);
  assert.ok(m.auto);
});

test('wire fee shortfall is a fee, large shortfall is partial', () => {
  assert.equal(classifyGap(1178500, book[1]).type, 'fee');
  assert.equal(classifyGap(500000, book[1]).type, 'partial');
});

test('lump-sum payment across two invoices', () => {
  const m = matchCredit({ date: '2026-03-14', amount: 550000, narration: 'ACH INITECH LLC' }, book);
  assert.equal(m.method, 'lump_sum');
  assert.deepEqual(m.allocations.map((a) => a.invoice_id).sort(), [3, 4]);
});

test('dates and amounts', () => {
  assert.equal(parseDate('05/03/2026'), '2026-03-05');
  assert.equal(parseDate('05/03/2026', false), '2026-05-03');
  assert.equal(parseDate('12-Mar-26'), '2026-03-12');
  assert.equal(parseDate('Mar 12, 2026'), '2026-03-12');
  assert.equal(parseAmount('₹1,23,456.70'), 12345670);
  assert.equal(parseAmount('1.234,50'), 123450);
  assert.equal(parseAmount(''), null);
});

test('HDFC-style CSV with separate withdrawal/deposit columns', () => {
  const csv = `HDFC BANK statement\nDate,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance\n` +
    `10/03/26,"NEFT CR-ACME PVT LTD-INV0042",N123,10/03/26,,"50,000.00","1,50,000.00"\n` +
    `11/03/26,POS AMAZON,0,11/03/26,"1,200.00",,"1,48,800.00"\n`;
  const rows = creditsFromGrid(parseCSV(csv));
  assert.deepEqual(rows, [{ date: '2026-03-10', amount: 5000000, narration: 'NEFT CR-ACME PVT LTD-INV0042' }]);
});

test('Chase-style CSV with signed amount column', () => {
  const csv = `Details,Posting Date,Description,Amount,Type\nCREDIT,03/12/2026,ORIG CO NAME:GLOBEX,10800.00,ACH_CREDIT\nDEBIT,03/13/2026,AWS,-50.00,ACH_DEBIT\n`;
  const rows = creditsFromGrid(parseCSV(csv), { dayFirst: false });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].date, '2026-03-12');
});

test('PDF text lines and bank alert emails', () => {
  const { credits } = creditsFromLines(['10/03/2026 NEFT ACME PVT LTD 50,000.00 Cr 1,50,000.00']);
  assert.equal(credits[0].amount, 5000000);
  const a = creditFromAlert('Dear Customer, your a/c XX1234 is credited with INR 10,800.00 on 12-03-26. Info: NEFT-GLOBEX CORP. Avl bal ...');
  assert.equal(a.amount, 1080000);
  assert.equal(a.date, '2026-03-12');
  assert.match(a.narration, /GLOBEX/);
  assert.equal(creditFromAlert('Your a/c is debited with INR 500'), null);
});
