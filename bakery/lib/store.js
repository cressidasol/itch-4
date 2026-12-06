// Bakery data: menu items, orders, gift tokens, admin sessions, photos. Money is integer pence.
// Works on any adapter with all/first/run/batch (Cloudflare D1 in production, node:sqlite in tests).

export const CATS = [
  { id: 'cupcakes', name: 'Cupcakes' },
  { id: 'cakes', name: 'Whole cakes' },
  { id: 'cookies', name: 'Cookies & bakes' },
  { id: 'bread', name: 'Bread & pastry' },
];
export const SLOTS = ['8–10am', '10am–12pm', '12–2pm', '2–4pm'];
export const DESIGNS = ['party', 'cupcakes', 'croissants'];
const NEXT = { new: ['confirmed', 'rejected'], confirmed: ['ready', 'rejected'], ready: ['collected', 'rejected'], collected: [], rejected: [] };

export class Bad extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } } // user-facing, becomes an HTTP error

const str = (v, max, field, required = true) => {
  const s = String(v ?? '').trim();
  if (required && !s) throw new Bad(`${field} is required`);
  if (s.length > max) throw new Bad(`${field} is too long (max ${max} characters)`);
  return s;
};

// Calendar date (YYYY-MM-DD) in the shop's timezone; Workers run in UTC.
export function ymd(d, tz = 'Europe/London') {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

// Phone to WhatsApp digits (E.164 without +). Local numbers starting with 0 get the shop's country code.
export function normPhone(v, cc = '44') {
  let s = String(v ?? '').trim().replace(/[\s().-]/g, '');
  if (s.startsWith('+')) s = s.slice(1);
  else if (s.startsWith('00')) s = s.slice(2);
  else if (s.startsWith('0')) s = cc + s.slice(1);
  if (!/^\d{8,15}$/.test(s)) throw new Bad('Please enter a valid WhatsApp number');
  return s;
}

// Collection date: real date, from today, within 60 days, not a closed weekday.
export function checkDate(v, now = new Date(), closed = [1], tz = 'Europe/London') {
  const s = String(v ?? '');
  const d = new Date(s + 'T12:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || isNaN(d) || d.toISOString().slice(0, 10) !== s) throw new Bad('Please pick a collection date');
  const today = ymd(now, tz), max = ymd(new Date(now.getTime() + 60 * 864e5), tz);
  if (s < today) throw new Bad('That date has already passed');
  if (s > max) throw new Bad('We take orders up to 60 days ahead');
  if (closed.includes(d.getUTCDay())) throw new Bad("We're closed that day. Please pick another");
  return s;
}

const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 chars: byte % 32 is unbiased
export const code = (len) => Array.from(crypto.getRandomValues(new Uint8Array(len)), (b) => ALPHA[b % 32]).join('');
const hex = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('');

export function makeStore(db, cfg = {}) {
  const cc = cfg.COUNTRY_CODE || '44', tz = cfg.SHOP_TZ || 'Europe/London';
  const closed = String(cfg.CLOSED_DAYS ?? '1').split(',').filter(Boolean).map(Number);
  const item = (id) => db.first('SELECT * FROM items WHERE id = ?', [id]);
  const withItems = async (o) => o && { ...o, items: await db.all('SELECT item_id, name, price_p, qty FROM order_items WHERE order_no = ?', [o.no]) };

  function itemInput(b, partial) {
    const out = {};
    if (!partial || 'name' in b) out.name = str(b.name, 60, 'Name');
    if (!partial || 'cat' in b) { if (!CATS.some((c) => c.id === b.cat)) throw new Bad('Pick a category'); out.cat = b.cat; }
    if (!partial || 'price' in b) {
      const p = Math.round(Number(b.price) * 100);
      if (!Number.isFinite(p) || p <= 0 || p > 100000) throw new Bad('Price must be between 0.01 and 1000');
      out.price_p = p;
    }
    if (!partial || 'desc' in b) out.descr = str(b.desc, 200, 'Description', false);
    if (!partial || 'tag' in b) out.tag = str(b.tag, 20, 'Tag', false);
    if (!partial || 'photo' in b) {
      out.photo = str(b.photo, 500, 'Photo', false);
      if (out.photo && !/^(https:\/\/|\/uploads\/[a-f0-9]{24}$)/.test(out.photo)) throw new Bad('Photo must be an https:// link or an upload');
    }
    if ('in_stock' in b) out.in_stock = b.in_stock ? 1 : 0;
    return out;
  }

  return {
    today: () => ymd(new Date(), tz),
    closed,
    // ---------- menu ----------
    menu: () => db.all('SELECT * FROM items ORDER BY cat, id'),
    async addItem(b) {
      const v = itemInput(b, false);
      const r = await db.run('INSERT INTO items (cat, name, descr, price_p, tag, photo, in_stock) VALUES (?,?,?,?,?,?,?)', [v.cat, v.name, v.descr, v.price_p, v.tag, v.photo, v.in_stock ?? 1]);
      return item(r.lastId);
    },
    async updateItem(id, b) {
      if (!(await item(id))) throw new Bad('Item not found', 404);
      const v = itemInput(b, true), keys = Object.keys(v);
      if (keys.length) await db.run(`UPDATE items SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, [...keys.map((k) => v[k]), id]);
      return item(id);
    },
    async deleteItem(id) { return (await db.run('DELETE FROM items WHERE id = ?', [id])).changes > 0; },

    // ---------- orders ----------
    async createOrder(b, now = new Date()) {
      if (!Array.isArray(b.items) || !b.items.length) throw new Bad('Your basket is empty');
      const qty = new Map();
      for (const l of b.items.slice(0, 50)) {
        const id = Number(l?.id), q = Number(l?.qty);
        if (!Number.isInteger(id) || !Number.isInteger(q) || q < 1 || q > 50) throw new Bad('Invalid basket');
        qty.set(id, Math.min(50, (qty.get(id) || 0) + q));
      }
      const name = str(b.name, 60, 'Name'), phone = normPhone(b.phone, cc);
      const email = str(b.email, 120, 'Email', false);
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Bad('Please check your email address');
      const date = checkDate(b.date, now, closed, tz), notes = str(b.notes, 300, 'Notes', false);
      if (!SLOTS.includes(b.slot)) throw new Bad('Please pick a collection time');
      const tokenCode = String(b.token || '').trim().toUpperCase() || null;

      const ids = [...qty.keys()];
      const found = new Map((await db.all(`SELECT * FROM items WHERE id IN (${ids.map(() => '?').join(',')})`, ids)).map((i) => [i.id, i]));
      const lines = ids.map((id) => {
        const it = found.get(id);
        if (!it) throw new Bad('Something in your basket is no longer on the menu. Please refresh.');
        if (!it.in_stock) throw new Bad(`Sorry, ${it.name} has sold out. Please remove it from your basket.`);
        return { it, q: qty.get(id) };
      });
      const subtotal = lines.reduce((s, l) => s + l.it.price_p * l.q, 0);
      let tokenP = 0;
      if (tokenCode) {
        const t = await db.first("SELECT balance_p FROM tokens WHERE code = ? AND status = 'active'", [tokenCode]);
        if (!t || t.balance_p <= 0) throw new Bad("That gift token code isn't valid or has no balance left");
        tokenP = Math.min(t.balance_p, subtotal);
      }
      const no = 'CG-' + code(5);
      // one atomic batch; the token debit only applies if the balance is still there
      const res = await db.batch([
        ...(tokenP ? [["UPDATE tokens SET balance_p = balance_p - ? WHERE code = ? AND status = 'active' AND balance_p >= ?", [tokenP, tokenCode, tokenP]]] : []),
        ['INSERT INTO orders (no, name, phone, email, date, slot, notes, subtotal_p, token_code, token_p, total_p) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
          [no, name, phone, email, date, b.slot, notes, subtotal, tokenP ? tokenCode : null, tokenP, subtotal - tokenP]],
        ...lines.map((l) => ['INSERT INTO order_items (order_no, item_id, name, price_p, qty) VALUES (?,?,?,?,?)', [no, l.it.id, l.it.name, l.it.price_p, l.q]]),
      ]);
      if (tokenP && !res[0].changes) { // token was spent elsewhere in the meantime: undo
        await db.batch([['DELETE FROM order_items WHERE order_no = ?', [no]], ['DELETE FROM orders WHERE no = ?', [no]]]);
        throw new Bad("That gift token has just been used. Please check its balance and try again.");
      }
      return withItems(await db.first('SELECT * FROM orders WHERE no = ?', [no]));
    },
    // open orders, plus everything from the last 14 days
    async orders() {
      const os = await db.all(`SELECT * FROM orders WHERE status IN ('new','confirmed','ready') OR created_at >= datetime('now','-14 days') ORDER BY
        CASE status WHEN 'new' THEN 0 WHEN 'confirmed' THEN 1 WHEN 'ready' THEN 2 ELSE 3 END, date, id DESC LIMIT 500`);
      if (!os.length) return [];
      const items = await db.all(`SELECT order_no, item_id, name, price_p, qty FROM order_items WHERE order_no IN (${os.map(() => '?').join(',')})`, os.map((o) => o.no));
      return os.map((o) => ({ ...o, items: items.filter((i) => i.order_no === o.no) }));
    },
    order: async (id) => withItems(await db.first('SELECT * FROM orders WHERE id = ?', [id])),
    async setStatus(id, status) {
      const o = await db.first('SELECT * FROM orders WHERE id = ?', [id]);
      if (!o) throw new Bad('Order not found', 404);
      if (!NEXT[o.status]?.includes(status)) throw new Bad(`Can't move an order from ${o.status} to ${status}`);
      const res = await db.batch([
        ['UPDATE orders SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = ?', [status, id, o.status]],
        // give gift token money back once, on cancellation
        ...(status === 'rejected' && o.token_p ? [
          ["UPDATE tokens SET balance_p = balance_p + ? WHERE code = ? AND (SELECT token_refunded FROM orders WHERE id = ? AND status = 'rejected') = 0", [o.token_p, o.token_code, id]],
          ['UPDATE orders SET token_refunded = 1 WHERE id = ?', [id]]] : []),
      ]);
      if (!res[0].changes) throw new Bad('This order was just changed by someone else. Refresh and try again.', 409);
      return withItems(await db.first('SELECT * FROM orders WHERE id = ?', [id]));
    },

    // ---------- gift tokens ----------
    // Customer request stays 'pending' until the shop takes payment and activates it; the buyer never sees the code before that.
    async requestToken(b) {
      const amount = Number(b.amount);
      if (!Number.isInteger(amount) || amount < 5 || amount > 200) throw new Bad('Amount must be a whole number from 5 to 200');
      const t = [str(b.to, 30, 'Their name'), str(b.from, 30, 'Your name'), normPhone(b.phone, cc), str(b.note, 140, 'Note', false), DESIGNS.includes(b.design) ? b.design : 'party'];
      const c = 'CG-' + code(4) + '-' + code(4);
      await db.run("INSERT INTO tokens (code, ref, amount_p, balance_p, to_name, from_name, phone, note, design) VALUES (?, (SELECT COUNT(*) + 1 FROM tokens), ?,?,?,?,?,?,?)", [c, amount * 100, amount * 100, ...t]);
      return db.first('SELECT * FROM tokens WHERE code = ?', [c]);
    },
    // Sold at the counter: active immediately.
    async shopToken(b) {
      const amount = Number(b.amount);
      if (!Number.isInteger(amount) || amount < 1 || amount > 500) throw new Bad('Amount must be a whole number from 1 to 500');
      const c = 'CG-' + code(4) + '-' + code(4);
      await db.run("INSERT INTO tokens (code, ref, amount_p, balance_p, status, to_name, phone) VALUES (?, (SELECT COUNT(*) + 1 FROM tokens), ?,?,'active',?,?)",
        [c, amount * 100, amount * 100, str(b.to, 30, 'Name'), b.phone ? normPhone(b.phone, cc) : '']);
      return db.first('SELECT * FROM tokens WHERE code = ?', [c]);
    },
    async activateToken(c) {
      if (!(await db.run("UPDATE tokens SET status = 'active' WHERE code = ? AND status = 'pending'", [c])).changes) throw new Bad('Token not found or already active');
      return db.first('SELECT * FROM tokens WHERE code = ?', [c]);
    },
    async cancelToken(c) {
      if (!(await db.run("UPDATE tokens SET status = 'cancelled' WHERE code = ? AND status = 'pending'", [c])).changes) throw new Bad('Only pending tokens can be cancelled');
    },
    tokens: () => db.all("SELECT * FROM tokens ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, created_at DESC, ref DESC LIMIT 300"),
    async tokenBalance(c) {
      const t = await db.first("SELECT balance_p FROM tokens WHERE code = ? AND status = 'active'", [String(c || '').trim().toUpperCase()]);
      return t ? t.balance_p : null;
    },

    // ---------- admin sessions ----------
    async newSession(ttlMs = 12 * 3600e3) {
      const id = hex(32);
      await db.batch([['DELETE FROM sessions WHERE expires < ?', [Date.now()]], ['INSERT INTO sessions (id, expires) VALUES (?, ?)', [id, Date.now() + ttlMs]]]);
      return id;
    },
    validSession: async (id) => !!id && !!(await db.first('SELECT 1 AS ok FROM sessions WHERE id = ? AND expires > ?', [String(id), Date.now()])),
    endSession: (id) => db.run('DELETE FROM sessions WHERE id = ?', [String(id || '')]),

    // ---------- rate limiting (shared across Worker instances) ----------
    async limited(key, n, ms) {
      const now = Date.now();
      const [, , c] = await db.batch([['DELETE FROM hits WHERE ts < ?', [now - 3600e3]], ['INSERT INTO hits (k, ts) VALUES (?, ?)', [key, now]],
        ['SELECT COUNT(*) AS n FROM hits WHERE k = ? AND ts > ?', [key, now - ms]]]);
      return c.rows[0].n > n;
    },

    // ---------- photos (stored in the DB; admin resizes before upload) ----------
    async savePhoto(bytes, type) {
      const id = hex(12);
      await db.run('INSERT INTO photos (id, type, data) VALUES (?, ?, ?)', [id, type, bytes]);
      return '/uploads/' + id;
    },
    photo: (id) => db.first('SELECT type, data FROM photos WHERE id = ?', [id]),
  };
}
