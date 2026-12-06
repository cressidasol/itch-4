// Crumb & Glow bakery: shop website + order API + password-protected admin panel. No dependencies (Node 22.13+).
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, normalize, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, timingSafeEqual, randomBytes } from 'node:crypto';
import { openStore, Bad, CATS, SLOTS } from './lib/store.js';
import { orderMessage, tokenMessage, waLink, sendWhatsApp } from './lib/whatsapp.js';

const ROOT = dirname(fileURLToPath(import.meta.url));
const PUBLIC = join(ROOT, 'public');
const DATA = process.env.DATA_DIR || join(ROOT, 'data');
const UPLOADS = join(DATA, 'uploads');
const PORT = Number(process.env.PORT || 3100);
const PASS = process.env.ADMIN_PASSWORD || '';
const PROD = process.env.NODE_ENV === 'production';
if (PASS && PASS.length < 10) throw new Error('ADMIN_PASSWORD must be at least 10 characters');
if (!PASS) console.warn(PROD ? 'ADMIN_PASSWORD is not set: admin login is disabled.' : 'ADMIN_PASSWORD not set: admin login disabled. Set it to use /admin.');

export function makeApp(store = openStore(process.env.DB_FILE || join(DATA, 'bakery.db')), { password = PASS, trustProxy = process.env.TRUST_PROXY === '1' } = {}) {
  const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.webp': 'image/webp',
    '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.json': 'application/json' };
  const PAGES = { '/': 'index.html', '/menu': 'menu.html', '/order': 'order.html', '/tokens': 'tokens.html', '/admin': 'admin.html' };
  const HEADERS = {
    'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin',
    'content-security-policy': "default-src 'self'; img-src 'self' https: data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  };

  const send = (res, code, body, type = 'application/json') => {
    res.writeHead(code, { ...HEADERS, 'content-type': type, 'cache-control': 'no-store' });
    res.end(type === 'application/json' ? JSON.stringify(body) : body);
  };
  const ip = (req) => (trustProxy && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress;

  // tiny in-memory rate limiter: max n hits per window per key
  const hits = new Map();
  const limited = (key, n, ms) => {
    const now = Date.now(), arr = (hits.get(key) || []).filter((t) => now - t < ms);
    arr.push(now); hits.set(key, arr);
    if (hits.size > 5000) for (const [k, v] of hits) if (now - v[v.length - 1] > 3600e3) hits.delete(k);
    return arr.length > n;
  };

  const readBody = (req, max) => new Promise((ok, fail) => {
    const chunks = []; let size = 0;
    req.on('data', (c) => { size += c.length; if (size > max) { fail(new Bad('Request too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => ok(Buffer.concat(chunks)));
    req.on('error', fail);
  });
  const json = async (req) => {
    if (!String(req.headers['content-type']).startsWith('application/json')) throw new Bad('Expected JSON');
    try { return JSON.parse((await readBody(req, 64e3)).toString() || '{}'); } catch (e) { throw e instanceof Bad ? e : new Bad('Invalid JSON'); }
  };

  const cookie = (req, name) => (String(req.headers.cookie || '').match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`)) || [])[1];
  const secure = (req) => req.socket.encrypted || (trustProxy && req.headers['x-forwarded-proto'] === 'https') || String(process.env.BASE_URL || '').startsWith('https');
  const sha = (s) => createHash('sha256').update(String(s)).digest();
  const passOk = (p) => !!password && timingSafeEqual(sha(p), sha(password));
  const isAdmin = (req) => store.validSession(cookie(req, 'cg_admin'));
  // admin writes must come from our own pages (SameSite=Strict cookie covers most browsers; Origin check covers the rest)
  const sameOrigin = (req) => !req.headers.origin || new URL(req.headers.origin).host === req.headers.host;

  const pub = (i) => ({ id: i.id, cat: i.cat, name: i.name, desc: i.descr, price: i.price_p / 100, tag: i.tag, photo: i.photo, in_stock: !!i.in_stock });
  const forBuyer = (t) => ({ ref: t.ref, amount: t.amount_p / 100, to: t.to_name, status: t.status });

  // Send automatically if the Cloud API is configured; always return a wa.me link as the manual fallback.
  async function notify(phone, text) {
    if (!text || !phone) return {};
    return { sent: await sendWhatsApp(phone, text), wa_link: waLink(phone, text) };
  }

  const routes = [
    // ---------- public ----------
    ['GET', /^\/api\/menu$/, () => ({ cats: CATS, slots: SLOTS, closed_days: (process.env.CLOSED_DAYS ?? '1').split(',').filter(Boolean).map(Number), items: store.menu().map(pub) })],
    ['POST', /^\/api\/orders$/, async (req) => {
      if (limited('order:' + ip(req), 10, 15 * 60e3)) throw Object.assign(new Bad('Too many orders from this connection. Please call the shop.'), { code: 429 });
      const o = store.createOrder(await json(req));
      return { no: o.no, total: o.total_p / 100, token: o.token_p / 100, date: o.date, slot: o.slot };
    }],
    ['POST', /^\/api\/tokens\/check$/, async (req) => {
      if (limited('tcheck:' + ip(req), 20, 15 * 60e3)) throw Object.assign(new Bad('Too many tries. Please wait a few minutes.'), { code: 429 });
      const bal = store.tokenBalance((await json(req)).code);
      if (bal == null || bal <= 0) throw new Bad("That code isn't valid or has no balance left");
      return { balance: bal / 100 };
    }],
    ['POST', /^\/api\/tokens$/, async (req) => {
      if (limited('token:' + ip(req), 5, 15 * 60e3)) throw Object.assign(new Bad('Too many requests. Please call the shop.'), { code: 429 });
      return forBuyer(store.requestToken(await json(req)));
    }],

    // ---------- admin auth ----------
    ['POST', /^\/api\/admin\/login$/, async (req, res) => {
      if (limited('login:' + ip(req), 8, 15 * 60e3)) throw Object.assign(new Bad('Too many attempts. Try again in 15 minutes.'), { code: 429 });
      if (!password) throw new Bad('Admin login is disabled: set ADMIN_PASSWORD on the server');
      if (!passOk((await json(req)).password)) throw Object.assign(new Bad('Wrong password'), { code: 401 });
      res.setHeader('set-cookie', `cg_admin=${store.newSession()}; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200${secure(req) ? '; Secure' : ''}`);
      return { ok: true };
    }, true],
    ['POST', /^\/api\/admin\/logout$/, (req, res) => {
      store.endSession(cookie(req, 'cg_admin'));
      res.setHeader('set-cookie', 'cg_admin=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
      return { ok: true };
    }, true],
    ['GET', /^\/api\/admin\/me$/, (req) => ({ admin: isAdmin(req) }), true],

    // ---------- admin (session required) ----------
    ['GET', /^\/api\/admin\/orders$/, () => store.orders()],
    ['POST', /^\/api\/admin\/orders\/(\d+)\/status$/, async (req, res, m) => {
      const o = store.setStatus(Number(m[1]), (await json(req)).status);
      return { order: o, ...(await notify(o.phone, orderMessage(o))) };
    }],
    ['GET', /^\/api\/admin\/menu$/, () => store.menu().map(pub)],
    ['POST', /^\/api\/admin\/menu$/, async (req) => pub(store.addItem(await json(req)))],
    ['PATCH', /^\/api\/admin\/menu\/(\d+)$/, async (req, res, m) => pub(store.updateItem(Number(m[1]), await json(req)))],
    ['DELETE', /^\/api\/admin\/menu\/(\d+)$/, (req, res, m) => ({ ok: store.deleteItem(Number(m[1])) })],
    ['POST', /^\/api\/admin\/upload$/, async (req) => {
      const buf = await readBody(req, 4 * 1024 * 1024);
      const ext = buf[0] === 0xff && buf[1] === 0xd8 ? '.jpg' : buf.subarray(0, 4).toString('hex') === '89504e47' ? '.png'
        : buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP' ? '.webp' : null;
      if (!ext) throw new Bad('Upload a JPG, PNG or WebP image (max 4 MB)');
      await mkdir(UPLOADS, { recursive: true });
      const name = randomBytes(12).toString('hex') + ext;
      await writeFile(join(UPLOADS, name), buf);
      return { url: '/uploads/' + name };
    }],
    ['GET', /^\/api\/admin\/tokens$/, () => store.tokens()],
    ['POST', /^\/api\/admin\/tokens$/, async (req) => {
      const t = store.shopToken(await json(req));
      return { token: t, ...(await notify(t.phone, tokenMessage(t))) };
    }],
    ['POST', /^\/api\/admin\/tokens\/([A-Z0-9-]+)\/activate$/, async (req, res, m) => {
      const t = store.activateToken(m[1]);
      return { token: t, ...(await notify(t.phone, tokenMessage(t))) };
    }],
    ['POST', /^\/api\/admin\/tokens\/([A-Z0-9-]+)\/cancel$/, (req, res, m) => (store.cancelToken(m[1]), { ok: true })],
  ];

  async function serveFile(res, file, cache) {
    try {
      const body = await readFile(file);
      res.writeHead(200, { ...HEADERS, 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': cache });
      res.end(body);
    } catch { send(res, 404, 'Not found', 'text/plain; charset=utf-8'); }
  }

  return async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const p = url.pathname.replace(/\/+$/, '') || '/';
    try {
      for (const [method, re, fn, open] of routes) {
        const m = p.match(re);
        if (!m || req.method !== method) continue;
        if (p.startsWith('/api/admin/') && !open) {
          if (!isAdmin(req)) return send(res, 401, { error: 'Please log in again' });
          if (req.method !== 'GET' && !sameOrigin(req)) return send(res, 403, { error: 'Forbidden' });
        }
        return send(res, 200, await fn(req, res, m));
      }
      if (p.startsWith('/api/')) return send(res, 404, { error: 'Not found' });
      if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed', 'text/plain');
      if (PAGES[p]) return serveFile(res, join(PUBLIC, PAGES[p]), 'no-cache');
      if (p.startsWith('/uploads/') && /^\/uploads\/[a-f0-9]{24}\.(jpg|png|webp)$/.test(p)) return serveFile(res, join(UPLOADS, p.slice(9)), 'public, max-age=31536000, immutable');
      const file = normalize(join(PUBLIC, p));
      if (!file.startsWith(PUBLIC + '/') || p.includes('..')) return send(res, 403, 'Forbidden', 'text/plain');
      return serveFile(res, file, extname(file) === '.html' ? 'no-cache' : 'public, max-age=3600');
    } catch (e) {
      if (e instanceof Bad) return send(res, e.code || 400, { error: e.message });
      console.error(e);
      return send(res, 500, { error: 'Something went wrong. Please try again.' });
    }
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  createServer(makeApp()).listen(PORT, () => console.log(`Bakery running on http://localhost:${PORT}  (admin: /admin)`));
}
