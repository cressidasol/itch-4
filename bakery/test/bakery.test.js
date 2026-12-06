import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeStore, normPhone, checkDate, ymd, Bad } from '../lib/store.js';
import { orderMessage } from '../lib/whatsapp.js';
import { makeHandler } from '../src/worker.js';
import { sqlite } from './sqlite.js';

const tue = new Date('2026-12-08T09:00:00Z'); // a Tuesday
const fresh = () => makeStore(sqlite());
const order = (s, over = {}) => s.createOrder({ items: [{ id: 1, qty: 2 }], name: 'Jo Bloggs', phone: '07700 900123', date: '2026-12-09', slot: '8–10am', ...over }, tue);

test('phone numbers become WhatsApp digits', () => {
  assert.equal(normPhone('07700 900123', '44'), '447700900123');
  assert.equal(normPhone('+91 98765-43210'), '919876543210');
  assert.throws(() => normPhone('12'), Bad);
});

test('collection dates: no past, no closed days, max 60 days', () => {
  assert.equal(checkDate('2026-12-09', tue, [1]), '2026-12-09');
  assert.throws(() => checkDate('2026-12-07', tue, [1]), /passed/);
  assert.throws(() => checkDate('2026-12-14', tue, [1]), /closed/); // Monday
  assert.throws(() => checkDate('2027-03-01', tue, [1]), /60 days/);
  assert.throws(() => checkDate('2026-02-31', tue, [1]), Bad);
});

test('order prices come from the server menu, not the client', async () => {
  const s = fresh();
  const price = (await s.menu()).find((i) => i.id === 1).price_p;
  const o = await order(s, { items: [{ id: 1, qty: 2, price: 0.01 }] });
  assert.equal(o.subtotal_p, price * 2);
  assert.equal(o.total_p, price * 2);
  assert.match(o.no, /^CG-[A-Z2-9]{5}$/);
});

test('sold-out and deleted items cannot be ordered', async () => {
  const s = fresh();
  await s.updateItem(1, { in_stock: false });
  await assert.rejects(order(s), /sold out/);
  await s.deleteItem(2);
  await assert.rejects(order(s, { items: [{ id: 2, qty: 1 }] }), /no longer on the menu/);
});

test('gift token: pending until activated, spent on order, refunded once on rejection', async () => {
  const s = fresh();
  const t = await s.requestToken({ amount: 10, to: 'Rosie', from: 'Sam', phone: '07700900123' });
  assert.equal(await s.tokenBalance(t.code), null); // not usable before payment
  await assert.rejects(order(s, { token: t.code }), /isn't valid/);
  await s.activateToken(t.code);
  const o = await order(s, { token: t.code.toLowerCase() });
  const spent = Math.min(1000, o.subtotal_p);
  assert.equal(o.token_p, spent);
  assert.equal(await s.tokenBalance(t.code), 1000 - spent);
  await s.setStatus(o.id, 'rejected');
  assert.equal(await s.tokenBalance(t.code), 1000);
  await assert.rejects(s.setStatus(o.id, 'rejected'), /Can't move/);
  assert.equal(await s.tokenBalance(t.code), 1000);
});

test('a token cannot be spent twice at the same moment', async () => {
  const s = fresh();
  const t = await s.shopToken({ amount: 5, to: 'Rosie' });
  const rs = await Promise.allSettled([order(s, { token: t.code }), order(s, { token: t.code })]);
  const used = rs.filter((r) => r.status === 'fulfilled').reduce((a, r) => a + r.value.token_p, 0);
  assert.ok(used <= 500, `spent ${used}p of a 500p token`);
  assert.ok((await s.tokenBalance(t.code)) >= 0);
});

test('order status moves forward only', async () => {
  const s = fresh();
  const o = await order(s);
  await assert.rejects(s.setStatus(o.id, 'collected'), /Can't move/);
  assert.equal((await s.setStatus(o.id, 'confirmed')).status, 'confirmed');
  assert.match(orderMessage(await s.order(o.id)), /is confirmed/);
});

test('menu item validation', async () => {
  const s = fresh();
  await assert.rejects(s.addItem({ name: 'X', cat: 'nope', price: 2 }), /category/);
  await assert.rejects(s.addItem({ name: 'X', cat: 'cakes', price: -1 }), /Price/);
  await assert.rejects(s.addItem({ name: 'X', cat: 'cakes', price: 2, photo: 'javascript:alert(1)' }), /https/);
  assert.equal((await s.addItem({ name: 'Lemon Drizzle', cat: 'cakes', price: '24.50' })).price_p, 2450);
});

test('worker: admin needs a session, login, origin check, public order, photo upload', async () => {
  const store = fresh();
  const env = { ADMIN_PASSWORD: 'correct-horse-battery', ASSETS: { fetch: () => new Response('page') } };
  const h = makeHandler(() => store);
  const base = 'https://shop.test';
  const call = (p, init = {}) => h(new Request(base + p, init), env);
  const post = (p, body, headers = {}) => call(p, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });

  assert.equal((await call('/api/admin/orders')).status, 401);
  assert.equal((await post('/api/admin/login', { password: 'wrong-password!' })).status, 401);
  const ok = await post('/api/admin/login', { password: 'correct-horse-battery' });
  assert.equal(ok.status, 200);
  assert.match(ok.headers.get('set-cookie'), /HttpOnly; SameSite=Strict; Path=\/; Max-Age=43200; Secure/);
  const cookie = ok.headers.get('set-cookie').split(';')[0];
  assert.equal((await call('/api/admin/orders', { headers: { cookie } })).status, 200);
  // cross-site write is refused even with the cookie
  assert.equal((await post('/api/admin/menu', { name: 'X', cat: 'cakes', price: 1 }, { cookie, origin: 'https://evil.example' })).status, 403);
  assert.equal((await post('/api/admin/menu', { name: 'X', cat: 'cakes', price: 1 }, { cookie, origin: base })).status, 200);

  // photo upload: only real images, served back with their type
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  assert.equal((await call('/api/admin/upload', { method: 'POST', headers: { cookie }, body: new TextEncoder().encode('<svg onload=x>') })).status, 400);
  const up = await (await call('/api/admin/upload', { method: 'POST', headers: { cookie }, body: png })).json();
  const img = await call(up.url);
  assert.equal(img.headers.get('content-type'), 'image/png');
  assert.equal((await img.arrayBuffer()).byteLength, png.length);

  // public: menu + order, status change gives a wa.me link
  const menu = await (await call('/api/menu')).json();
  assert.ok(menu.items.length > 10);
  const d = new Date(Date.now() + 2 * 864e5); if (d.getUTCDay() === 1) d.setUTCDate(d.getUTCDate() + 1);
  const r = await post('/api/orders', { items: [{ id: menu.items[0].id, qty: 1 }], name: 'Jo', phone: '07700900123', date: ymd(d), slot: menu.slots[0] });
  assert.equal(r.status, 200, await r.clone().text());
  const [o] = await (await call('/api/admin/orders', { headers: { cookie } })).json();
  const st = await (await post(`/api/admin/orders/${o.id}/status`, { status: 'confirmed' }, { cookie })).json();
  assert.match(st.wa_link, /^https:\/\/wa\.me\/447700900123\?text=/);

  assert.equal((await call('/api/nope')).status, 404);
  assert.equal(await (await call('/menu.html')).text(), 'page'); // pages come from static assets
});
