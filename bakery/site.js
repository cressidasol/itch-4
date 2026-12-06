import { svg } from './icons.js';
import { defs, scribbles } from './ink.js';

// Prices in INR, incl. GST. Cakes list 500 g / 1 kg.
export const cats = {
  cakes: { name: 'Cakes', note: 'Half kg & 1 kg · eggless on request' },
  pastries: { name: 'Pastries', note: 'Single slices, made fresh daily' },
  cupcakes: { name: 'Cupcakes & Donuts', note: 'Pick any 6 for ₹520' },
  cookies: { name: 'Cookies & Brownies', note: 'Box of 6 cookies ₹280' },
  breads: { name: 'Breads & Viennoiserie', note: 'Out of the oven by 8 am' },
};

export const menu = [
  { cat: 'cakes', name: 'Strawberry Cloud', desc: 'Vanilla sponge, fresh strawberry compote, whipped cream.', p: [520, 950], img: 'strawberry-cloud', tags: ['Bestseller'], egg: 1 },
  { cat: 'cakes', name: 'Belgian Truffle', desc: 'Dark chocolate ganache, cocoa sponge, a little sea salt.', p: [480, 880], img: 'belgian-truffle', tags: ['Bestseller'], egg: 1 },
  { cat: 'cakes', name: 'Rasmalai Cake', desc: 'Saffron milk soak, cardamom cream, pistachio crumb.', p: [580, 1080], img: 'rasmalai', tags: ['Festive'], egg: 1 },
  { cat: 'cakes', name: 'Red Velvet', desc: 'Buttermilk red velvet with cream-cheese frosting.', p: [540, 990], img: 'red-velvet', tags: [], egg: 1 },
  { cat: 'cakes', name: 'Classic Black Forest', desc: 'Cherries, chocolate shavings, fresh cream.', p: [420, 780], img: 'black-forest', tags: [], egg: 1 },
  { cat: 'cakes', name: 'Rainbow Sprinkle', desc: 'Six-layer vanilla, buttercream, sprinkles everywhere.', p: [560, 1040], img: 'rainbow', tags: ['Kids love it'], egg: 1 },
  { cat: 'cakes', name: 'Strawberry Cheesecake', desc: 'Baked vanilla cheesecake, strawberry glaze.', p: [760, 1450], img: 'strawberry-cheesecake', tags: ['New'], egg: 0 },
  { cat: 'cakes', name: 'Pink Party Drip', desc: 'Funfetti sponge, strawberry drip, waffle cones.', p: [620, 1150], img: 'pink-drip', tags: ['New'], egg: 1 },
  { cat: 'cakes', name: 'Mocha Hazelnut', desc: 'Coffee sponge, hazelnut praline, milk-chocolate drip.', p: [560, 1040], img: 'mocha', tags: [], egg: 1 },

  { cat: 'pastries', name: 'Strawberry Slice', desc: 'Our cloud cake, one slice at a time.', p: [130], img: 'strawberry-slice', tags: ['Bestseller'], egg: 1 },
  { cat: 'pastries', name: 'Chocolate Fudge Slice', desc: 'Dense, glossy, unapologetically chocolate.', p: [120], img: 'fudge-slice', tags: [], egg: 1 },
  { cat: 'pastries', name: 'Tiramisu', desc: 'Espresso-soaked ladyfingers, mascarpone cream.', p: [180], img: 'tiramisu', tags: [], egg: 0 },
  { cat: 'pastries', name: 'Red Velvet Slice', desc: 'Two layers, cream cheese, a strawberry on the side.', p: [140], img: 'red-velvet-slice', tags: [], egg: 1 },
  { cat: 'pastries', name: 'Blueberry Cheesecake', desc: 'Baked New York style, blueberry compote.', p: [190], img: 'blueberry-cheesecake', tags: ['Bestseller'], egg: 0 },
  { cat: 'pastries', name: 'Lemon Meringue Tart', desc: 'Sharp lemon curd, torched Italian meringue.', p: [160], img: 'lemon-meringue', tags: [], egg: 0 },
  { cat: 'pastries', name: 'Strawberry Fraisier', desc: 'Genoise, mousseline cream, a wall of strawberries.', p: [210], img: 'fraisier', tags: ['Seasonal'], egg: 0 },
  { cat: 'pastries', name: 'Dark Chocolate Tart', desc: '70% ganache, orange zest, pistachio dust.', p: [170], img: 'choc-tart', tags: [], egg: 1 },
  { cat: 'pastries', name: 'Strawberry Panna Cotta', desc: 'Vanilla bean cream, macerated berries, in a jar.', p: [150], img: 'panna-cotta', tags: [], egg: 1 },

  { cat: 'cupcakes', name: 'Vanilla Sprinkle Cupcake', desc: 'Madagascar vanilla, swirl of buttercream.', p: [85], img: 'vanilla-cupcake', tags: [], egg: 1 },
  { cat: 'cupcakes', name: 'Mint Choc Chip Cupcake', desc: 'Peppermint frosting, chocolate chips.', p: [95], img: 'mint-cupcake', tags: [], egg: 1 },
  { cat: 'cupcakes', name: 'Mocha Cupcake', desc: 'Chocolate sponge, coffee buttercream.', p: [110], img: 'mocha-cupcake', tags: ['Bestseller'], egg: 1 },
  { cat: 'cupcakes', name: 'Red Velvet Cupcake', desc: 'Cream cheese swirl, red velvet crumbs.', p: [100], img: 'rv-cupcake', tags: [], egg: 1 },
  { cat: 'cupcakes', name: 'Oreo Cupcake', desc: 'Cookies-and-cream frosting, a whole Oreo.', p: [110], img: 'oreo-cupcake', tags: [], egg: 1 },
  { cat: 'cupcakes', name: 'Strawberry Cupcake', desc: 'Real strawberry buttercream, sugar pearls.', p: [100], img: 'strawberry-cupcake', tags: [], egg: 1 },
  { cat: 'cupcakes', name: 'Glazed Donuts (2)', desc: 'Brioche donuts, chocolate glaze, sprinkles.', p: [160], img: 'donuts', tags: [], egg: 0 },
  { cat: 'cupcakes', name: 'Macarons (box of 6)', desc: 'Rose, pistachio, lemon, blackcurrant, vanilla.', p: [420], img: 'macaron-stack', tags: ['Gift'], egg: 0 },
  { cat: 'cupcakes', name: 'Macarons (box of 12)', desc: 'The full counter, packed in a gift box.', p: [780], img: 'macaron-box', tags: ['Gift'], egg: 0 },

  { cat: 'cookies', name: 'Choco Chunk Cookies (3)', desc: 'Crisp edge, gooey middle, 70% dark chunks.', p: [180], img: 'choc-cookie', tags: ['Bestseller'], egg: 1 },
  { cat: 'cookies', name: 'Brown Butter Cookie', desc: 'Toasty brown butter, flaky salt, big chunks.', p: [80], img: 'chunky-cookie', tags: [], egg: 1 },
  { cat: 'cookies', name: 'Cookie Box (6)', desc: 'Mix of choc chip, oat raisin and double choc.', p: [280], img: 'cookie-basket', tags: ['Gift'], egg: 1 },
  { cat: 'cookies', name: 'Fudgy Brownies (4)', desc: 'Crinkle top, Belgian chocolate.', p: [320], img: 'brownie', tags: [], egg: 1 },

  { cat: 'breads', name: 'Butter Croissant', desc: '27 layers, French butter, 36-hour dough.', p: [110], img: 'croissant', tags: ['Bestseller'], egg: 0 },
  { cat: 'breads', name: 'Croissant Box (4)', desc: 'Butter, almond, chocolate and one surprise.', p: [480], img: 'croissant-box', tags: [], egg: 0 },
  { cat: 'breads', name: 'Country Sourdough', desc: '700 g loaf, 24-hour ferment.', p: [280], img: 'sourdough', tags: [], egg: 1 },
  { cat: 'breads', name: 'Multigrain Loaf', desc: 'Seeded, sliced, keeps soft for days.', p: [160], img: 'multigrain', tags: [], egg: 1 },
];

