// Crumb & Glow bakery on Cloudflare Workers: API + admin; pages come from public/ via Workers Assets.
import { makeStore, Bad, CATS, SLOTS } from '../lib/store.js';
import { d1 } from '../lib/d1.js';
import { orderMessage, tokenMessage, waLink, sendWhatsApp } from '../lib/whatsapp.js';

const HEADERS = {
  'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', 'cache-control': 'no-store',
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
};
const json = (body, status = 200, extra = {}) => new Response(JSON.stringify(body), { status, headers: { ...HEADERS, 'content-type': 'application/json', ...extra } });

const enc = new TextEncoder();
const sha = async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(String(s))));
async function passOk(given, real) {
  if (!real) return false;
  const [a, b] = await Promise.all([sha(given), sha(real)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i]; // constant-time compare
  return diff === 0;
}
const cookie = (req, name) => (String(req.headers.get('cookie') || '').match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`)) || [])[1];

async function body(req) {
  if (!String(req.headers.get('content-type')).startsWith('application/json')) throw new Bad('Expected JSON');
  const text = await req.text();
  if (text.length > 64e3) throw new Bad('Request too large');
  try { return JSON.parse(text || '{}'); } catch { throw new Bad('Invalid JSON'); }
}

const pub = (i) => ({ id: i.id, cat: i.cat, name: i.name, desc: i.descr, price: i.price_p / 100, tag: i.tag, photo: i.photo, in_stock: !!i.in_stock });

export function makeHandler(getStore) {
  // Send automatically if the Cloud API is configured; always return a wa.me link as the manual fallback.
  const notify = async (env, phone, text) => (!text || !phone ? {} : { sent: await sendWhatsApp(phone, text, env), wa_link: waLink(phone, text) });

  const routes = [
    // ---------- public ----------
    ['GET', /^\/api\/menu$/, async (s) => ({ cats: CATS, slots: SLOTS, closed_days: s.closed, today: s.today(), items: (await s.menu()).map(pub) })],
    ['POST', /^\/api\/orders$/, async (s, req, env, m, ip) => {
      if (await s.limited('order:' + ip, 10, 15 * 60e3)) throw new Bad('Too many orders from this connection. Please call the shop.', 429);
      const o = await s.createOrder(await body(req));
      return { no: o.no, total: o.total_p / 100, token: o.token_p / 100, date: o.date, slot: o.slot };
    }],
    ['POST', /^\/api\/tokens\/check$/, async (s, req, env, m, ip) => {
      if (await s.limited('tcheck:' + ip, 20, 15 * 60e3)) throw new Bad('Too many tries. Please wait a few minutes.', 429);
      const bal = await s.tokenBalance((await body(req)).code);
      if (bal == null || bal <= 0) throw new Bad("That code isn't valid or has no balance left");
      return { balance: bal / 100 };
    }],
    ['POST', /^\/api\/tokens$/, async (s, req, env, m, ip) => {
      if (await s.limited('token:' + ip, 5, 15 * 60e3)) throw new Bad('Too many requests. Please call the shop.', 429);
      const t = await s.requestToken(await body(req));
      return { ref: t.ref, amount: t.amount_p / 100, to: t.to_name, status: t.status };
    }],
    ['GET', /^\/uploads\/([a-f0-9]{24})$/, async (s, req, env, m) => {
      const p = await s.photo(m[1]);
      if (!p) return new Response('Not found', { status: 404, headers: HEADERS });
      return new Response(new Uint8Array(p.data), { headers: { 'content-type': p.type, 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } });
    }],

    // ---------- admin auth ----------
    ['POST', /^\/api\/admin\/login$/, async (s, req, env, m, ip) => {
      if (await s.limited('login:' + ip, 8, 15 * 60e3)) throw new Bad('Too many attempts. Try again in 15 minutes.', 429);
      if (!env.ADMIN_PASSWORD) throw new Bad('Admin login is disabled: set the ADMIN_PASSWORD secret');
      if (!(await passOk((await body(req)).password, env.ADMIN_PASSWORD))) throw new Bad('Wrong password', 401);
      const secure = new URL(req.url).protocol === 'https:' ? '; Secure' : '';
      return json({ ok: true }, 200, { 'set-cookie': `cg_admin=${await s.newSession()}; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200${secure}` });
    }, 'open'],
    ['POST', /^\/api\/admin\/logout$/, async (s, req) => {
      await s.endSession(cookie(req, 'cg_admin'));
      return json({ ok: true }, 200, { 'set-cookie': 'cg_admin=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' });
    }, 'open'],
    ['GET', /^\/api\/admin\/me$/, async (s, req) => ({ admin: await s.validSession(cookie(req, 'cg_admin')) }), 'open'],

    // ---------- admin (session required) ----------
    ['GET', /^\/api\/admin\/orders$/, (s) => s.orders()],
    ['POST', /^\/api\/admin\/orders\/(\d+)\/status$/, async (s, req, env, m) => {
      const o = await s.setStatus(Number(m[1]), (await body(req)).status);
      return { order: o, ...(await notify(env, o.phone, orderMessage(o, env))) };
    }],
    ['GET', /^\/api\/admin\/menu$/, async (s) => (await s.menu()).map(pub)],
    ['POST', /^\/api\/admin\/menu$/, async (s, req) => pub(await s.addItem(await body(req)))],
    ['PATCH', /^\/api\/admin\/menu\/(\d+)$/, async (s, req, env, m) => pub(await s.updateItem(Number(m[1]), await body(req)))],
    ['DELETE', /^\/api\/admin\/menu\/(\d+)$/, async (s, req, env, m) => ({ ok: await s.deleteItem(Number(m[1])) })],
    ['POST', /^\/api\/admin\/upload$/, async (s, req) => {
      const buf = new Uint8Array(await req.arrayBuffer());
      if (buf.length > 1.5e6) throw new Bad('Photo too large (max 1.5 MB)');
      const head = String.fromCharCode(...buf.subarray(0, 12));
      const type = buf[0] === 0xff && buf[1] === 0xd8 ? 'image/jpeg' : head.startsWith('\x89PNG') ? 'image/png'
        : head.startsWith('RIFF') && head.slice(8) === 'WEBP' ? 'image/webp' : null;
      if (!type) throw new Bad('Upload a JPG, PNG or WebP image');
      return { url: await s.savePhoto(buf, type) };
    }],
    ['GET', /^\/api\/admin\/tokens$/, (s) => s.tokens()],
    ['POST', /^\/api\/admin\/tokens$/, async (s, req, env) => {
      const t = await s.shopToken(await body(req));
      return { token: t, ...(await notify(env, t.phone, tokenMessage(t, env))) };
    }],
    ['POST', /^\/api\/admin\/tokens\/([A-Z0-9-]+)\/activate$/, async (s, req, env, m) => {
      const t = await s.activateToken(m[1]);
      return { token: t, ...(await notify(env, t.phone, tokenMessage(t, env))) };
    }],
    ['POST', /^\/api\/admin\/tokens\/([A-Z0-9-]+)\/cancel$/, async (s, req, env, m) => (await s.cancelToken(m[1]), { ok: true })],
  ];

  return async (req, env) => {
    const url = new URL(req.url), path = url.pathname.replace(/\/+$/, '') || '/';
    const route = routes.find(([method, re]) => method === req.method && re.test(path));
    if (!route) {
      if (path.startsWith('/api/') || path.startsWith('/uploads/')) return json({ error: 'Not found' }, 404);
      return env.ASSETS.fetch(req);
    }
    const [, re, fn, open] = route;
    const s = getStore(env), ip = req.headers.get('cf-connecting-ip') || 'local';
    try {
      if (path.startsWith('/api/admin/') && !open) {
        if (!(await s.validSession(cookie(req, 'cg_admin')))) return json({ error: 'Please log in again' }, 401);
        // admin writes must come from our own pages (SameSite=Strict covers most browsers; Origin check covers the rest)
        const origin = req.headers.get('origin');
        if (req.method !== 'GET' && origin && new URL(origin).host !== url.host) return json({ error: 'Forbidden' }, 403);
      }
      const out = await fn(s, req, env, path.match(re), ip);
      return out instanceof Response ? out : json(out);
    } catch (e) {
      if (e instanceof Bad) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: 'Something went wrong. Please try again.' }, 500);
    }
  };
}

const handle = makeHandler((env) => makeStore(d1(env.DB), env));
export default { fetch: handle };
