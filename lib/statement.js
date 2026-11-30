// Bank statement + bank alert parsing. Pure functions: used in the browser (CSV/Excel/PDF text)
// and on the server (forwarded alert emails). Output rows: { date:'YYYY-MM-DD', amount:minorUnits, narration }.

export function parseCSV(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',' || c === ';' || c === '\t') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim())) rows.push(row);
  return rows.map((r) => r.map((x) => x.trim()));
}

const MON = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 };
const pad = (n) => String(n).padStart(2, '0');

// dayFirst: Indian/European banks write 05/03/2025 for 5 March; US banks for May 3.
export function parseDate(s, dayFirst = true) {
  s = String(s || '').trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
  m = s.match(/^(\d{1,2})[\s\-/.]([A-Za-z]{3})[A-Za-z]*[\s\-/.,]+(\d{2,4})/);
  if (m && MON[m[2].toUpperCase()]) return `${y4(m[3])}-${pad(MON[m[2].toUpperCase()])}-${pad(m[1])}`;
  m = s.match(/^([A-Za-z]{3})[A-Za-z]*\s+(\d{1,2}),?\s+(\d{4})/);
  if (m && MON[m[1].toUpperCase()]) return `${m[3]}-${pad(MON[m[1].toUpperCase()])}-${pad(m[2])}`;
  m = s.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})/);
  if (m) {
    let [d, mo] = dayFirst ? [+m[1], +m[2]] : [+m[2], +m[1]];
    if (mo > 12 && d <= 12) [d, mo] = [mo, d];
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    return `${y4(m[3])}-${pad(mo)}-${pad(d)}`;
  }
  return null;
}
const y4 = (y) => (String(y).length === 2 ? `20${y}` : String(y));

// "₹1,23,456.70" / "$1,234.50" / "1.234,50" (EU) -> minor units. Returns null for blanks.
export function parseAmount(s) {
  let t = String(s ?? '').replace(/[^\d.,\-()]/g, '');
  if (!t || !/\d/.test(t)) return null;
  const neg = t.startsWith('-') || t.startsWith('(');
  t = t.replace(/[-()]/g, '');
  if (/,\d{2}$/.test(t) && !/\.\d{2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
  else t = t.replace(/,/g, '');
  const v = Math.round(parseFloat(t) * 100);
  if (!Number.isFinite(v)) return null;
  return neg ? -v : v;
}

const find = (hdr, words) => hdr.findIndex((h) => words.some((w) => h.includes(w)));

// Turn a statement grid (array of arrays) into credit rows. Finds the header row itself.
export function creditsFromGrid(grid, { dayFirst = true } = {}) {
  const hi = grid.findIndex((r) => {
    const l = r.map((x) => x.toLowerCase());
    return find(l, ['date']) >= 0 && find(l, ['narration', 'description', 'particular', 'remark', 'details', 'memo', 'reference']) >= 0;
  });
  if (hi < 0) throw new Error('Could not find a header row with a date and a description column.');
  const hdr = grid[hi].map((x) => x.toLowerCase());
  const di = find(hdr, ['value date', 'txn date', 'transaction date', 'date']);
  const ni = find(hdr, ['narration', 'description', 'particular', 'remark', 'details', 'memo']);
  const ci = find(hdr, ['deposit', 'credit', 'cr amount', 'money in', 'paid in']);
  const ai = ci >= 0 ? -1 : find(hdr, ['amount']);
  const ti = find(hdr, ['cr/dr', 'dr/cr', 'type']);
  const out = [];
  for (const r of grid.slice(hi + 1)) {
    const date = parseDate(r[di], dayFirst);
    if (!date) continue;
    let amt = parseAmount(ci >= 0 ? r[ci] : r[ai]);
    if (amt == null) continue;
    if (ti >= 0 && /^d/i.test(r[ti] || '')) continue; // debit
    if (ci < 0 && amt <= 0) continue;
    amt = Math.abs(amt);
    if (amt === 0) continue;
    out.push({ date, amount: amt, narration: r[ni] || '' });
  }
  return out;
}

// PDF statements arrive as text lines (pdf.js in the browser). Deterministic first: a line with a
// date, a description and an amount flagged Cr. Lines that fail go to the LLM fallback (not here).
export function creditsFromLines(lines, { dayFirst = true } = {}) {
  const out = [], unparsed = [];
  for (const line of lines) {
    const m = line.match(/^\s*(\S+(?:\s[A-Za-z]{3}\s\d{2,4})?)\s+(.+?)\s+([\d,]+\.\d{2})\s*(Cr|CR|C)\b/);
    const date = m && parseDate(m[1], dayFirst);
    if (date) out.push({ date, amount: parseAmount(m[3]), narration: m[2].trim() });
    else if (/\d+\.\d{2}/.test(line) && parseDate(line.trim().split(/\s+/)[0], dayFirst)) unparsed.push(line);
  }
  return { credits: out, unparsed };
}

// Forwarded bank alert emails, e.g. HDFC / ICICI / SBI / Chase credit alerts.
export function creditFromAlert(text, today = new Date().toISOString().slice(0, 10)) {
  const t = String(text).replace(/\s+/g, ' ');
  if (!/credit|deposit|received|cr\b/i.test(t) || /debited/i.test(t) && !/credited/i.test(t)) return null;
  const am = t.match(/(?:INR|Rs\.?|₹|USD|\$|EUR|€|GBP|£)\s?([\d,]+(?:\.\d{1,2})?)/i);
  if (!am) return null;
  const dm = t.match(/\b(\d{1,2}[-/.](?:\d{1,2}|[A-Za-z]{3})[-/.]\d{2,4}|\d{4}-\d{2}-\d{2})\b/);
  const info = t.match(/(?:Info:|by|from|VPA|Ref(?:erence)?:?|Remarks?:)\s*([^.]{3,80})/i);
  return {
    date: (dm && parseDate(dm[1])) || today,
    amount: parseAmount(am[1]),
    narration: (info ? info[1] : t.slice(0, 120)).trim(),
  };
}
