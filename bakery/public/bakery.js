// Shared bits for the shop pages: menu (from /api/menu), basket (localStorage), header/footer, cards, floaters.
let CATS = [], ITEMS = [], SLOTS = [], CLOSED = [], byId = {};
const money = (n) => '£' + Number(n).toFixed(2);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// Unsplash photos get resized by their CDN; uploads are served as-is
const pic = (url, w = 600, h) => /^https:\/\/images\.unsplash\.com\/[^?]+$/.test(url) ? `${url}?w=${w}${h ? `&h=${h}` : ''}&q=72&auto=format&fit=crop` : url;
const api = async (path, body) => {
  const r = await fetch(path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Something went wrong. Please try again.');
  return d;
};
const menuReady = api('/api/menu').then((d) => {
  ({ cats: CATS, items: ITEMS, slots: SLOTS, closed_days: CLOSED } = d);
  byId = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
  renderCount();
}).catch(() => toast('Could not load the menu. Please refresh.'));

// ---------- storage ----------
const store = (key) => ({
  get: () => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } },
  set: (v) => localStorage.setItem(key, JSON.stringify(v)),
});
const basketStore = store('cg-basket');
const basket = {
  get: () => Object.fromEntries(Object.entries(basketStore.get()).filter(([id]) => byId[id]?.in_stock)), // drop removed / sold-out items
  set(b) { basketStore.set(b); renderCount(); document.dispatchEvent(new Event('basket')); },
  add(id, d) { const b = this.get(); b[id] = Math.max(0, (b[id] || 0) + d); if (!b[id]) delete b[id]; this.set(b); return b[id] || 0; },
  count() { return Object.values(this.get()).reduce((s, n) => s + n, 0); },
  subtotal() { const b = this.get(); return Object.entries(b).reduce((s, [id, n]) => s + byId[id].price * n, 0); },
};

// ---------- chrome ----------
const here = ({ '': 'index.html', menu: 'menu.html', order: 'order.html', tokens: 'tokens.html' })[location.pathname.split('/').pop()] || location.pathname.split('/').pop();
const LINKS = [['index.html', 'Home'], ['menu.html', 'Menu'], ['order.html', 'Order'], ['tokens.html', 'Gift tokens']];
document.body.insertAdjacentHTML('afterbegin', `
<div class="topbar">Baked fresh from 7am &middot; <b>Order online</b>, collect in store</div>
<nav class="site" aria-label="Main"><div class="wrap">
  <a class="logo" href="index.html"><b>Crumb &amp; Glow</b><small>Bakehouse &middot; est. 2014</small></a>
  <ul>${LINKS.map(([h, t]) => `<li><a href="${h}"${h === here ? ' aria-current="page"' : ''}>${t}</a></li>`).join('')}</ul>
  <a class="basket-btn" href="order.html">Basket <span id="bcount">0</span></a>
</div><div class="awning" aria-hidden="true"></div></nav>`);
document.body.insertAdjacentHTML('beforeend', `
<footer><div class="wrap">
  <div class="cols">
    <div><a class="logo" href="index.html"><b>Crumb &amp; Glow</b><small>Bakehouse &middot; est. 2014</small></a>
      <p style="margin-top:14px;max-width:32ch">Small-batch cupcakes, cakes and bread, baked by hand in the back of the shop every morning.</p></div>
    <div><h4>Shop</h4><ul>${LINKS.map(([h, t]) => `<li><a href="${h}">${t}</a></li>`).join('')}</ul></div>
    <div><h4>Visit</h4><ul><li>12 Mill Lane</li><li>Tue–Fri 7:00–16:00</li><li>Sat–Sun 8:00–15:00</li></ul></div>
    <div><h4>Say hello</h4><ul><li><a href="tel:+440000000000">Call the shop</a></li><li><a href="order.html">Order a cake</a></li></ul></div>
  </div>
  <div class="fine"><span>&copy; ${new Date().getFullYear()} Crumb &amp; Glow Bakehouse</span><span>Photography from <a href="https://unsplash.com" style="text-decoration:underline">Unsplash</a></span></div>
</div></footer>
<div class="toast" id="toast" role="status" aria-live="polite"></div>`);
function renderCount() { const el = document.getElementById('bcount'); if (el) el.textContent = basket.count(); }
renderCount();

let toastT;
function toast(msg) {
  const t = document.getElementById('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200);
}

// ---------- product cards ----------
function cardHTML(i) {
  const n = basket.get()[i.id] || 0;
  return `<article class="card reveal${i.in_stock ? '' : ' soldout'}" data-id="${i.id}">
    <div class="img">${!i.in_stock ? '<span class="stamp out">Sold out today</span>' : i.tag ? `<span class="stamp${/new|birthday|kids/i.test(i.tag) ? ' pink' : ''}">${esc(i.tag)}</span>` : ''}
      <img class="photo" src="${esc(pic(i.photo, 560, 476))}" alt="${esc(i.name)}" loading="lazy" width="560" height="476"></div>
    <div class="body"><h3>${esc(i.name)}</h3><p>${esc(i.desc)}</p>
      <div class="row"><span class="price">${money(i.price)}</span><span class="ctrl">${ctrlHTML(i, n)}</span></div></div>
  </article>`;
}
const ctrlHTML = (i, n) => !i.in_stock ? '<span class="add off">Sold out</span>' : n
  ? `<span class="qty"><button type="button" data-d="-1" aria-label="Remove one ${esc(i.name)}">&minus;</button><output>${n}</output><button type="button" data-d="1" aria-label="Add one ${esc(i.name)}">+</button></span>`
  : `<button type="button" class="add" data-d="1">Add to basket</button>`;
function bindCards(root) {
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-d]'); if (!b) return;
    const card = b.closest('.card'), i = byId[card.dataset.id], n = basket.add(i.id, +b.dataset.d);
    card.querySelector('.ctrl').innerHTML = ctrlHTML(i, n);
    if (+b.dataset.d > 0) toast(`${i.name} added to your basket`);
    card.querySelector('.ctrl button[data-d="1"]')?.focus();
  });
  reveal(root);
}

function reveal(root = document) {
  const els = root.querySelectorAll('.reveal:not(.on)');
  if (!('IntersectionObserver' in window)) return els.forEach((e) => e.classList.add('on'));
  const io = new IntersectionObserver((es) => es.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('on'); io.unobserve(en.target); } }), { rootMargin: '0px 0px -8% 0px' });
  els.forEach((e) => io.observe(e));
}

// ---------- floating cutouts: gentle pointer parallax ----------
function floaters(box) {
  if (!box) return;
  box.querySelectorAll('.floater').forEach((f) => f.classList.add('in'));
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || matchMedia('(pointer: coarse)').matches) return;
  const host = box.parentElement;
  host.addEventListener('pointermove', (e) => {
    const r = host.getBoundingClientRect();
    box.style.setProperty('--px', ((e.clientX - r.left) / r.width - .5).toFixed(3));
    box.style.setProperty('--py', ((e.clientY - r.top) / r.height - .5).toFixed(3));
  });
  host.addEventListener('pointerleave', () => { box.style.setProperty('--px', 0); box.style.setProperty('--py', 0); });
}
