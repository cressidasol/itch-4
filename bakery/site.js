import { svg } from './icons.js';

// Prices in INR, incl. GST. Cakes list 500 g / 1 kg.
export const cats = {
  cakes: { name: 'Cakes', note: 'Half kg & 1 kg · eggless on request' },
  pastries: { name: 'Pastries', note: 'Single slices, made fresh daily' },
  cupcakes: { name: 'Cupcakes & Donuts', note: 'Pick any 6 for ₹520' },
  cookies: { name: 'Cookies & Brownies', note: 'Box of 6 cookies ₹280' },
  breads: { name: 'Breads & Viennoiserie', note: 'Out of the oven by 8 am' },
};

export const menu = [
  { cat: 'cakes', name: 'Strawberry Cloud', desc: 'Vanilla sponge, fresh strawberry compote, whipped cream.', p: [520, 950], icon: ['cake', '#fff3e4', '#ec9aae'], tile: '--blush', tags: ['Bestseller'], egg: 1 },
  { cat: 'cakes', name: 'Belgian Truffle', desc: 'Dark chocolate ganache, cocoa sponge, a little sea salt.', p: [480, 880], icon: ['cake', '#8a5a48', '#5a3628'], tile: '--peach', tags: ['Bestseller'], egg: 1 },
  { cat: 'cakes', name: 'Rasmalai Cake', desc: 'Saffron milk soak, cardamom cream, pistachio crumb.', p: [580, 1080], icon: ['cake', '#fdf0d0', '#f2cf73'], tile: '--butter', tags: ['Festive'], egg: 1 },
  { cat: 'cakes', name: 'Red Velvet', desc: 'Buttermilk red velvet with cream-cheese frosting.', p: [540, 990], icon: ['cake', '#fffaf3', '#c9485f'], tile: '--blush', tags: [], egg: 1 },
  { cat: 'cakes', name: 'Classic Black Forest', desc: 'Cherry, chocolate shavings, kirsch-free cream.', p: [420, 780], icon: ['cake', '#6b4433', '#f8f1ea'], tile: '--lilac', tags: [], egg: 1 },
  { cat: 'cakes', name: 'Pineapple Delight', desc: 'The one everyone grew up with. Light, fruity, honest.', p: [360, 650], icon: ['cake', '#fff6df', '#f6c95b'], tile: '--butter', tags: [], egg: 1 },
  { cat: 'cakes', name: 'Biscoff Cheesecake', desc: 'Baked cheesecake, Lotus crumb base, cookie butter top.', p: [760, 1450], icon: ['cake', '#fbe9d0', '#c98a4b'], tile: '--peach', tags: ['New'], egg: 0 },
  { cat: 'cakes', name: 'Pistachio Rose', desc: 'Pistachio sponge, rose syrup, dried petals.', p: [620, 1150], icon: ['cake', '#d9ecd0', '#f3b5c2'], tile: '--mint', tags: ['New'], egg: 1 },

  { cat: 'pastries', name: 'Strawberry Slice', desc: 'Our cloud cake, one slice at a time.', p: [130], icon: ['slice', '#fff3e4', '#ec9aae'], tile: '--blush', tags: ['Bestseller'], egg: 1 },
  { cat: 'pastries', name: 'Choco Truffle Slice', desc: 'Dense, glossy, unapologetically chocolate.', p: [120], icon: ['slice', '#6b4433', '#8a5a48'], tile: '--peach', tags: [], egg: 1 },
  { cat: 'pastries', name: 'Mango Mousse Slice', desc: 'Alphonso mousse on almond sponge. Seasonal.', p: [150], icon: ['slice', '#ffd98a', '#f4b340'], tile: '--butter', tags: ['Seasonal'], egg: 1 },
  { cat: 'pastries', name: 'Mixed Berry Tart', desc: 'Butter crust, vanilla custard, berries.', p: [160], icon: ['tart', '#e35d6a'], tile: '--lilac', tags: [], egg: 0 },
  { cat: 'pastries', name: 'Lemon Tart', desc: 'Sharp lemon curd, burnt meringue.', p: [140], icon: ['tart', '#f2cf73'], tile: '--butter', tags: [], egg: 0 },

  { cat: 'cupcakes', name: 'Rose Velvet Cupcake', desc: 'Red velvet with rose cream cheese swirl.', p: [95], icon: ['cupcake', '#f8d5d9', '#cfe3c4'], tile: '--blush', tags: [], egg: 1 },
  { cat: 'cupcakes', name: 'Nutella Cupcake', desc: 'Hazelnut buttercream, molten centre.', p: [110], icon: ['cupcake', '#c99a7a', '#fce7b2'], tile: '--peach', tags: ['Bestseller'], egg: 1 },
  { cat: 'cupcakes', name: 'Gulab Jamun Cupcake', desc: 'Cardamom sponge, a whole jamun inside.', p: [120], icon: ['cupcake', '#fff3e4', '#f3b5c2'], tile: '--butter', tags: ['Festive'], egg: 1 },
  { cat: 'cupcakes', name: 'Pink Glazed Donut', desc: 'Brioche donut, strawberry glaze, sprinkles.', p: [90], icon: ['donut', '#f2a7b8'], tile: '--mint', tags: [], egg: 0 },
  { cat: 'cupcakes', name: 'Pistachio Macarons', desc: 'Box of 4, almond shell, pistachio ganache.', p: [280], icon: ['macaron', '#cfe6da'], tile: '--lilac', tags: [], egg: 0 },

  { cat: 'cookies', name: 'Choco Chunk Cookie', desc: 'Crisp edge, gooey middle, 70% dark chunks.', p: [60], icon: ['cookie'], tile: '--peach', tags: ['Bestseller'], egg: 1 },
  { cat: 'cookies', name: 'Fudgy Brownie', desc: 'Crinkle top, Belgian chocolate.', p: [90], icon: ['brownie'], tile: '--butter', tags: [], egg: 1 },
  { cat: 'cookies', name: 'Nankhatai (250 g)', desc: 'Ghee, cardamom, a little nostalgia.', p: [180], icon: ['cookie'], tile: '--mint', tags: [], egg: 1 },

  { cat: 'breads', name: 'Butter Croissant', desc: '27 layers, French butter, 36-hour dough.', p: [110], icon: ['croissant'], tile: '--butter', tags: ['Bestseller'], egg: 0 },
  { cat: 'breads', name: 'Almond Croissant', desc: 'Twice-baked with frangipane.', p: [160], icon: ['croissant'], tile: '--peach', tags: [], egg: 0 },
  { cat: 'breads', name: 'Cinnamon Roll', desc: 'Soft brioche swirl, cream cheese icing.', p: [140], icon: ['roll'], tile: '--blush', tags: [], egg: 1 },
  { cat: 'breads', name: 'Country Sourdough', desc: '400 g loaf, 24-hour ferment.', p: [240], icon: ['loaf'], tile: '--mint', tags: [], egg: 1 },
  { cat: 'breads', name: 'Garlic Milk Bread', desc: 'Pull-apart, herby, very buttery.', p: [120], icon: ['loaf'], tile: '--lilac', tags: [], egg: 1 },
];

const inr = (n) => '₹' + n.toLocaleString('en-IN');

export function card(item, i = 0) {
  const price = item.p.length > 1
    ? `<div class="price">${inr(item.p[0])} <small>500 g</small></div><div class="sizes"><span>1 kg ${inr(item.p[1])}</span></div>`
    : `<div class="price">${inr(item.p[0])}</div><button class="add" aria-label="Add ${item.name}">+</button>`;
  return `<article class="card reveal" style="--tile:var(${item.tile});--d:${(i % 4) * 0.08}s">
    <div class="tile">
      <div class="badges">${item.egg ? '<span class="badge veg">Eggless</span>' : ''}${item.tags.map((t) => `<span class="badge">${t}</span>`).join('')}</div>
      ${svg(...item.icon)}
    </div>
    <div class="card-body"><h3>${item.name}</h3><p>${item.desc}</p><div class="price-row">${price}</div></div>
  </article>`;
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

export const logo = svg('cake', '#f7d4d8', '#e2768c');
