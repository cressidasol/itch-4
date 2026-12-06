// Shared bits for bakery*.html: menu data, basket + gift tokens (localStorage), header/footer, cards, floaters.
// Photos are free-licence Unsplash images, hotlinked from their CDN.
const pic = (id, w = 600, h) => `https://images.unsplash.com/photo-${id}?w=${w}${h ? `&h=${h}` : ''}&q=72&auto=format&fit=crop`;

const CATS = [
  { id: 'cupcakes', name: 'Cupcakes' },
  { id: 'cakes', name: 'Whole cakes' },
  { id: 'cookies', name: 'Cookies & bakes' },
  { id: 'bread', name: 'Bread & pastry' },
];
const ITEMS = [
  { id: 'redvelvet', cat: 'cupcakes', photo: '1614707267537-b85aaf00c4b7', name: 'Red Velvet', desc: 'Cocoa-red sponge, whipped cream cheese, red velvet crumbs.', price: 3.6, tag: 'Bestseller' },
  { id: 'cherrypink', cat: 'cupcakes', photo: '1599785209707-a456fc1337bb', name: 'Cherry Bakewell', desc: 'Almond sponge, pink cherry buttercream, a glacé cherry on top.', price: 3.4, tag: 'New', pink: true },
  { id: 'strawberry', cat: 'cupcakes', photo: '1563729784474-d77dbb933a9e', name: 'Strawberries & Cream', desc: 'Vanilla bean sponge, strawberry jam centre, white choc drizzle.', price: 3.4 },
  { id: 'fudge', cat: 'cupcakes', photo: '1550617931-e17a7b70dce2', name: 'Chocolate Fudge', desc: 'Dark chocolate sponge, milk choc swirl, chocolate shavings.', price: 3.4 },
  { id: 'oreo', cat: 'cupcakes', photo: '1612203985729-70726954388c', name: 'Cookies & Cream', desc: 'Black cocoa sponge, vanilla frosting, crushed cookie.', price: 3.6 },
  { id: 'hazelnut', cat: 'cupcakes', photo: '1603532648955-039310d9ed75', name: 'Hazelnut Praline', desc: 'Toasted hazelnut, chocolate ganache, praline crunch.', price: 3.8 },
  { id: 'dripcake', cat: 'cakes', photo: '1578985545062-69928b1d9587', name: 'Chocolate Drip Cake', desc: 'Three layers of chocolate, ganache drip, piped rosettes. Serves 12.', price: 42, tag: '48h notice' },
  { id: 'partycake', cat: 'cakes', photo: '1621303837174-89787a7d4729', name: 'Pink Party Cake', desc: 'Funfetti sponge, strawberry buttercream, pink drip. Serves 12.', price: 46, tag: 'Birthdays', pink: true },
  { id: 'blackberry', cat: 'cakes', photo: '1559620192-032c4bc4674e', name: 'Blackberry & Lavender', desc: 'Lemon sponge, blackberry compote, lavender cream. Serves 10.', price: 44 },
  { id: 'fudgecake', cat: 'cakes', photo: '1540337706094-da10342c93d8', name: 'Old-Fashioned Fudge Cake', desc: 'Grandma-style, thick fudge frosting, no fuss. Serves 10.', price: 34 },
  { id: 'funfetti', cat: 'cookies', photo: '1621236378699-8597faf6a176', name: 'Funfetti Cookie', desc: 'Chewy vanilla cookie loaded with sprinkles.', price: 2.6, tag: 'Kids love', pink: true },
  { id: 'chunk', cat: 'cookies', photo: '1499636136210-6f4ee915583e', name: 'Dark Choc Chunk', desc: 'Brown butter dough, 70% chocolate puddles, sea salt.', price: 2.8 },
  { id: 'brownie', cat: 'cookies', photo: '1606313564200-e75d5e30476c', name: 'Fudgy Brownie', desc: 'Dense, gooey, crackly top. Gluten-free.', price: 3.2 },
  { id: 'muffin', cat: 'cookies', photo: '1607958996333-41aef7caefaa', name: 'Berry Crumble Muffin', desc: 'Blackcurrant, buttery crumble top.', price: 3.0 },
  { id: 'croissant', cat: 'bread', photo: '1555507036-ab1f4038808a', name: 'Butter Croissant', desc: 'French butter, laminated over three days.', price: 2.9, tag: 'Bestseller' },
  { id: 'painchoc', cat: 'bread', photo: '1483695028939-5bb13f8648b0', name: 'Pain au Chocolat', desc: 'Two batons of dark chocolate, crisp shell.', price: 3.2 },
  { id: 'sourdough', cat: 'bread', photo: '1509440159596-0249088772ff', name: 'Seeded Sourdough', desc: 'Slow 36-hour ferment, sunflower & pumpkin seeds.', price: 5.8 },
  { id: 'tartlets', cat: 'bread', photo: '1495147466023-ac5c588e2e94', name: 'Fruit Tartlets (box of 6)', desc: 'Vanilla custard, seasonal fruit, edible flowers.', price: 14 },
  { id: 'applepie', cat: 'bread', photo: '1572383672419-ab35444a6934', name: 'Lattice Apple Pie', desc: 'Bramley apples, cinnamon, all-butter pastry. Serves 8.', price: 18 },
];
const byId = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
const money = (n) => '£' + n.toFixed(2);

