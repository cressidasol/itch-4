// Sticker-style SVG illustrations shared by both pages. c1 = frosting, c2 = accent.
const O = 'stroke="#4a2e2a" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';
const cherry = (x, y) =>
  `<path d="M${x} ${y - 7} q2 -9 9 -11" fill="none" ${O}/><circle cx="${x}" cy="${y}" r="7" fill="#e35d6a" ${O}/><circle cx="${x - 2}" cy="${y - 2}" r="2" fill="#fff" opacity=".7"/>`;

export const icons = {
  cake: (c1 = '#f7d4d8', c2 = '#e88a9b') => `
    <ellipse cx="60" cy="98" rx="48" ry="9" fill="#fff" ${O}/>
    <path d="M22 60 v28 q38 13 76 0 v-28" fill="${c1}" ${O}/>
    <path d="M22 60 A38 11 0 0 1 98 60 C98 68 93 72 91 68 S86 80 80 78 S76 68 70 70 S65 84 58 82 S54 70 48 71 S43 80 37 78 S33 66 28 68 S22 66 22 60 Z" fill="${c2}" ${O}/>
    <path d="M34 56 q12 -5 22 -6" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".6"/>
    ${cherry(60, 46)}`,
  slice: (c1 = '#fff3e3', c2 = '#e88a9b') => `
    <path d="M16 96 L104 96 L104 50 L16 76 Z" fill="#f3c98f" ${O}/>
    <path d="M16 86 L104 80 M16 80 L104 66" stroke="${c2}" stroke-width="5" stroke-linecap="round"/>
    <path d="M14 76 L104 48 Q110 46 106 54 L18 82 Q10 82 14 76Z" fill="${c1}" ${O}/>
    ${cherry(88, 44)}`,
  cupcake: (c1 = '#f8d5d9', c2 = '#cfe3c4') => `
    <path d="M32 68 L40 104 H80 L88 68 Z" fill="${c2}" ${O}/>
    <path d="M48 70 L51 102 M60 70 V102 M72 70 L69 102" ${O}/>
    <path d="M26 70 q-8 -14 10 -18 q-2 -16 16 -14 q6 -14 22 -4 q16 -2 16 12 q14 6 6 24 Z" fill="${c1}" ${O}/>
    <path d="M40 54 q8 -4 14 0" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".7"/>
    ${cherry(60, 32)}`,
  donut: (c1 = '#f2a7b8') => `
    <circle cx="60" cy="60" r="42" fill="#e8b27a" ${O}/>
    <path d="M60 24 q10 0 14 6 q8 -2 12 6 q8 2 8 12 q6 6 2 14 q2 10 -6 14 q-2 10 -12 10 q-6 8 -16 4 q-8 6 -16 0 q-10 2 -14 -6 q-10 -2 -10 -12 q-6 -8 0 -16 q-2 -10 6 -14 q2 -10 12 -10 q4 -8 14 -8 Z" fill="${c1}" ${O}/>
    <circle cx="60" cy="60" r="12" fill="var(--tile, #fff7f0)" ${O}/>
    <g stroke-width="4" stroke-linecap="round">
      <path d="M44 36 l4 3" stroke="#fff"/><path d="M78 40 l-2 5" stroke="#8fc7b3"/><path d="M36 62 l5 -1" stroke="#fce7b2"/>
      <path d="M82 70 l-4 3" stroke="#fff"/><path d="M56 86 l5 2" stroke="#8fc7b3"/><path d="M66 32 l4 1" stroke="#fce7b2"/><path d="M42 78 l3 4" stroke="#b9a6e3"/>
    </g>`,
  cookie: () => `
    <circle cx="60" cy="60" r="42" fill="#e6b47e" ${O}/>
    <path d="M30 50 q6 -18 24 -22" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".4"/>
    <g fill="#5b3a2e"><path d="M44 42 l8 -2 l2 7 l-7 3Z"/><path d="M70 38 l7 2 l-2 7 l-7 -2Z"/><path d="M38 66 l7 -1 l1 7 l-7 1Z"/>
    <path d="M62 60 l8 0 l0 7 l-8 0Z"/><path d="M76 74 l6 3 l-3 6 l-6 -3Z"/><path d="M52 82 l7 -2 l2 6 l-7 2Z"/></g>`,
  croissant: () => `
    <g fill="#e9a95b" ${O}>
      <ellipse cx="22" cy="80" rx="8" ry="13" transform="rotate(-62 22 80)"/>
      <ellipse cx="98" cy="80" rx="8" ry="13" transform="rotate(62 98 80)"/>
      <ellipse cx="38" cy="70" rx="13" ry="19" transform="rotate(-38 38 70)"/>
      <ellipse cx="82" cy="70" rx="13" ry="19" transform="rotate(38 82 70)"/>
      <ellipse cx="60" cy="64" rx="17" ry="25"/>
    </g>
    <path d="M52 52 q8 -6 16 0 M50 66 q10 -6 20 0" fill="none" stroke="#b66f2f" stroke-width="3" stroke-linecap="round"/>`,
  macaron: (c1 = '#cfe6da') => `
    <path d="M24 56 q0 -24 36 -24 q36 0 36 24 z" fill="${c1}" ${O}/>
    <rect x="26" y="56" width="68" height="12" rx="6" fill="#fff8ee" ${O}/>
    <path d="M24 68 q0 22 36 22 q36 0 36 -22 z" fill="${c1}" ${O}/>
    <path d="M40 44 q10 -6 22 -6" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".7"/>`,
  loaf: () => `
    <path d="M16 86 q-4 -44 44 -44 q48 0 44 44 z" fill="#d99a5b" ${O}/>
    <path d="M38 58 l10 12 M56 52 l10 12 M74 56 l10 12" stroke="#f6dcb5" stroke-width="5" stroke-linecap="round"/>
    <rect x="14" y="84" width="92" height="12" rx="6" fill="#c2834a" ${O}/>`,
  brownie: () => `
    <path d="M20 54 L60 38 L100 54 L60 70 Z" fill="#7a4e3a" ${O}/>
    <path d="M20 54 V80 L60 96 V70 Z" fill="#5a3628" ${O}/>
    <path d="M100 54 V80 L60 96 V70 Z" fill="#4a2c20" ${O}/>
    <path d="M34 52 l10 -6 l6 8 l10 -6 l6 8 l10 -6 l6 8" fill="none" stroke="#fff3e3" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
  tart: (c1 = '#e35d6a') => `
    <path d="M16 64 h88 l-10 26 h-68 z" fill="#e9b97a" ${O}/>
    <ellipse cx="60" cy="64" rx="44" ry="10" fill="#fff3e3" ${O}/>
    <g ${O}><circle cx="44" cy="58" r="8" fill="${c1}"/><circle cx="62" cy="54" r="8" fill="#6b7fc4"/><circle cx="78" cy="60" r="8" fill="${c1}"/><circle cx="56" cy="64" r="7" fill="#6b7fc4"/></g>`,
  roll: () => `
    <circle cx="60" cy="60" r="40" fill="#e2a868" ${O}/>
    <path d="M60 60 m0 -4 a4 4 0 1 1 -4 4 a10 10 0 1 1 10 10 a16 16 0 1 1 -16 -16 a22 22 0 1 1 22 22 a28 28 0 1 1 -28 -28" fill="none" stroke="#9b5b34" stroke-width="4" stroke-linecap="round"/>
    <path d="M30 44 q14 10 24 -4 q10 12 22 0 q8 10 16 2" fill="none" stroke="#fffaf2" stroke-width="5" stroke-linecap="round"/>`,
};

export const svg = (name, ...args) =>
  `<svg viewBox="0 0 120 120" aria-hidden="true">${icons[name](...args)}</svg>`;

// Gold silk bow
export const bow = `<svg class="bow" viewBox="0 0 160 110" aria-hidden="true">
  <defs><linearGradient id="silkg" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#a8771f"/><stop offset=".3" stop-color="#f6dc98"/><stop offset=".5" stop-color="#c39434"/>
    <stop offset=".72" stop-color="#fff0c4"/><stop offset="1" stop-color="#9c6c1a"/></linearGradient></defs>
  <g fill="url(#silkg)" stroke="#8a5f16" stroke-width="1.5" stroke-linejoin="round">
    <path d="M74 52 C60 72 50 92 42 106 L56 102 L60 110 C66 92 72 74 80 56Z"/>
    <path d="M86 52 C100 72 110 92 118 106 L104 102 L100 110 C94 92 88 74 80 56Z"/>
    <path d="M78 46 C58 20 20 8 12 26 C6 42 34 60 78 54Z"/>
    <path d="M82 46 C102 20 140 8 148 26 C154 42 126 60 82 54Z"/>
    <rect x="70" y="40" width="20" height="18" rx="7"/>
  </g>
  <path d="M24 26 C34 20 52 28 66 42 M136 26 C126 20 108 28 94 42" fill="none" stroke="#fff6d8" stroke-width="2" stroke-linecap="round" opacity=".7"/>
</svg>`;
