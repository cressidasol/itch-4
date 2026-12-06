// Ink-sketch layer: doodles that draw themselves, handwritten notes, scribble underlines, wobbly frames.

// Each stroke is drawn twice, the second slightly offset and thinner, like a quick pen sketch.
const sk = (d) => `<path d="${d}"/><path class="echo" d="${d}"/>`;

function wheat() {
  let d = 'M50 98 C50 72 52 42 57 8';
  for (let i = 0; i < 6; i++) {
    const y = 26 + i * 11, x = 50.5 + (88 - y) * 0.09;
    d += ` M${x} ${y} q-11 -3 -14 -15 q11 2 14 15 M${x} ${y} q11 -4 13 -16 q-11 3 -13 16`;
  }
  return sk(d);
}
function sprig() {
  let d = 'M8 92 C36 72 62 48 92 10';
  [[22, 82, -1], [34, 72, 1], [48, 60, -1], [60, 48, 1], [72, 34, -1], [82, 22, 1]].forEach(([x, y, s]) => {
    d += ` M${x} ${y} q${-6 * s} ${-14} ${-16 * s} ${-14} q${2 * s} ${12} ${16 * s} ${14} M${x} ${y} l${-9 * s} ${-9}`;
  });
  return sk(d);
}

export const doodles = {
  whisk: () => sk('M50 96 L50 62 M46 96 L54 96 L53 64 L47 64 Z M50 62 C28 42 30 10 50 6 C70 10 72 42 50 62 M50 62 C38 40 40 12 50 6 C60 12 62 40 50 62 M50 62 C46 40 47 14 50 6'),
  wheat,
  sprig,
  pin: () => sk('M22 40 H78 A8 8 0 0 1 78 56 H22 A8 8 0 0 1 22 40 Z M14 48 H4 M86 48 H96 M30 44 L30 52 M70 44 L70 52'),
  steam: () => sk('M38 92 C26 76 50 66 38 50 C26 34 50 24 40 8 M62 92 C50 76 74 66 62 50 C50 34 74 24 64 12'),
  sparkle: () => sk('M50 14 Q53 47 86 50 Q53 53 50 86 Q47 53 14 50 Q47 47 50 14 Z'),
  heart: () => sk('M50 84 C22 62 10 42 24 28 C37 17 50 28 50 38 C50 28 63 17 76 28 C90 42 78 62 50 84 Z M30 36 C32 31 36 29 40 30'),
  cherries: () => sk('M52 8 C46 30 36 44 30 60 M52 8 C56 28 62 44 68 62 M52 8 C62 2 76 6 80 14 C70 18 58 16 52 8 M30 60 m-12 0 a12 12 0 1 0 24 0 a12 12 0 1 0 -24 0 M68 62 m-12 0 a12 12 0 1 0 24 0 a12 12 0 1 0 -24 0 M24 56 q2 -4 6 -4 M62 58 q2 -4 6 -4'),
  cup: () => sk('M24 44 H70 V62 A23 23 0 0 1 24 62 Z M70 48 C86 48 86 66 70 66 M12 86 C30 94 66 94 84 86 M38 36 C34 28 44 24 40 14 M54 36 C50 28 60 24 56 14'),
  arrow: () => sk('M8 22 C36 6 70 22 82 66 M70 58 L82 68 L88 54'),
  arrowDown: () => sk('M30 6 C10 30 18 64 52 88 M40 86 L53 89 L52 76'),
  loop: () => sk('M6 60 C30 58 40 20 60 26 C76 32 60 56 48 46 C38 36 60 12 94 30 M84 22 L95 31 L82 36'),
  stars: () => sk('M20 30 l0 16 M12 38 l16 0 M70 18 l0 12 M64 24 l12 0 M60 70 l0 18 M51 79 l18 0'),
};

const box = (name, cls = '', style = '') =>
  `<svg class="ink ${cls}" viewBox="0 0 100 100" style="${style}" aria-hidden="true">${doodles[name]()}</svg>`;
export const ink = box;

export const note = (text, style = '', cls = '') => `<span class="hand ${cls}" style="${style}" aria-hidden="true">${text}</span>`;

// Scribble underline under every italic accent word in headings
export function scribbles(root = document) {
  root.querySelectorAll('h1 em, h2 em').forEach((em) => {
    if (em.querySelector('.scribble')) return;
    em.insertAdjacentHTML('beforeend', `<svg class="ink scribble" viewBox="0 0 200 20" preserveAspectRatio="none" aria-hidden="true">${sk('M4 12 C40 4 80 16 120 9 C150 4 175 8 196 6 M30 16 C70 12 120 15 170 12')}</svg>`);
  });
}

// Shared SVG defs: rough edges + hatching
export function defs() {
  if (document.getElementById('ink-defs')) return;
  document.body.insertAdjacentHTML('afterbegin', `<svg id="ink-defs" width="0" height="0" style="position:absolute" aria-hidden="true">
    <filter id="rough"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="3"/><feDisplacementMap in="SourceGraphic" scale="3.2"/></filter>
    <filter id="rough-lg"><feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="2" seed="8"/><feDisplacementMap in="SourceGraphic" scale="6"/></filter>
    <pattern id="hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(-38)"><line x1="0" y1="0" x2="0" y2="7" stroke="#3a2520" stroke-width="1.1"/></pattern>
  </svg>`);
}

// Measure each stroke so it can be drawn in when scrolled into view
export function drawOnView(root = document) {
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('drawn'); io.unobserve(e.target); }
  }), { threshold: 0.3 });
  root.querySelectorAll('svg.ink:not(.measured)').forEach((s, i) => {
    s.classList.add('measured');
    s.querySelectorAll('path').forEach((p) => {
      const len = Math.ceil(p.getTotalLength()) + 2;
      p.style.setProperty('--len', len);
    });
    s.style.setProperty('--delay', `${(i % 6) * 0.12}s`);
    io.observe(s);
  });
  // Notes start fully clipped, which IntersectionObserver treats as invisible, so watch their container.
  const notes = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    e.target.querySelectorAll(':scope > .hand').forEach((h) => h.classList.add('drawn'));
    notes.unobserve(e.target);
  }), { threshold: 0.2 });
  root.querySelectorAll('.hand:not(.measured)').forEach((h) => { h.classList.add('measured'); notes.observe(h.parentElement); });
}
