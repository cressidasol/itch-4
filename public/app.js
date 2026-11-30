import { parseCSV, creditsFromGrid, creditsFromLines } from '/lib/statement.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const root = $('#root');
let me = null;

async function api(path, opts = {}) {
  const r = await fetch(path, { ...opts, headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) }, body: opts.body && JSON.stringify(opts.body) });
  const j = r.headers.get('content-type')?.includes('json') ? await r.json() : await r.text();
  if (r.status === 401 && !path.startsWith('/api/log')) { me = null; renderAuth(); throw new Error('Signed out'); }
  if (!r.ok) throw new Error(j.error || 'Request failed');
  return j;
}
const money = (m, cur = me?.currency || 'INR') => { try { return new Intl.NumberFormat(cur === 'INR' ? 'en-IN' : 'en-US', { style: 'currency', currency: cur }).format(m / 100); } catch { return (m / 100).toFixed(2); } };
const toast = (msg) => { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 3200); };
const today = () => new Date().toISOString().slice(0, 10);
const safe = (fn) => async (...a) => { try { await fn(...a); } catch (e) { if (e.message !== 'Signed out') toast(e.message); } };

/* ---------------- auth ---------------- */
function renderAuth() {
  const signup = location.pathname === '/signup';
  root.innerHTML = `<div class="auth">
    <div class="side"><a class="mark" href="/"><i></i>Ledgerline</a>
      <h2>${signup ? 'Stop matching<br><em>by hand.</em>' : 'Welcome<br><em>back.</em>'}</h2>
      <p class="mono" style="font-size:.8rem;color:var(--muted);position:relative">14-day free trial · then $25/mo</p><div class="rings"></div></div>
    <form id="f-auth">
      <h1 style="font-size:2.2rem">${signup ? 'Create your account' : 'Sign in'}</h1>
      ${signup ? '<label>Business name<input name="business" required autocomplete="organization"></label>' : ''}
      <label>Email<input name="email" type="email" required autocomplete="email"></label>
      <label>Password ${signup ? '<small>at least 10 characters</small>' : ''}<input name="password" type="password" required minlength="${signup ? 10 : 1}" autocomplete="${signup ? 'new-password' : 'current-password'}"></label>
      ${signup ? `<label>Main currency<select name="currency"><option value="INR">INR · GST invoices</option><option value="USD">USD</option><option value="EUR">EUR</option></select></label>
        <label style="display:flex;gap:10px;align-items:flex-start;font-weight:400"><input type="checkbox" required style="width:auto;margin-top:4px"> <span>I agree to the <a href="/terms" target="_blank">Terms</a>, <a href="/privacy" target="_blank">Privacy Policy</a> and <a href="/refund" target="_blank">Refund Policy</a>.</span></label>` : ''}
      <div class="err" id="auth-err"></div>
      <button class="btn hot" style="justify-content:center">${signup ? 'Start free trial' : 'Sign in'}</button>
      <p class="muted">${signup ? 'Have an account? <a href="/login">Sign in</a>' : 'New here? <a href="/signup">Create an account</a>'}</p>
    </form></div>`;
  $('#f-auth').onsubmit = async (e) => {
    e.preventDefault();
    try {
      await api(signup ? '/api/signup' : '/api/login', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) });
      history.replaceState(null, '', '/app'); boot();
    } catch (err) { $('#auth-err').textContent = err.message; }
  };
}

/* ---------------- shell ---------------- */
const VIEWS = { overview: 'Overview', invoices: 'Invoices', reconcile: 'Reconcile', clients: 'Clients', integrations: 'Integrations', reminders: 'Reminders', settings: 'Settings' };
let counts = {};

function shell(view) {
  root.innerHTML = `<div class="shell"><aside>
    <a class="mark" href="/" style="color:var(--ice)"><i></i>Ledgerline</a>
    <nav>${Object.entries(VIEWS).map(([k, v]) => `<a href="#${k}" class="${k === view ? 'on' : ''}">${v}${counts[k] ? `<b>${counts[k]}</b>` : ''}</a>`).join('')}</nav>
    <div class="who"><span>${esc(me.business || me.email)}</span><button id="logout">Sign out</button></div>
  </aside><main id="main"></main></div>`;
  $('#logout').onclick = safe(async () => { await api('/api/logout', { method: 'POST', body: {} }); location.href = '/'; });
}

async function route() {
  const view = (location.hash.slice(1) || 'overview').split('?')[0];
  shell(VIEWS[view] ? view : 'overview');
  try { await (R[view] || R.overview)($('#main')); } catch (e) { if (e.message !== 'Signed out') $('#main').innerHTML = `<div class="card">${esc(e.message)}</div>`; }
}
addEventListener('hashchange', route);