export const inr = (n) => '₹' + n.toLocaleString('en-IN');
export const find = (name) => menu.find((m) => m.name === name);

const sizeLabel = ['½ kg', '1 kg'];
export const lineLabel = (l) => (find(l.name).p.length > 1 ? `${l.name} (${sizeLabel[l.size]})` : l.name);

// Delivery ₹60 within 8 km, free from ₹1,500.
export function totals(lines, delivery) {
  const sub = lines.reduce((s, l) => s + (find(l.name)?.p[l.size] ?? 0) * l.qty, 0);
  const ship = delivery && sub > 0 && sub < 1500 ? 60 : 0;
  return { sub, ship, total: sub + ship };
}

// Cart in localStorage: [{ name, size, qty }]
const KEY = 'gulabi-box';
export const cart = {
  get: () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } },
  set: (l) => { try { localStorage.setItem(KEY, JSON.stringify(l.filter((x) => x.qty > 0))); } catch { /* storage blocked: box lives only for this page */ } },
  add(name, size = 0, qty = 1) {
    const l = cart.get(), hit = l.find((x) => x.name === name && x.size === size);
    hit ? (hit.qty += qty) : l.push({ name, size, qty });
    cart.set(l);
    return l.reduce((s, x) => s + x.qty, 0);
  },
};

