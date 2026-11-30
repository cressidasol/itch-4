// Server-rendered client-facing pages: hosted invoice (print = PDF, rendered on demand) and the client portal.
import { fmt } from './ledger.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const color = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c : '#ff5a36');

const shell = (title, brand, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="robots" content="noindex"><link rel="stylesheet" href="/public/base.css">
<style>
  :root { --flare: ${color(brand)}; }
  body { background: var(--soft); }
  .wrap { max-width: 880px; margin: 0 auto; padding: 32px 16px 80px; }
  .paper { background: #fff; color: #06131d; border-radius: 6px; padding: clamp(20px, 5vw, 56px); box-shadow: 0 1px 0 #0001, 0 30px 60px -30px #06131d55; position: relative; overflow: hidden; }
  .paper::before { content: ''; position: absolute; inset: 0 0 auto 0; height: 6px; background: var(--flare); }
  .top { display: flex; flex-wrap: wrap; gap: 24px; justify-content: space-between; align-items: flex-start; }
  .biz { font-family: var(--display); font-size: clamp(1.6rem, 4vw, 2.3rem); font-variation-settings: 'opsz' 144, 'WONK' 1; }
  .meta { font: 13px/1.6 var(--mono); text-align: right; }
  .kicker { font: 600 11px/1 var(--mono); letter-spacing: .14em; text-transform: uppercase; color: #6d8494; margin: 28px 0 8px; }
  .parties { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 24px; }
  .totals { margin-left: auto; width: min(340px, 100%); margin-top: 16px; font-family: var(--mono); font-size: 14px; }
  .totals div { display: flex; justify-content: space-between; padding: 6px 0; }
  .totals .grand { border-top: 2px solid #06131d; margin-top: 6px; padding-top: 10px; font-weight: 800; font-size: 17px; }
  .stamp { position: absolute; right: 8%; top: 38%; transform: rotate(-14deg); border: 4px solid #13a26a; color: #13a26a; font: 800 clamp(28px, 6vw, 54px)/1 var(--mono); padding: 8px 18px; border-radius: 8px; opacity: .85; letter-spacing: .1em; }
  .bar { display: flex; flex-wrap: wrap; gap: 10px; justify-content: space-between; align-items: center; margin-bottom: 18px; }
  .foot { margin-top: 36px; font-size: 12px; color: #6d8494; display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
  .foot a { color: inherit; }
  .card { background: var(--card); border-radius: var(--r); padding: 20px; }
  @media print { body { background: #fff; } .wrap { padding: 0; max-width: none; } .noprint { display: none !important; } .paper { box-shadow: none; padding: 0; } }
</style></head><body>${body}</body></html>`;

export function invoicePage(acct, inv, taxes, { canPay, justPaid }) {
  const cur = inv.currency;
  const rows = inv.items.map((i) => `<tr><td>${esc(i.description)}</td><td class="mono">${esc(i.hsn)}</td><td class="r num">${i.qty}</td>
    <td class="r num">${fmt(i.unit_price, cur)}</td><td class="r num">${fmt(Math.round(i.qty * i.unit_price), cur)}</td></tr>`).join('');
  const taxRows = inv.tax ? taxes.map((t) => `<div><span>${esc(t.label)}</span><span>${fmt(t.amount, cur)}</span></div>`).join('') : '';
  const isGst = acct.tax_label === 'GST';
  return shell(`${inv.number} · ${acct.business || 'Invoice'}`, acct.brand, `<div class="wrap">
  <div class="bar noprint">
    <span class="pill ${inv.state}">${inv.state}</span>
    <span style="display:flex;gap:8px;flex-wrap:wrap">
      <button class="btn sm ghost" onclick="print()">Download PDF</button>
      ${inv.balance > 0 && canPay ? `<button class="btn sm hot" id="pay">Pay ${fmt(inv.balance, cur)}</button>` : ''}
    </span>
  </div>
  ${justPaid && inv.balance > 0 ? '<p class="noprint card">Thanks. Your payment is processing; this page updates once the gateway confirms it.</p>' : ''}
  <article class="paper">
    ${inv.state === 'paid' ? '<div class="stamp" aria-label="Paid">PAID</div>' : ''}
    <div class="top">
      <div><div class="biz">${esc(acct.business || 'Your business')}</div>
        <div style="white-space:pre-line;font-size:14px;color:#3b5566">${esc(acct.address)}</div>
        ${acct.tax_id ? `<div class="mono" style="font-size:13px;margin-top:6px">${isGst ? 'GSTIN' : 'Tax ID'}: ${esc(acct.tax_id)}</div>` : ''}</div>
      <div class="meta"><div style="font:600 12px var(--mono);letter-spacing:.14em">${isGst ? 'TAX INVOICE' : 'INVOICE'}</div>
        <div style="font-size:22px;font-weight:800">${esc(inv.number)}</div>
        Issued ${esc(inv.issue_date)}<br>Due ${esc(inv.due_date)}${isGst ? `<br>Place of supply: ${esc(inv.client_state || acct.state || '-')}` : ''}</div>
    </div>
    <div class="parties">
      <div><div class="kicker">Billed to</div><strong>${esc(inv.client_name)}</strong><br><span style="font-size:14px">${esc(inv.client_email)}</span>
        ${inv.client_tax_id ? `<div class="mono" style="font-size:13px">${isGst ? 'GSTIN' : 'Tax ID'}: ${esc(inv.client_tax_id)}</div>` : ''}</div>
    </div>
    <div class="kicker">Items</div>
    <div class="scroll-x"><table><thead><tr><th>Description</th><th>${isGst ? 'HSN/SAC' : 'Code'}</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Amount</th></tr></thead><tbody>${rows}</tbody></table></div>
    <div class="totals">
      <div><span>Taxable value</span><span>${fmt(inv.subtotal, cur)}</span></div>${taxRows}
      <div class="grand"><span>Total</span><span>${fmt(inv.total, cur)}</span></div>
      ${inv.paid ? `<div><span>Paid</span><span>-${fmt(inv.paid, cur)}</span></div>` : ''}
      ${inv.written_off ? `<div><span>TDS / fees settled</span><span>-${fmt(inv.written_off, cur)}</span></div>` : ''}
      <div style="font-weight:800"><span>Balance due</span><span>${fmt(inv.balance, cur)}</span></div>
    </div>
    ${inv.notes ? `<div class="kicker">Notes</div><p style="white-space:pre-line;font-size:14px">${esc(inv.notes)}</p>` : ''}
    <div class="foot"><span>Computer-generated invoice. No signature required.</span>
      <a href="/" class="noprint-keep">Billed &amp; reconciled with Ledgerline</a></div>
  </article>
  <p class="noprint" style="text-align:center;margin-top:20px"><a href="${esc(inv.portal_url)}">See all your invoices from ${esc(acct.business || 'this business')}</a></p>
</div>
<script>
  const b = document.getElementById('pay');
  if (b) b.onclick = async () => {
    b.disabled = true; b.textContent = 'Opening checkout…';
    const r = await fetch(location.pathname + '/pay', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    const j = await r.json();
    if (j.url) location.href = j.url; else { b.disabled = false; b.textContent = j.error || 'Try again'; }
  };
  if (new URLSearchParams(location.search).has('print')) addEventListener('load', () => print());
</script>`);
}

export function portalPage(acct, client, invoices) {
  const open = invoices.filter((i) => i.balance > 0);
  const owed = open.reduce((s, i) => s + i.balance, 0);
  const cur = invoices[0]?.currency || acct.currency;
  const rows = invoices.map((i) => `<tr><td class="mono">${esc(i.number)}</td><td>${esc(i.issue_date)}</td><td>${esc(i.due_date)}</td>
    <td class="r num">${fmt(i.total, i.currency)}</td><td class="r num">${fmt(i.balance, i.currency)}</td><td><span class="pill ${i.state}">${i.state}</span></td>
    <td class="r"><a class="btn sm ${i.balance > 0 ? 'hot' : 'ghost'}" href="/i/${esc(i.pay_token)}">${i.balance > 0 ? 'Pay' : 'View'}</a>
    <a class="btn sm ghost" href="/i/${esc(i.pay_token)}?print=1">PDF</a></td></tr>`).join('');
  return shell(`${acct.business || 'Billing'} · ${client.name}`, acct.brand, `<div class="wrap" style="max-width:1000px">
    <p class="kicker" style="margin-top:0">Billing portal</p>
    <h1 style="font-size:clamp(2rem,6vw,3.4rem);font-variation-settings:'opsz' 144,'WONK' 1">${esc(acct.business || 'Your supplier')}</h1>
    <p>Invoices for <strong>${esc(client.name)}</strong>. Download tax PDFs or pay open balances.</p>
    <div class="card" style="display:flex;gap:28px;flex-wrap:wrap;margin:22px 0">
      <div><div class="kicker" style="margin:0 0 6px">Open balance</div><div class="num" style="font-size:2rem;font-weight:800">${fmt(owed, cur)}</div></div>
      <div><div class="kicker" style="margin:0 0 6px">Open invoices</div><div class="num" style="font-size:2rem;font-weight:800">${open.length}</div></div>
    </div>
    <div class="card scroll-x"><table><thead><tr><th>Invoice</th><th>Issued</th><th>Due</th><th class="r">Total</th><th class="r">Balance</th><th>Status</th><th></th></tr></thead>
    <tbody>${rows || '<tr><td colspan="7">No invoices yet.</td></tr>'}</tbody></table></div>
    <p style="font-size:12px;color:var(--muted);margin-top:24px">This private link was sent to ${esc(client.email || client.name)}. Do not forward it.</p>
  </div>`);
}
