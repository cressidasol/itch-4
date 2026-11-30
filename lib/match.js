// Reconciliation engine. Pure functions, no I/O: runs on the server and in the browser.
// All money is integer minor units (paise/cents). Dates are 'YYYY-MM-DD' strings.

const STOP = new Set([
  'PVT', 'PRIVATE', 'LTD', 'LIMITED', 'LLP', 'LLC', 'INC', 'CORP', 'CORPORATION', 'CO', 'COMPANY', 'GMBH', 'SA', 'BV', 'PLC',
  'SOLUTIONS', 'SERVICES', 'TECHNOLOGIES', 'TECH', 'ENTERPRISES', 'INDIA', 'GLOBAL', 'THE', 'AND', 'OF',
  'NEFT', 'RTGS', 'IMPS', 'UPI', 'ACH', 'WIRE', 'SEPA', 'TRF', 'TRANSFER', 'CR', 'CREDIT', 'BY', 'FROM', 'TO',
  'PAYMENT', 'PAY', 'INB', 'MOB', 'REF', 'INV', 'INVOICE', 'NO', 'BANK', 'HDFC', 'ICICI', 'SBI', 'AXIS', 'KOTAK',
  'CHASE', 'BOFA', 'WISE', 'MERCURY', 'DEPOSIT', 'INCOMING', 'FUNDS',
]);

export const TDS_RATES = [0.01, 0.02, 0.05, 0.1];
export const DATE_WINDOW_DAYS = 7;
const FEE_MAX_RATIO = 0.035; // gateway / wire fees rarely exceed 3.5%
const FEE_MAX_ABS = 5000; // or a flat 50.00 in minor units
const AUTO_APPLY = 0.9;

export const norm = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

export function tokens(s) {
  return String(s || '').toUpperCase().split(/[^A-Z0-9]+/)
    .filter((t) => t.length > 1 && !STOP.has(t) && !/^\d+$/.test(t));
}


// Similarity of a client name to a bank narration, 0..1. Matches "ACME PVT LTD" to "Acme Solutions".
export function nameScore(clientName, narration) {
  const want = tokens(clientName);
  if (!want.length) return 0;
  const have = tokens(narration);
  let hit = 0;
  for (const w of want) {
    if (have.some((h) => h === w || (w.length >= 4 && h.length >= 4 && (h.startsWith(w) || w.startsWith(h))))) hit++;
  }
  return hit / want.length;
}

// Classify the gap between what was paid and what was owed.
export function classifyGap(paid, inv) {
  const due = inv.balance;
  if (paid === due) return { type: 'exact', short: 0 };
  if (paid > due) return { type: 'overpaid', short: due - paid };
  const short = due - paid;
  const base = inv.subtotal ?? due; // TDS is withheld on the pre-tax value
  for (const r of TDS_RATES) {
    if (Math.abs(short - Math.round(base * r)) <= 100) return { type: 'tds', rate: r, short };
  }
  if (short <= FEE_MAX_ABS || short / due <= FEE_MAX_RATIO) return { type: 'fee', short };
  return { type: 'partial', short };
}

function refHit(narration, inv) {
  const n = norm(narration);
  const ref = norm(inv.number);
  if (ref.length >= 3 && n.includes(ref)) return true;
  // "INV-0042" also written as "INV42" or "42" next to INV
  const digits = String(inv.number).replace(/\D/g, '').replace(/^0+/, '');
  return digits.length >= 3 && new RegExp(`(INV|BILL|REF)0*${digits}(?!\\d)`).test(n);
}

// Find a set of the client's open invoices that sums exactly to the credit (lump-sum payment).
function subsetSum(invs, target) {
  const list = invs.slice(0, 14); // shortcut: 2^14 combos max, enough for one client's open invoices
  for (let mask = 1; mask < 1 << list.length; mask++) {
    let s = 0;
    for (let i = 0; i < list.length; i++) if (mask & (1 << i)) s += list[i].balance;
    if (s === target && (mask & (mask - 1))) return list.filter((_, i) => mask & (1 << i));
  }
  return null;
}

/**
 * Match one bank credit against open invoices.
 * credit: { date, amount, narration }
 * invoices: [{ id, number, client_name, balance, subtotal, issue_date, due_date }]
 * returns { method, confidence, auto, allocations: [{invoice_id, amount}], gap } or null
 */
export function matchCredit(credit, invoices) {
  const open = invoices.filter((i) => i.balance > 0);
  // Within ±7 days of the issue..due span
  const t = Date.parse(credit.date);
  const W = DATE_WINDOW_DAYS * 86400000;
  const near = (i) => t >= Date.parse(i.issue_date) - W && t <= Date.parse(i.due_date || i.issue_date) + W;
  const result = (method, confidence, inv, extra = 0) => {
    const gap = classifyGap(credit.amount, inv);
    // A recognised deduction (TDS, fee) closes the invoice; a partial leaves a balance.
    let conf = confidence + extra;
    if (gap.type === 'partial' || gap.type === 'overpaid') conf -= 0.15;
    conf = Math.min(0.99, Math.max(0, +conf.toFixed(2)));
    return {
      method, confidence: conf, auto: conf >= AUTO_APPLY,
      allocations: [{ invoice_id: inv.id, amount: Math.min(credit.amount, inv.balance) }],
      gap,
    };
  };

  // 1. Invoice number / reference in the narration
  const byRef = open.filter((i) => refHit(credit.narration, i));
  if (byRef.length === 1) return result('reference', 0.97, byRef[0]);
  if (byRef.length > 1) {
    const sum = byRef.reduce((s, i) => s + i.balance, 0);
    if (sum === credit.amount) {
      return { method: 'reference', confidence: 0.97, auto: true, gap: { type: 'exact', short: 0 },
        allocations: byRef.map((i) => ({ invoice_id: i.id, amount: i.balance })) };
    }
  }

  // 2. Exact amount inside the date window (name agreement breaks ties)
  const exact = open.filter((i) => i.balance === credit.amount && near(i));
  if (exact.length) {
    const ranked = exact.map((i) => ({ i, s: nameScore(i.client_name, credit.narration) })).sort((a, b) => b.s - a.s);
    const top = ranked[0];
    const tie = ranked.length > 1 && ranked[1].s === top.s;
    return result('amount_date', tie ? 0.6 : 0.8, top.i, top.s >= 0.5 ? 0.15 : 0);
  }

  // 3. Fuzzy client name, then explain the amount (TDS, fee, partial, lump sum)
  const named = open.map((i) => ({ i, s: nameScore(i.client_name, credit.narration) })).filter((x) => x.s >= 0.5);
  if (!named.length) return null;
  const best = Math.max(...named.map((x) => x.s));
  const client = named.filter((x) => x.s === best).map((x) => x.i);
  const lump = subsetSum(client, credit.amount);
  if (lump) {
    return { method: 'lump_sum', confidence: +(0.75 + best * 0.15).toFixed(2), auto: best === 1, gap: { type: 'exact', short: 0 },
      allocations: lump.map((i) => ({ invoice_id: i.id, amount: i.balance })) };
  }
  const explained = client
    .map((i) => ({ i, g: classifyGap(credit.amount, i) }))
    .filter((x) => x.g.type !== 'overpaid')
    .sort((a, b) => (a.g.type === 'partial') - (b.g.type === 'partial') || a.g.short - b.g.short);
  if (!explained.length) return null;
  return result('name', 0.7, explained[0].i, best * 0.15 + (explained[0].g.type === 'partial' ? 0 : 0.05));
}