// ---------- storage ----------
const store = (key) => ({
  get: () => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } },
  set: (v) => localStorage.setItem(key, JSON.stringify(v)),
});
const basketStore = store('cg-basket');
const tokenStore = store('cg-tokens'); // shortcut: tokens live in this browser only; needs a server + payment provider to be real
const basket = {
  get: () => Object.fromEntries(Object.entries(basketStore.get()).filter(([id]) => byId[id])), // drop stale ids
  set(b) { basketStore.set(b); renderCount(); document.dispatchEvent(new Event('basket')); },
  add(id, d) { const b = this.get(); b[id] = Math.max(0, (b[id] || 0) + d); if (!b[id]) delete b[id]; this.set(b); return b[id] || 0; },
  count() { return Object.values(this.get()).reduce((s, n) => s + n, 0); },
  subtotal() { const b = this.get(); return Object.entries(b).reduce((s, [id, n]) => s + byId[id].price * n, 0); },
};

// ---------- chrome ----------
const here = location.pathname.split('/').pop() || 'bakery.html';
const LINKS = [['bakery.html', 'Home'], ['bakery-menu.html', 'Menu'], ['bakery-order.html', 'Order'], ['bakery-tokens.html', 'Gift tokens']];
document.body.insertAdjacentHTML('afterbegin', `
<div class="topbar">Baked fresh from 7am &middot; <b>Free local delivery</b> on orders over £25</div>
<nav class="site" aria-label="Main"><div class="wrap">
  <a class="logo" href="bakery.html"><b>Crumb &amp; Glow</b><small>Bakehouse &middot; est. 2014</small></a>
  <ul>${LINKS.map(([h, t]) => `<li><a href="${h}"${h === here ? ' aria-current="page"' : ''}>${t}</a></li>`).join('')}</ul>
  <a class="basket-btn" href="bakery-order.html">Basket <span id="bcount">0</span></a>
</div><div class="awning" aria-hidden="true"></div></nav>`);
document.body.insertAdjacentHTML('beforeend', `
<footer><div class="wrap">
  <div class="cols">
    <div><a class="logo" href="bakery.html"><b>Crumb &amp; Glow</b><small>Bakehouse &middot; est. 2014</small></a>
      <p style="margin-top:14px;max-width:32ch">Small-batch cupcakes, cakes and bread, baked by hand in the back of the shop every morning.</p></div>
    <div><h4>Shop</h4><ul>${LINKS.map(([h, t]) => `<li><a href="${h}">${t}</a></li>`).join('')}</ul></div>
    <div><h4>Visit</h4><ul><li>12 Mill Lane</li><li>Tue–Fri 7:00–16:00</li><li>Sat–Sun 8:00–15:00</li></ul></div>
    <div><h4>Say hello</h4><ul><li><a href="tel:+440000000000">Call the shop</a></li><li><a href="bakery-order.html">Custom cake enquiry</a></li></ul></div>
  </div>
  <div class="fine"><span>&copy; ${new Date().getFullYear()} Crumb &amp; Glow Bakehouse</span><span>Photography from <a href="https://unsplash.com" style="text-decoration:underline">Unsplash</a></span></div>
</div></footer>
<div class="toast" id="toast" role="status" aria-live="polite"></div>`);
function renderCount() { document.getElementById('bcount').textContent = basket.count(); }
renderCount();

let toastT;
function toast(msg) {
  const t = document.getElementById('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200);
}

// ---------- product cards ----------
function cardHTML(i) {
  const n = basket.get()[i.id] || 0;
  return `<article class="card reveal" data-id="${i.id}">
    <div class="img">${i.tag ? `<span class="stamp${i.pink ? ' pink' : ''}">${i.tag}</span>` : ''}
      <img class="photo" src="${pic(i.photo, 560, 476)}" alt="${i.name}" loading="lazy" width="560" height="476"></div>
    <div class="body"><h3>${i.name}</h3><p>${i.desc}</p>
      <div class="row"><span class="price">${money(i.price)}</span><span class="ctrl">${ctrlHTML(i, n)}</span></div></div>
  </article>`;
}
const ctrlHTML = (i, n) => n
  ? `<span class="qty"><button type="button" data-d="-1" aria-label="Remove one ${i.name}">&minus;</button><output>${n}</output><button type="button" data-d="1" aria-label="Add one ${i.name}">+</button></span>`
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
