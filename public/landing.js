import { matchCredit } from '/lib/match.js';
import { parseCSV, creditsFromGrid } from '/lib/statement.js';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
document.getElementById('yr').textContent = new Date().getFullYear();
const hero = document.querySelector('.hero');

/* ---------- polar grid: payments drift in from every bearing toward one pole ---------- */
{
  const cv = document.getElementById('polar'), ctx = cv.getContext('2d');
  const css = getComputedStyle(document.documentElement);
  const C = [css.getPropertyValue('--flare'), css.getPropertyValue('--glacier'), css.getPropertyValue('--aurora')].map((s) => s.trim());
  let W, H, cx, cy, R, dpr, dots = [], rot = 0;
  const size = () => {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = cv.width = hero.clientWidth * dpr; H = cv.height = hero.clientHeight * dpr;
    cx = W * (innerWidth < 900 ? .5 : .7); cy = H * (innerWidth < 900 ? .78 : .62); R = Math.max(W, H) * .75;
  };
  size(); addEventListener('resize', size);
  const spawn = () => ({ a: Math.random() * Math.PI * 2, r: R * (.6 + Math.random() * .4), v: .0018 + Math.random() * .002, c: C[(Math.random() * 3) | 0], s: 1 + Math.random() * 2.2, trail: [] });
  for (let i = 0; i < 70; i++) { const d = spawn(); d.r *= Math.random(); dots.push(d); }
  const frame = () => {
    ctx.clearRect(0, 0, W, H);
    ctx.save(); ctx.translate(cx, cy);
    // latitude rings, tilted to read as a globe seen from above the pole
    ctx.scale(1, .62);
    for (let i = 1; i <= 14; i++) {
      ctx.beginPath(); ctx.arc(0, 0, (R / 14) * i, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(169,214,229,${i % 3 ? .06 : .14})`; ctx.lineWidth = dpr; ctx.stroke();
    }
    for (let k = 0; k < 24; k++) {
      const a = rot + (k * Math.PI) / 12;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * R, Math.sin(a) * R);
      ctx.strokeStyle = `rgba(169,214,229,${k % 6 ? .05 : .12})`; ctx.stroke();
    }
    for (const d of dots) {
      d.r -= d.r * d.v + .25 * dpr; d.a += .0016;
      const x = Math.cos(d.a + rot) * d.r, y = Math.sin(d.a + rot) * d.r;
      d.trail.push([x, y]); if (d.trail.length > 18) d.trail.shift();
      ctx.beginPath(); d.trail.forEach(([tx, ty], j) => (j ? ctx.lineTo(tx, ty) : ctx.moveTo(tx, ty)));
      ctx.strokeStyle = d.c; ctx.globalAlpha = .35; ctx.lineWidth = d.s * dpr * .6; ctx.stroke();
      ctx.globalAlpha = 1; ctx.fillStyle = d.c; ctx.beginPath(); ctx.arc(x, y, d.s * dpr, 0, Math.PI * 2); ctx.fill();
      if (d.r < 6 * dpr) Object.assign(d, spawn());
    }
    // the pole: the ledger
    ctx.restore();
    ctx.beginPath(); ctx.arc(cx, cy, 7 * dpr, 0, Math.PI * 2); ctx.fillStyle = C[0]; ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy, (14 + Math.sin(performance.now() / 400) * 3) * dpr, 0, Math.PI * 2); ctx.strokeStyle = C[0]; ctx.lineWidth = 1.5 * dpr; ctx.stroke();
    rot += .0004;
    if (!reduce) requestAnimationFrame(frame);
  };
  frame();
}

/* ---------- hanging invoice: verlet rope + CSS 3D card ---------- */
{
  const cv = document.getElementById('rope'), ctx = cv.getContext('2d');
  const card = document.getElementById('hang');
  const N = 16, G = .55, DAMP = .992;
  let W, H, dpr, anchor, seg, pts = [], drag = null, moved = 0, t = 0;
  const scale = () => parseFloat(getComputedStyle(card).getPropertyValue('--s')) || 1;
  const layout = () => {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = hero.clientWidth; H = hero.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    const small = innerWidth < 900;
    anchor = { x: W * (small ? .5 : .72), y: -4 };
    const len = small ? Math.max(H - 470 - 540, 120) : Math.min(H * .3, 260);
    seg = len / (N - 1);
    if (small) anchor.y = 560;
    pts = Array.from({ length: N }, (_, i) => ({ x: anchor.x + i * 3, y: anchor.y + i * seg, ox: anchor.x - 4, oy: anchor.y + i * seg }));
  };
  layout(); addEventListener('resize', layout);

  const step = () => {
    t += 1;
    for (let i = 1; i < N; i++) {
      const p = pts[i], vx = (p.x - p.ox) * DAMP, vy = (p.y - p.oy) * DAMP;
      p.ox = p.x; p.oy = p.y;
      const breeze = reduce ? 0 : Math.sin(t / 90) * .045 * (i / N) + Math.sin(t / 37 + i) * .01;
      p.x += vx + breeze; p.y += vy + G;
    }
    if (drag) { const e = pts[N - 1]; e.x = drag.x; e.y = drag.y; }
    for (let k = 0; k < 14; k++) {
      pts[0].x = anchor.x; pts[0].y = anchor.y;
      for (let i = 0; i < N - 1; i++) {
        const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, diff = (d - seg) / d;
        const wa = i === 0 ? 0 : .5, wb = drag && i + 1 === N - 1 ? 0 : 1 - wa;
        a.x += dx * diff * wa; a.y += dy * diff * wa; b.x -= dx * diff * wb; b.y -= dy * diff * wb;
      }
    }
  };

  const draw = () => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    // twisted cord: two offset strokes
    for (const [w, c] of [[3.2, '#0b1c28'], [1.6, '#a9d6e5']]) {
      ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < N - 1; i++) { const m = pts[i], n = pts[i + 1]; ctx.quadraticCurveTo(m.x, m.y, (m.x + n.x) / 2, (m.y + n.y) / 2); }
      ctx.lineTo(pts[N - 1].x, pts[N - 1].y); ctx.lineWidth = w; ctx.strokeStyle = c; ctx.lineCap = 'round'; ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(anchor.x, Math.max(anchor.y, 0) + 2, 5, 0, Math.PI * 2); ctx.fillStyle = '#8ea4ad'; ctx.fill();
    const e = pts[N - 1], p = pts[N - 3];
    const ang = Math.atan2(e.x - p.x, e.y - p.y);           // rope direction at the clip
    const vx = e.x - e.ox;
    const s = scale();
    const rz = (-ang * 180) / Math.PI * .9, ry = Math.max(-40, Math.min(40, vx * 2.4)), rx = Math.max(-18, Math.min(18, (e.y - e.oy) * -1.5));
    card.style.transform = `translate3d(${e.x - 145}px, ${e.y + 12}px, 0) scale(${s}) rotateZ(${rz}deg) rotateY(${ry}deg) rotateX(${rx}deg)`;
    card.style.transformOrigin = '145px -12px';
    card.style.setProperty('--sheen', `${-60 + ry * 2.5}%`);
  };

  const loop = () => { step(); draw(); requestAnimationFrame(loop); };
  if (reduce) { for (let i = 0; i < 400; i++) step(); draw(); } else loop();

  const at = (ev) => { const r = hero.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top - 12 }; };
  card.addEventListener('pointerdown', (ev) => { card.setPointerCapture(ev.pointerId); drag = at(ev); moved = 0; });
  card.addEventListener('pointermove', (ev) => { if (!drag) return; const n = at(ev); moved += Math.hypot(n.x - drag.x, n.y - drag.y); drag = n; });
  card.addEventListener('pointerup', () => { if (moved < 6) card.classList.toggle('flipped'); drag = null; if (reduce) draw(); });
  card.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); card.classList.toggle('flipped'); } });
  // a little nudge so it is obviously alive
  setTimeout(() => { const e = pts[N - 1]; e.ox = e.x - 14; }, 700);
}

/* ---------- 3D ledger stack follows the pointer ---------- */
{
  const stack = document.getElementById('stack'), stage = document.getElementById('stage');
  stage.addEventListener('pointermove', (e) => {
    const r = stage.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
    stack.style.transform = `rotateX(${58 - y * 16}deg) rotateZ(${-38 + x * 22}deg)`;
  });
  stage.addEventListener('pointerleave', () => { stack.style.transform = ''; });
}

/* ---------- live demo: the real matching engine ---------- */
{
  const invoices = [
    { id: 1, number: 'INV-0042', client_name: 'Acme Solutions', balance: 5000000, subtotal: 4237288, issue_date: '2026-02-28', due_date: '2026-03-15' },
    { id: 2, number: 'INV-0043', client_name: 'Globex Corporation', balance: 1180000, subtotal: 1000000, issue_date: '2026-03-01', due_date: '2026-03-16' },
    { id: 3, number: 'INV-0044', client_name: 'Initech', balance: 250000, subtotal: 211864, issue_date: '2026-03-02', due_date: '2026-03-17' },
    { id: 4, number: 'INV-0045', client_name: 'Initech', balance: 300000, subtotal: 254237, issue_date: '2026-03-03', due_date: '2026-03-18' },
    { id: 5, number: 'INV-0046', client_name: 'Umbrella Health', balance: 777700, subtotal: 659068, issue_date: '2026-03-04', due_date: '2026-03-19' },
    { id: 6, number: 'INV-0047', client_name: 'Wayne Enterprises', balance: 2000000, subtotal: 1694915, issue_date: '2026-03-05', due_date: '2026-03-20' },
  ];
  const inr = (m) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(m / 100);
  const byId = Object.fromEntries(invoices.map((i) => [i.id, i]));
  document.getElementById('open').innerHTML = `<thead><tr><th>No.</th><th>Client</th><th class="r">Due</th></tr></thead><tbody>${invoices.map((i) =>
    `<tr><td class="mono">${i.number}</td><td>${i.client_name}</td><td class="r num">${inr(i.balance)}</td></tr>`).join('')}</tbody>`;
  const METHOD = { reference: ['ref in narration', 'var(--aurora)'], amount_date: ['amount + date', 'var(--glacier)'], name: ['client name', '#ffd27a'], lump_sum: ['lump sum', 'var(--flare)'] };
  const GAP = { exact: 'Exact amount.', fee: 'Short by %s: treated as bank/gateway fee, invoice closed.', tds: 'Short by %s: %r TDS on the taxable value, invoice closed.', partial: 'Short by %s: recorded as a partial payment.', overpaid: 'Overpaid by %s.' };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const run = () => {
    const out = document.getElementById('res');
    let credits;
    try { credits = creditsFromGrid(parseCSV(document.getElementById('csv').value)); }
    catch (e) { out.innerHTML = `<li>${esc(e.message)}</li>`; return; }
    const book = invoices.map((i) => ({ ...i }));
    let hit = 0;
    out.innerHTML = credits.map((c, n) => {
      const m = matchCredit(c, book);
      if (m?.auto) { hit++; for (const a of m.allocations) { const b = book.find((x) => x.id === a.invoice_id); b.balance -= a.amount + (m.gap.type === 'tds' || m.gap.type === 'fee' ? m.gap.short : 0); } }
      if (!m) return `<li style="--i:${n}"><div class="top"><span>${esc(c.date)} · ${inr(c.amount)}</span><span class="chip" style="--c:var(--trench);color:var(--ice)">no match</span></div><div class="why">${esc(c.narration)}<br>Left for you to assign, or ignore.</div></li>`;
      const [label, col] = METHOD[m.method];
      const gap = (GAP[m.gap.type] || '').replace('%s', inr(Math.abs(m.gap.short))).replace('%r', `${(m.gap.rate || 0) * 100}%`);
      return `<li style="--i:${n};--c:${col}"><div class="top"><span>${esc(c.date)} · ${inr(c.amount)}</span><span class="chip">${label}</span></div>
        <div class="why"><b style="color:var(--snow)">${m.allocations.map((a) => byId[a.invoice_id].number).join(' + ')}</b> · ${esc(byId[m.allocations[0].invoice_id].client_name)}<br>
        <span class="mono" style="font-size:.74rem">${esc(c.narration)}</span><br>${gap} ${m.auto ? '' : '<b style="color:#ffd27a">Needs your OK.</b>'}</div>
        <div class="conf" title="confidence ${m.confidence}"><i style="--v:${m.confidence}"></i></div></li>`;
    }).join('') || '<li>No credit lines found.</li>';
    document.getElementById('score').textContent = `${hit}/${credits.length} auto-matched`;
  };
  document.getElementById('run').onclick = run;
  const drop = document.getElementById('drop'), csv = document.getElementById('csv');
  const pick = Object.assign(document.createElement('input'), { type: 'file', accept: '.csv,text/csv' });
  const load = async (f) => { if (f) { csv.value = await f.text(); run(); } };
  pick.onchange = () => load(pick.files[0]);
  drop.onclick = () => pick.click();
  drop.onkeydown = (e) => { if (e.key === 'Enter') pick.click(); };
  drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('on'); };
  drop.ondragleave = () => drop.classList.remove('on');
  drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('on'); load(e.dataTransfer.files[0]); };
  new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { run(); o.disconnect(); } }, { threshold: .3 }).observe(document.getElementById('demo'));
}

/* ---------- currency toggle ---------- */
document.querySelectorAll('.cur button').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('.cur button').forEach((x) => x.setAttribute('aria-pressed', x === b));
  document.querySelectorAll('.amt').forEach((a) => { a.firstChild.textContent = a.dataset[b.dataset.c]; });
}));