async function boot() {
  try { me = await api('/api/me'); } catch { return; }
  route();
}

const head = (title, sub, actions = '') => `<div class="head"><div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div><div class="row">${actions}</div></div>`;

/* ---------------- views ---------------- */
const R = {};

R.overview = async (el) => {
  const [inv, ev, lines] = await Promise.all([api('/api/invoices'), api('/api/events'), api('/api/bank-lines')]);
  const live = inv.filter((i) => i.state !== 'void');
  const open = live.filter((i) => i.balance > 0);
  const overdue = open.filter((i) => i.overdue);
  const since = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const recent = live.filter((i) => i.issue_date >= since);
  const auto = lines.filter((l) => l.status === 'matched').length;
  counts = { reconcile: lines.filter((l) => l.status === 'suggested' || l.status === 'unmatched').length || 0, invoices: overdue.length || 0 };
  shell('overview'); el = $('#main');
  const late = (i) => Math.floor((Date.now() - Date.parse(i.due_date)) / 86400000);
  const buckets = [['Current', '#a9d6e5', open.filter((i) => !i.overdue)], ['1–30', '#ffd27a', overdue.filter((i) => late(i) <= 30)], ['31–60', '#ff9a6b', overdue.filter((i) => late(i) > 30 && late(i) <= 60)], ['60+', '#ff5a36', overdue.filter((i) => late(i) > 60)]]
    .map(([l, c, xs]) => [l, c, xs.reduce((s, i) => s + i.balance, 0)]);
  const total = buckets.reduce((s, b) => s + b[2], 0) || 1;
  const label = { 'invoice.created': 'Invoice created', 'payment.applied': 'Payment applied', 'bank.ingested': 'Statement processed', 'webhook.received': 'Webhook', 'webhook.rejected': 'Webhook rejected', 'invoice.voided': 'Voided', 'email.ignored': 'Email ignored' };
  const detail = (e) => e.kind === 'payment.applied' ? `${esc(e.data.number)} · ${money(e.data.amount)} via ${e.data.channel}${e.data.adjustment ? ` · ${e.data.adjustment_type?.toUpperCase()} ${money(e.data.adjustment)}` : ''}`
    : e.kind === 'bank.ingested' ? `${e.data.added} new lines · ${e.data.matched} matched · ${e.data.suggested} to review`
    : e.kind.startsWith('webhook') ? `${esc(e.data.gateway)} ${esc(e.data.reason || e.data.external_id || '')}` : esc(e.data.number || '');
  el.innerHTML = head(`Good ${new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 18 ? 'afternoon' : 'evening'}, <em>${esc((me.business || '').split(' ')[0] || 'there')}</em>`,
    'Everything owed to you, and everything that already came in.', '<a class="btn ghost" href="#reconcile">Upload statement</a><a class="btn hot" href="#invoices?new">New invoice</a>') + `
    <div class="kpis">
      <div class="kpi"><div class="card"><div class="l">Outstanding</div><div class="v">${money(open.reduce((s, i) => s + i.balance, 0))}</div><div class="s">${open.length} open invoices</div></div></div>
      <div class="kpi"><div class="card" style="box-shadow:inset 0 -4px var(--flare)"><div class="l">Overdue</div><div class="v">${money(overdue.reduce((s, i) => s + i.balance, 0))}</div><div class="s">${overdue.length} invoices · reminders on</div></div></div>
      <div class="kpi"><div class="card"><div class="l">Invoiced, 30 days</div><div class="v">${money(recent.reduce((s, i) => s + i.total, 0))}</div><div class="s">${recent.length} invoices</div></div></div>
      <div class="kpi"><div class="card"><div class="l">Bank lines auto-matched</div><div class="v">${lines.length ? Math.round((auto / lines.length) * 100) : 0}%</div><div class="s">${auto} of ${lines.length} credits</div></div></div>
    </div>
    <div class="grid2">
      <div class="card"><h3 style="font-size:1.3rem">Receivables by age</h3>
        <div class="aging">${buckets.map(([l, c, v]) => v ? `<div style="background:${c};flex:${v / total}" title="${l}: ${money(v)}">${l}</div>` : '').join('') || '<div style="flex:1;background:var(--soft);color:var(--muted)">Nothing owed</div>'}</div>
        <div class="row" style="justify-content:space-between">${buckets.map(([l, c, v]) => `<span style="font-size:.82rem"><span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${c};margin-right:6px"></span>${l} <b class="num">${money(v)}</b></span>`).join('')}</div>
        <h3 style="font-size:1.3rem;margin-top:26px">Most overdue</h3>
        <table><tbody>${overdue.sort((a, b) => a.due_date.localeCompare(b.due_date)).slice(0, 6).map((i) => `<tr><td class="mono">${esc(i.number)}</td><td>${esc(i.client_name)}</td><td class="muted">${late(i)}d late</td><td class="r num">${money(i.balance, i.currency)}</td></tr>`).join('') || '<tr><td class="muted">No overdue invoices.</td></tr>'}</tbody></table>
      </div>
      <div class="card"><h3 style="font-size:1.3rem;margin-bottom:10px">Ledger activity</h3>
        <ul class="feed">${ev.slice(0, 14).map((e) => `<li><time>${esc(e.at.slice(5, 16))}</time><span><b>${label[e.kind] || esc(e.kind)}</b> · ${detail(e)}</span></li>`).join('') || '<li><span class="muted">Nothing yet. Create an invoice or connect a gateway.</span></li>'}</ul>
      </div>
    </div>`;
};

R.invoices = async (el) => {
  const all = await api('/api/invoices');
  let filter = 'all';
  const draw = () => {
    const rows = all.filter((i) => filter === 'all' || i.state === filter);
    $('#inv-body').innerHTML = rows.map((i) => `<tr>
      <td class="mono"><a href="${esc(i.pay_url)}" target="_blank">${esc(i.number)}</a></td>
      <td>${esc(i.client_name)}<div class="muted">${esc(i.client_email)}</div></td>
      <td>${esc(i.issue_date)}<div class="muted">due ${esc(i.due_date)}</div></td>
      <td class="r num">${money(i.total, i.currency)}</td><td class="r num">${money(i.balance, i.currency)}</td>
      <td><span class="pill ${i.state}">${i.state}</span><div class="muted mono" style="font-size:.7rem;margin-top:4px">${esc(i.source)}</div></td>
      <td class="r" style="white-space:nowrap">
        ${i.balance > 0 ? `<button class="btn sm ghost" data-pay="${i.id}">Payment</button> <button class="btn sm ghost" data-send="${i.id}">Send</button>` : ''}
        <a class="btn sm ghost" href="${esc(i.pay_url)}?print=1" target="_blank">PDF</a>
        ${!i.paid && i.state !== 'void' ? `<button class="btn sm ghost" data-void="${i.id}" aria-label="Void ${esc(i.number)}">Void</button>` : ''}
      </td></tr>`).join('') || `<tr><td colspan="7"><div class="empty"><b>No invoices here</b>Create one, upload a CSV, or connect a gateway and they appear on their own.</div></td></tr>`;
  };
  el.innerHTML = head('Invoices', 'Manual, API, CSV and gateway invoices, all in one list.',
    '<button class="btn ghost" id="bulk">Bulk CSV upload</button><button class="btn hot" id="new">New invoice</button>') + `
    <div class="row" style="justify-content:space-between;margin-bottom:12px"><div class="tabs" id="tabs">${['all', 'open', 'overdue', 'partial', 'paid', 'void'].map((t) => `<button aria-pressed="${t === 'all'}" data-t="${t}">${t} <span class="muted">${t === 'all' ? all.length : all.filter((i) => i.state === t).length}</span></button>`).join('')}</div>
      <a class="btn sm ghost" href="/api/export.csv">Export for accountant</a></div>
    <div class="card scroll-x"><table><thead><tr><th>No.</th><th>Client</th><th>Dates</th><th class="r">Total</th><th class="r">Balance</th><th>Status</th><th></th></tr></thead><tbody id="inv-body"></tbody></table></div>
    <p class="muted" style="margin-top:14px">Bulk CSV columns: <span class="mono">client_name, client_email, client_state, client_tax_id, description, hsn, qty, unit_price, issue_date, due_days, number</span>. Rows with the same number become one invoice.</p>`;
  draw();
  $('#tabs').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; filter = b.dataset.t; $('#tabs').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); draw(); };
  $('#new').onclick = () => openInvoice();
  if (location.hash.includes('new')) openInvoice();
  $('#bulk').onclick = () => pickFile('.csv', safe(async (f) => {
    const grid = parseCSV(await f.text()), hdr = grid[0].map((h) => h.toLowerCase().trim());
    const get = (r, k) => r[hdr.indexOf(k)] ?? '';
    const byNo = new Map();
    grid.slice(1).forEach((r, n) => {
      const key = get(r, 'number') || `row${n}`;
      if (!byNo.has(key)) byNo.set(key, { number: get(r, 'number') || undefined, issue_date: get(r, 'issue_date') || undefined, due_days: Number(get(r, 'due_days')) || 15, source: 'csv',
        client: { name: get(r, 'client_name'), email: get(r, 'client_email'), state: get(r, 'client_state'), tax_id: get(r, 'client_tax_id') }, items: [] });
      byNo.get(key).items.push({ description: get(r, 'description'), hsn: get(r, 'hsn'), qty: Number(get(r, 'qty')) || 1, unit_price: Number(String(get(r, 'unit_price')).replace(/,/g, '')) });
    });
    const r = await api('/api/invoices', { method: 'POST', body: { invoices: [...byNo.values()] } });
    toast(`${r.created} invoices created${r.errors.length ? `, ${r.errors.length} rows failed: ${r.errors[0].error}` : ''}`);
    route();
  }));
  el.onclick = safe(async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.send) { await api(`/api/invoices/${b.dataset.send}/send`, { method: 'POST', body: {} }); toast('Invoice email queued'); }
    if (b.dataset.void && confirm('Void this invoice? It stays in your records but is no longer owed.')) { await api(`/api/invoices/${b.dataset.void}/void`, { method: 'POST', body: {} }); route(); }
    if (b.dataset.pay) {
      const i = all.find((x) => x.id === Number(b.dataset.pay));
      const d = $('#dlg-pay'), f = $('#f-pay');
      $('#pay-for').textContent = `${i.number} · ${i.client_name} · balance ${money(i.balance, i.currency)}`;
      f.amount.value = (i.balance / 100).toFixed(2); f.date.value = today(); f.reference.value = '';
      d.showModal();
      d.onclose = safe(async () => { if (d.returnValue !== 'ok') return; await api(`/api/invoices/${i.id}/payments`, { method: 'POST', body: Object.fromEntries(new FormData(f)) }); toast('Payment recorded'); route(); });
    }
  });
};

function openInvoice() {
  const d = $('#dlg-invoice'), f = $('#f-invoice'), items = $('#items');
  f.reset(); f.issue_date.value = today(); items.innerHTML = '';
  const line = () => {
    const div = document.createElement('div'); div.className = 'f4';
    div.innerHTML = `<label>Description<input data-k="description" required></label><label>${me.tax_label === 'GST' ? 'HSN/SAC' : 'Code'}<input data-k="hsn"></label><label>Qty<input data-k="qty" type="number" value="1" min="0" step="any"></label><label>Unit price<input data-k="unit_price" type="number" min="0" step="0.01" required></label><button type="button" class="btn sm ghost" aria-label="Remove line">×</button>`;
    div.querySelector('button').onclick = () => { if (items.children.length > 1) div.remove(); sum(); };
    items.append(div);
  };
  const read = () => [...items.children].map((r) => Object.fromEntries([...r.querySelectorAll('input')].map((i) => [i.dataset.k, i.value])));
  const sum = () => { const s = read().reduce((t, i) => t + (Number(i.qty) || 0) * (Number(i.unit_price) || 0), 0) * 100; $('#inv-total').textContent = `${money(s)} + ${me.tax_label} ${me.tax_rate}% = ${money(Math.round(s * (1 + me.tax_rate / 100)))}`; };
  line(); sum();
  items.oninput = sum;
  $('#add-item').onclick = () => { line(); sum(); };
  d.showModal();
  d.onclose = safe(async () => {
    if (d.returnValue !== 'ok') return;
    const v = Object.fromEntries(new FormData(f));
    const inv = await api('/api/invoices', { method: 'POST', body: { client: { name: v.name, email: v.email, tax_id: v.tax_id, state: v.state }, items: read(), issue_date: v.issue_date, due_days: Number(v.due_days), notes: v.notes } });
    toast(`${inv.number} created`);
    location.hash = 'invoices';
    route();
  });
}

function pickFile(accept, fn) {
  const i = Object.assign(document.createElement('input'), { type: 'file', accept });
  i.onchange = () => i.files[0] && fn(i.files[0]);
  i.click();
}
const loadScript = (src) => new Promise((ok, fail) => { const s = Object.assign(document.createElement('script'), { src, onload: ok, onerror: fail }); document.head.append(s); });

// Parse a statement on the user's device; only clean credit rows go to the server.
async function statementRows(file, dayFirst) {
  const name = file.name.toLowerCase();
  if (name.endsWith('.csv') || name.endsWith('.txt')) return { credits: creditsFromGrid(parseCSV(await file.text()), { dayFirst }), unparsed: [] };
  if (/\.xlsx?$/.test(name)) {
    if (!window.XLSX) await loadScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js');
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: false, raw: false });
    const grid = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: '' }).map((r) => r.map((c) => String(c).trim()));
    return { credits: creditsFromGrid(grid, { dayFirst }), unparsed: [] };
  }
  if (name.endsWith('.pdf')) {
    if (!window.pdfjsLib) await loadScript('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js');
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
    const lines = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      const items = (await (await pdf.getPage(p)).getTextContent()).items;
      const rows = new Map();
      for (const it of items) { const y = Math.round(it.transform[5] / 3); (rows.get(y) || rows.set(y, []).get(y)).push(it); }
      [...rows.entries()].sort((a, b) => b[0] - a[0]).forEach(([, xs]) => lines.push(xs.sort((a, b) => a.transform[4] - b.transform[4]).map((x) => x.str).join(' ').replace(/\s+/g, ' ')));
    }
    return creditsFromLines(lines, { dayFirst });
  }
  throw new Error('Use a CSV, Excel or PDF statement.');
}

R.reconcile = async (el) => {
  const [lines, inv] = await Promise.all([api('/api/bank-lines'), api('/api/invoices')]);
  const byId = Object.fromEntries(inv.map((i) => [i.id, i]));
  let filter = lines.some((l) => l.status === 'suggested') ? 'suggested' : 'all';
  const why = (l) => {
    const m = l.match; if (!m) return '<span class="muted">No confident match. Assign it, or ignore it.</span>';
    const nos = m.allocations.map((a) => esc(byId[a.invoice_id]?.number || '#' + a.invoice_id)).join(' + ');
    const method = { reference: 'reference in narration', amount_date: 'amount + date', name: 'client name', lump_sum: 'lump sum', manual: 'assigned by you' }[m.method];
    const gap = m.gap?.type === 'tds' ? ` · ${m.gap.rate * 100}% TDS ${money(m.gap.short)}` : m.gap?.type === 'fee' ? ` · fee ${money(m.gap.short)}` : m.gap?.type === 'partial' ? ` · partial, ${money(m.gap.short)} left` : '';
    return `<b>${nos}</b> <span class="muted">by ${method} · ${Math.round(m.confidence * 100)}%${gap}</span>`;
  };
  const draw = () => {
    $('#lines').innerHTML = lines.filter((l) => filter === 'all' || l.status === filter).map((l) => `<tr>
      <td class="mono" style="white-space:nowrap">${esc(l.date)}</td><td><span class="mono" style="font-size:.82rem">${esc(l.narration)}</span><div style="margin-top:4px">${why(l)}</div></td>
      <td class="r num">${money(l.amount)}</td><td><span class="pill ${l.status}">${l.status}</span><div class="muted mono" style="font-size:.7rem;margin-top:4px">${esc(l.source)}</div></td>
      <td class="r" style="white-space:nowrap">${l.status === 'suggested' ? `<button class="btn sm hot" data-ok="${l.id}">Confirm</button> ` : ''}
        ${['suggested', 'unmatched'].includes(l.status) ? `<button class="btn sm ghost" data-assign="${l.id}">Assign</button> <button class="btn sm ghost" data-ignore="${l.id}">Ignore</button>` : ''}</td></tr>`).join('')
      || '<tr><td colspan="5"><div class="empty"><b>Nothing to show</b>Upload a statement above.</div></td></tr>';
  };
  el.innerHTML = head('Reconcile', 'Bank credits matched against open invoices: reference first, then amount and date, then client name.',
    '<button class="btn ghost" id="rematch">Re-run matcher</button>') + `
    <div class="drop" id="drop" tabindex="0" role="button"><h3>Drop a bank statement</h3><p>CSV, Excel or PDF. Parsed on your device; only the credit lines are sent. Duplicates are skipped.</p>
      <label style="display:inline-flex;gap:8px;align-items:center;font-weight:400;margin-top:12px" onclick="event.stopPropagation()"><input type="checkbox" id="us" style="width:auto"> Dates are month-first (US banks)</label></div>
    <div class="card" style="margin:14px 0"><div class="copy"><span class="muted" style="white-space:nowrap">Or forward bank alert emails to</span><code>${esc(me.inbound_email)}</code><button class="btn sm ghost" data-copy="${esc(me.inbound_email)}">Copy</button></div></div>
    <div class="tabs" id="tabs" style="margin-bottom:12px">${['all', 'suggested', 'unmatched', 'matched', 'ignored'].map((t) => `<button aria-pressed="${t === filter}" data-t="${t}">${t} <span class="muted">${t === 'all' ? lines.length : lines.filter((l) => l.status === t).length}</span></button>`).join('')}</div>
    <div class="card scroll-x"><table><thead><tr><th>Date</th><th>Narration · match</th><th class="r">Credit</th><th>Status</th><th></th></tr></thead><tbody id="lines"></tbody></table></div>`;
  draw();
  const drop = $('#drop');
  const handle = safe(async (f) => {
    toast(`Reading ${f.name}…`);
    const { credits, unparsed } = await statementRows(f, !$('#us').checked);
    if (!credits.length) throw new Error('No credit lines found in that file.');
    const r = await api('/api/bank-lines', { method: 'POST', body: { lines: credits, source: f.name.split('.').pop() } });
    toast(`${r.added} new credits · ${r.matched} auto-matched · ${r.suggested} to review${r.duplicates ? ` · ${r.duplicates} already seen` : ''}${unparsed.length ? ` · ${unparsed.length} PDF lines unreadable` : ''}`);
    route();
  });
  drop.onclick = () => pickFile('.csv,.txt,.xls,.xlsx,.pdf', handle);
  drop.onkeydown = (e) => { if (e.key === 'Enter') drop.click(); };
  drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('on'); };
  drop.ondragleave = () => drop.classList.remove('on');
  drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('on'); if (e.dataTransfer.files[0]) handle(e.dataTransfer.files[0]); };
  $('#tabs').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; filter = b.dataset.t; $('#tabs').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); draw(); };
  $('#rematch').onclick = safe(async () => { const r = await api('/api/bank-lines/rematch', { method: 'POST', body: {} }); toast(`${r.matched} matched · ${r.suggested} suggested`); route(); });
  el.onclick = safe(async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.copy) { await navigator.clipboard.writeText(b.dataset.copy); toast('Copied'); }
    if (b.dataset.ok) { await api(`/api/bank-lines/${b.dataset.ok}/confirm`, { method: 'POST', body: {} }); toast('Matched'); route(); }
    if (b.dataset.ignore) { await api(`/api/bank-lines/${b.dataset.ignore}/ignore`, { method: 'POST', body: {} }); route(); }
    if (b.dataset.assign) {
      const l = lines.find((x) => x.id === Number(b.dataset.assign));
      const open = inv.filter((i) => i.balance > 0);
      $('#assign-line').textContent = `${l.date} · ${money(l.amount)} · ${l.narration}`;
      $('#assign-list').innerHTML = open.map((i) => `<label style="display:flex;gap:10px;align-items:center;font-weight:400;padding:8px;border-radius:8px;background:var(--soft)"><input type="checkbox" value="${i.id}" style="width:auto">
        <span class="mono">${esc(i.number)}</span><span style="flex:1">${esc(i.client_name)}</span><span class="num">${money(i.balance, i.currency)}</span></label>`).join('') || '<p class="muted">No open invoices.</p>';
      const d = $('#dlg-assign'); d.showModal();
      d.onclose = safe(async () => {
        if (d.returnValue !== 'ok') return;
        const ids = [...$('#assign-list').querySelectorAll('input:checked')].map((x) => Number(x.value));
        if (!ids.length) return;
        await api(`/api/bank-lines/${l.id}/confirm`, { method: 'POST', body: { invoice_ids: ids } }); toast('Applied'); route();
      });
    }
  });
};

R.clients = async (el) => {
  const cs = await api('/api/clients');
  el.innerHTML = head('Clients', 'Each client has a private portal link to see invoices, download PDFs and pay.') + `
    <div class="card scroll-x"><table><thead><tr><th>Client</th><th>Tax ID</th><th>State</th><th class="r">Invoices</th><th class="r">Balance</th><th>Portal</th></tr></thead><tbody>
    ${cs.map((c) => `<tr><td><b>${esc(c.name)}</b><div class="muted">${esc(c.email)}</div></td><td class="mono">${esc(c.tax_id)}</td><td>${esc(c.state)}</td><td class="r num">${c.invoices}</td><td class="r num">${money(c.balance)}</td>
      <td style="white-space:nowrap"><a class="btn sm ghost" href="${esc(c.portal_url)}" target="_blank">Open</a> <button class="btn sm ghost" data-copy="${esc(c.portal_url)}">Copy link</button></td></tr>`).join('')
      || '<tr><td colspan="6"><div class="empty"><b>No clients yet</b>Clients are created with their first invoice.</div></td></tr>'}</tbody></table></div>`;
  el.onclick = safe(async (e) => { const b = e.target.closest('[data-copy]'); if (b) { await navigator.clipboard.writeText(b.dataset.copy); toast('Portal link copied'); } });
};

R.integrations = async (el) => {
  const GW = [
    ['stripe', 'Stripe', 'Webhook events: checkout.session.completed, payment_intent.succeeded. The secret key also powers “Pay” on hosted invoices.', [['stripe_webhook_secret', 'Webhook signing secret', 'whsec_…'], ['stripe_secret_key', 'Secret key (for pay links)', 'sk_live_…']]],
    ['razorpay', 'Razorpay', 'Webhook events: payment.captured, payment_link.paid. Key ID + secret create UPI / net banking / card pay links.', [['razorpay_webhook_secret', 'Webhook secret', ''], ['razorpay_key_id', 'Key ID', 'rzp_live_…'], ['razorpay_key_secret', 'Key secret', '']]],
    ['cashfree', 'Cashfree', 'Webhook event: PAYMENT_SUCCESS_WEBHOOK (2023-08-01 API).', [['cashfree_secret', 'Client secret', '']]],
    ['paypal', 'PayPal', 'Webhook event: PAYMENT.CAPTURE.COMPLETED. We verify each event with PayPal.', [['paypal_client_id', 'Client ID', ''], ['paypal_secret', 'Secret', ''], ['paypal_webhook_id', 'Webhook ID', '']]],
  ];
  el.innerHTML = head('Integrations', 'Paste each URL into your gateway’s webhook settings, then save its secret here. Secrets are encrypted at rest and never shown again.') + `
    <div class="grid2">
    ${GW.map(([k, name, help, fields]) => `<form class="card gw" data-gw="${k}"><h3>${name} <span class="pill ${fields.every(([f]) => me.connected[f]) ? 'paid' : 'void'}">${fields.every(([f]) => me.connected[f]) ? 'connected' : 'not set'}</span></h3>
      <div class="copy"><code>${esc(me.webhooks[k])}</code><button type="button" class="btn sm ghost" data-copy="${esc(me.webhooks[k])}">Copy</button></div>
      <p class="muted" style="margin:0">${help}</p>
      ${fields.map(([f, l, ph]) => `<label>${l} ${me.connected[f] ? '<small>saved · type to replace</small>' : ''}<input name="${f}" type="password" autocomplete="off" placeholder="${me.connected[f] ? '••••••••' : ph}"></label>`).join('')}
      <button class="btn sm hot" style="justify-self:start">Save ${name}</button></form>`).join('')}
    <div class="card gw"><h3>Any website <span class="pill paid">ready</span></h3>
      <div class="copy"><code>${esc(me.webhooks.universal)}</code><button type="button" class="btn sm ghost" data-copy="${esc(me.webhooks.universal)}">Copy</button></div>
      <p class="muted" style="margin:0">POST JSON <span class="mono">{order_id, amount, currency, customer:{name,email}, invoice_ref?}</span> with header <span class="mono">X-Ledgerline-Signature</span> = hex HMAC-SHA256 of the body using this secret:</p>
      <div class="copy"><code>${esc(me.webhook_secret)}</code><button type="button" class="btn sm ghost" data-copy="${esc(me.webhook_secret)}">Copy</button></div>
      <a href="/docs" class="muted">Code samples →</a></div>
    </div>`;
  el.onclick = safe(async (e) => { const b = e.target.closest('[data-copy]'); if (b) { await navigator.clipboard.writeText(b.dataset.copy); toast('Copied'); } });
  el.querySelectorAll('form[data-gw]').forEach((f) => f.onsubmit = safe(async (e) => {
    e.preventDefault();
    const secrets = Object.fromEntries([...new FormData(f)].filter(([, v]) => v));
    if (!Object.keys(secrets).length) return toast('Nothing to save');
    me = await api('/api/me', { method: 'PATCH', body: { secrets } }); toast('Saved'); route();
  }));
};

R.reminders = async (el) => {
  const out = await api('/api/outbox');
  el.innerHTML = head('Reminders', 'Overdue invoices get emails on these days after the due date. They stop as soon as the invoice is paid.', '<button class="btn ghost" id="run">Run now</button>') + `
    <form class="card row" id="f-dun" style="margin-bottom:18px;align-items:end">
      <label style="flex:1;min-width:220px">Days after due date <small>comma separated, up to 6</small><input name="dunning" value="${esc(me.dunning.join(', '))}"></label>
      <label style="flex:1;min-width:220px">Send from <small>verified sender on your domain</small><input name="from_email" type="email" value="${esc(me.from_email)}" placeholder="billing@yourcompany.com"></label>
      <button class="btn hot">Save</button></form>
    <div class="card scroll-x"><h3 style="font-size:1.3rem;margin-bottom:8px">Outbox</h3><table><thead><tr><th>When</th><th>To</th><th>Subject</th><th>Kind</th><th>Status</th></tr></thead><tbody>
    ${out.map((m) => `<tr><td class="mono" style="font-size:.78rem;white-space:nowrap">${esc(m.created_at)}</td><td>${esc(m.to_addr)}</td><td>${esc(m.subject)}</td><td class="mono">${esc(m.kind)}</td><td><span class="pill ${m.status === 'sent' ? 'paid' : m.status === 'failed' ? 'overdue' : 'open'}" title="${esc(m.error || '')}">${esc(m.status)}</span></td></tr>`).join('')
      || '<tr><td colspan="5"><div class="empty"><b>No emails yet</b>Receipts, invoices and reminders show up here.</div></td></tr>'}</tbody></table></div>`;
  $('#f-dun').onsubmit = safe(async (e) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.target));
    me = await api('/api/me', { method: 'PATCH', body: { dunning: v.dunning.split(/[\s,]+/).filter(Boolean).map(Number), from_email: v.from_email } });
    toast('Saved');
  });
  $('#run').onclick = safe(async () => { const r = await api('/api/dunning/run', { method: 'POST', body: {} }); toast(`${r.queued} reminders queued`); route(); });
};

R.settings = async (el) => {
  el.innerHTML = head('Settings', 'What appears on your invoices.') + `
    <div class="grid2"><form class="card" id="f-set" style="display:grid;gap:12px">
      <div class="f2">
        <label>Business name<input name="business" value="${esc(me.business)}"></label>
        <label>${me.tax_label === 'GST' ? 'GSTIN' : 'Tax ID'}<input name="tax_id" value="${esc(me.tax_id)}"></label>
        <label>State <small>for place of supply</small><input name="state" value="${esc(me.state)}"></label>
        <label>Currency<select name="currency">${['INR', 'USD', 'EUR', 'GBP', 'AUD', 'CAD', 'SGD', 'AED'].map((c) => `<option ${c === me.currency ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
        <label>Tax label<select name="tax_label">${['GST', 'VAT', 'Sales tax', 'Tax'].map((c) => `<option ${c === me.tax_label ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
        <label>Default tax rate %<input name="tax_rate" type="number" step="0.01" min="0" value="${me.tax_rate}"></label>
      </div>
      <label>Address<textarea name="address" rows="3">${esc(me.address)}</textarea></label>
      <label style="max-width:200px">Brand colour<input name="brand" type="color" value="${esc(me.brand)}" style="height:44px;padding:4px"></label>
      <button class="btn hot" style="justify-self:start">Save</button></form>
      <div style="display:grid;gap:18px;align-content:start">
        <div class="card gw"><h3>API key</h3><p class="muted" style="margin:0">Send as <span class="mono">Authorization: Bearer …</span>. Keep it on your server.</p>
          <div class="copy"><code id="key">${esc(me.api_key)}</code><button class="btn sm ghost" data-copy="${esc(me.api_key)}">Copy</button></div>
          <button class="btn sm ghost" id="rotate" style="justify-self:start">Rotate key</button></div>
        <div class="card gw"><h3>Export</h3><p class="muted" style="margin:0">Every invoice with taxable value, CGST/SGST/IGST, paid and TDS settled. Hand it to your accountant.</p>
          <a class="btn sm ghost" href="/api/export.csv" style="justify-self:start">Download CSV</a></div>
        <div class="card gw" style="box-shadow:inset 0 0 0 1.5px var(--flare)"><h3>Delete account</h3><p class="muted" style="margin:0">Permanently deletes your business profile, clients, invoices, payments, bank lines and saved gateway keys. Export first if you need records. <a href="/delete-account">What happens</a>.</p>
          <button class="btn sm ghost" id="del" style="justify-self:start;color:var(--flare);border-color:var(--flare)">Delete account</button></div>
      </div></div>`;
  $('#f-set').onsubmit = safe(async (e) => { e.preventDefault(); me = await api('/api/me', { method: 'PATCH', body: Object.fromEntries(new FormData(e.target)) }); toast('Saved'); });
  $('#del').onclick = safe(async () => {
    const pw = prompt('This permanently deletes your account and all its data. It cannot be undone. Enter your password to confirm:');
    if (!pw) return;
    await api('/api/me/delete', { method: 'POST', body: { password: pw } });
    location.href = '/';
  });
  $('#rotate').onclick = safe(async () => { if (!confirm('Rotate the API key? Integrations using the old key stop working immediately.')) return; me = await api('/api/me', { method: 'PATCH', body: { rotate_api_key: true } }); route(); });
  el.onclick = safe(async (e) => { const b = e.target.closest('[data-copy]'); if (b) { await navigator.clipboard.writeText(b.dataset.copy); toast('Copied'); } });
};

if (['/login', '/signup'].includes(location.pathname)) { api('/api/me').then((m) => { me = m; history.replaceState(null, '', '/app'); route(); }).catch(() => renderAuth()); }
else boot();