export function card(item, i = 0) {
  const cake = item.p.length > 1;
  const price = cake
    ? `<div class="price" data-p="${item.p.join(',')}">${inr(item.p[0])}</div>
       <div class="sizes" role="radiogroup" aria-label="Size"><button aria-pressed="true" data-size="0">½ kg</button><button aria-pressed="false" data-size="1">1 kg</button></div>`
    : `<div class="price">${inr(item.p[0])}</div>`;
  return `<article class="card reveal" style="--d:${(i % 4) * 0.08}s" data-name="${item.name}">
    <div class="tile">
      <img src="img/${item.img}.jpg" alt="${item.name}" loading="lazy" width="720" height="576">
      <div class="badges">${item.egg ? '<span class="badge veg">Eggless</span>' : ''}${item.tags.map((t) => `<span class="badge">${t}</span>`).join('')}</div>
    </div>
    <div class="card-body"><h3>${item.name}</h3><p>${item.desc}</p>
      <div class="price-row">${price}<button class="add" aria-label="Add ${item.name} to your box">+</button></div>
    </div>
  </article>`;
}

// Size chips + add-to-box on any container of cards. Calls onAdd(item name, box count).
export function wireCards(root, onAdd) {
  root.addEventListener('click', (e) => {
    const chip = e.target.closest('.sizes button');
    if (chip) {
      chip.parentElement.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b === chip));
      const pr = chip.closest('.price-row').querySelector('.price');
      pr.textContent = inr(+pr.dataset.p.split(',')[chip.dataset.size]);
      return;
    }
    const add = e.target.closest('.add');
    if (!add) return;
    const c = add.closest('.card'), sel = c.querySelector('.sizes [aria-pressed="true"]');
    onAdd(c.dataset.name, cart.add(c.dataset.name, sel ? +sel.dataset.size : 0));
  });
}

export function toast(msg) {
  let t = document.getElementById('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); }
  t.innerHTML = msg;
  t.classList.add('show');
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2800);
}

export function revealAll(root = document) {
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { threshold: 0.15 });
  root.querySelectorAll('.reveal:not(.in)').forEach((el) => io.observe(el));
}

// Rolling strip: round items spin as they slide (true roll), others wobble.
export function roller(el) {
  const items = [['donut', 'Glazed donuts', 1], ['croissant', 'Butter croissants'], ['cookie', 'Choco chunk cookies', 1],
    ['cupcake', 'Rose cupcakes'], ['roll', 'Cinnamon rolls', 1], ['macaron', 'Macarons'], ['cake', 'Celebration cakes'], ['tart', 'Berry tarts']];
  const html = items.map(([n, t, round]) => `<div class="roll ${round ? '' : 'wob'}">${svg(n)}<span>${t}</span></div>`).join('');
  el.innerHTML = `<div class="roller-track">${html}${html}</div>`;
}

// Dappled sunlight: thresholded noise = light patches through leaves, swaying slowly.
export function dapple() {
  const d = document.createElement('div');
  d.className = 'dapple'; d.setAttribute('aria-hidden', 'true');
  d.innerHTML = `<svg width="100%" height="100%">
    <filter id="leaf-light" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.0065 0.009" numOctaves="3" seed="7"/>
      <feColorMatrix values="0 0 0 0 1  0 0 0 0 .93  0 0 0 0 .78  7 0 0 0 -3.4"/>
      <feGaussianBlur stdDeviation="8"/></filter>
    <filter id="leaf-shade" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.0065 0.009" numOctaves="3" seed="7"/>
      <feColorMatrix values="0 0 0 0 .35  0 0 0 0 .22  0 0 0 0 .1  -6 0 0 0 2.6"/>
      <feGaussianBlur stdDeviation="10"/></filter>
    <rect width="100%" height="100%" filter="url(#leaf-shade)" opacity=".5"/>
    <rect width="100%" height="100%" filter="url(#leaf-light)" opacity=".9"/></svg>`;
  document.body.prepend(d);
}

export const logo = svg('cake', '#f7d4d8', '#e2768c');

export function shell() {
  document.getElementById('logo').innerHTML = logo;
  defs();
  scribbles();
  dapple();
  const n = cart.get().reduce((s, x) => s + x.qty, 0);
  const b = document.getElementById('box-count');
  if (b) b.textContent = n || '';
}
