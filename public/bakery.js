// Shared bits for bakery*.html: item list, basket (localStorage), nav, paper texture, 3D tilt.
const ITEMS = [
  {id:'croissant', icon:'🥐', name:'Burnt-Butter Croissant', desc:'81 layers, brown butter, flaky salt crust.', price:3.8, tag:'Bestseller'},
  {id:'frangipane',icon:'🥧', name:'Apricot Frangipane',     desc:'Roasted apricots, almond cream, honey glaze.', price:4.6},
  {id:'sourdough', icon:'🍞', name:'Country Sourdough',      desc:'Rye-spiked, blistered crust, open crumb.', price:6.2, tag:'48h ferment'},
  {id:'raspberry', icon:'🍰', name:'Raspberry Celebration',  desc:'Vanilla sponge, raspberry jam, mascarpone.', price:5.4},
  {id:'cruffin',   icon:'🧁', name:'Cyan Sugar Cruffin',     desc:'Croissant dough muffin, blue-spirulina sugar.', price:4.2, tag:'New'},
  {id:'baguette',  icon:'🥖', name:'Old-School Baguette',    desc:'Crackly crust, baked every two hours.', price:2.9},
  {id:'cookie',    icon:'🍪', name:'Brown Butter Cookie',    desc:'Dark chocolate puddles, sea salt.', price:2.5},
  {id:'doughnut',  icon:'🍩', name:'Apricot Jam Doughnut',   desc:'Brioche dough, filled to bursting.', price:3.6},
];
const money = (n) => '£' + n.toFixed(2);

const basket = {
  get: () => { try { return JSON.parse(localStorage.getItem('cg-basket')) || {}; } catch { return {}; } },
  set: (b) => { localStorage.setItem('cg-basket', JSON.stringify(b)); renderCount(); },
  add(id, d) { const b = this.get(); b[id] = Math.max(0, (b[id] || 0) + d); if (!b[id]) delete b[id]; this.set(b); return b[id] || 0; },
};

// crumpled paper: noise -> bump map -> raking light
document.body.insertAdjacentHTML('afterbegin', `
<svg width="0" height="0" style="position:absolute" aria-hidden="true">
  <filter id="crumple" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="0.012 0.018" numOctaves="4" seed="7"/>
    <feDiffuseLighting lighting-color="#fff" surfaceScale="7"><feDistantLight azimuth="235" elevation="48"/></feDiffuseLighting>
    <!-- warm the grey light so creases read as apricot shadow, not dirt -->
    <feColorMatrix type="matrix" values="0.25 0 0 0 0.75  0 0.35 0 0 0.62  0 0 0.45 0 0.5  0 0 0 1 0"/>
  </filter>
</svg>`);
document.querySelectorAll('.paper').forEach((el) =>
  el.insertAdjacentHTML('afterbegin', '<svg class="crumple-bg" aria-hidden="true"><rect width="100%" height="100%" filter="url(#crumple)"/></svg>'));

// nav
const here = location.pathname.split('/').pop() || 'bakery.html';
document.body.insertAdjacentHTML('afterbegin', `
<nav>
  <a class="logo" href="bakery.html">Crumb<span>&amp;</span>Glow</a>
  <ul>
    <li><a href="bakery.html">Home</a></li>
    <li><a href="bakery-items.html">Items</a></li>
    <li><a href="bakery-order.html">Order</a></li>
  </ul>
  <a class="btn" href="bakery-order.html">Basket (<span id="bcount">0</span>)</a>
</nav>`);
document.querySelectorAll('nav ul a').forEach((a) => { if (a.getAttribute('href') === here) a.setAttribute('aria-current', 'page'); });
function renderCount() { const el = document.getElementById('bcount'); if (el) el.textContent = Object.values(basket.get()).reduce((s, n) => s + n, 0); }
renderCount();

// item cards; withQty adds +/- controls bound to the basket
function renderCards(el, list, withQty) {
  const b = basket.get();
  el.innerHTML = list.map((i) => `
    <article class="card ${withQty ? 'shop' : 'tilt'}">${i.tag ? `<span class="tag">${i.tag}</span>` : ''}
      <div class="pop"><span class="icon">${i.icon}</span><h3>${i.name}</h3><p>${i.desc}</p><span class="price">${money(i.price)}</span>
      ${withQty ? `<div class="qty"><button type="button" data-id="${i.id}" data-d="-1" aria-label="Remove one ${i.name}">−</button><output id="q-${i.id}">${b[i.id] || 0}</output><button type="button" data-id="${i.id}" data-d="1" aria-label="Add one ${i.name}">+</button></div>` : ''}
      </div></article>`).join('');
  el.addEventListener('click', (e) => {
    const t = e.target.closest('button[data-id]'); if (!t) return;
    document.getElementById('q-' + t.dataset.id).textContent = basket.add(t.dataset.id, +t.dataset.d);
    document.dispatchEvent(new Event('basket'));
  });
  tilt(el.querySelectorAll('.tilt')); // shop cards skip tilt: moving cards make +/- buttons hard to hit
}

function tilt(cards) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  cards.forEach((c) => {
    c.addEventListener('pointermove', (e) => {
      const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      c.style.transform = `rotateY(${x * 22}deg) rotateX(${-y * 22}deg) translateZ(10px)`;
      c.style.boxShadow = `${-x * 30}px ${30 - y * 20}px 50px rgba(94,15,30,.25)`;
    });
    c.addEventListener('pointerleave', () => { c.style.transform = ''; c.style.boxShadow = ''; });
  });
}
