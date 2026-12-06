import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { openStore, normPhone, checkDate, ymd, Bad } from '../lib/store.js';
import { orderMessage } from '../lib/whatsapp.js';
import { makeApp } from '../server.js';

const tue = new Date('2026-12-08T09:00:00'); // a Tuesday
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

test('order prices come from the server menu, not the client', () => {
  const s = openStore(':memory:');
  const price = s.menu().find((i) => i.id === 1).price_p;
  const o = order(s, { items: [{ id: 1, qty: 2, price: 0.01 }] });
  assert.equal(o.subtotal_p, price * 2);
  assert.equal(o.total_p, price * 2);
  assert.match(o.no, /^CG-[A-Z2-9]{5}$/);
});

test('sold-out and deleted items cannot be ordered', () => {
  const s = openStore(':memory:');
  s.updateItem(1, { in_stock: false });
  assert.throws(() => order(s), /sold out/);
  s.deleteItem(2);
  assert.throws(() => order(s, { items: [{ id: 2, qty: 1 }] }), /no longer on the menu/);
});

test('gift token: pending until activated, spent on order, refunded on rejection', () => {
  const s = openStore(':memory:');
  const t = s.requestToken({ amount: 10, to: 'Rosie', from: 'Sam', phone: '07700900123' });
  assert.equal(s.tokenBalance(t.code), null); // not usable before payment
  assert.throws(() => order(s, { token: t.code }), /isn't valid/);
  s.activateToken(t.code);
  const o = order(s, { token: t.code.toLowerCase() });
  const spent = Math.min(1000, o.subtotal_p);
  assert.equal(o.token_p, spent);
  assert.equal(s.tokenBalance(t.code), 1000 - spent);
  s.setStatus(o.id, 'rejected');
  assert.equal(s.tokenBalance(t.code), 1000);
});

test('order status moves forward only', () => {
  const s = openStore(':memory:');
  const o = order(s);
  assert.throws(() => s.setStatus(o.id, 'collected'), /Can't move/);
  assert.equal(s.setStatus(o.id, 'confirmed').status, 'confirmed');
  assert.match(orderMessage(s.order(o.id)), /is confirmed/);
});

test('menu item validation', () => {
  const s = openStore(':memory:');
  assert.throws(() => s.addItem({ name: 'X', cat: 'nope', price: 2 }), /category/);
  assert.throws(() => s.addItem({ name: 'X', cat: 'cakes', price: -1 }), /Price/);
  assert.throws(() => s.addItem({ name: 'X', cat: 'cakes', price: 2, photo: 'javascript:alert(1)' }), /https/);
  assert.equal(s.addItem({ name: 'Lemon Drizzle', cat: 'cakes', price: '24.50' }).price_p, 2450);
});

test('admin API needs a session; login works with the right password only', async () => {
  const srv = createServer(makeApp(openStore(':memory:'), { password: 'correct-horse-battery' }));
  await new Promise((r) => srv.listen(0, r));
  const base = `http://localhost:${srv.address().port}`;
  const post = (p, body, headers = {}) => fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  try {
    assert.equal((await fetch(base + '/api/admin/orders')).status, 401);
    assert.equal((await post('/api/admin/login', { password: 'wrong-password!' })).status, 401);
    const ok = await post('/api/admin/login', { password: 'correct-horse-battery' });
    assert.equal(ok.status, 200);
    const cookie = ok.headers.get('set-cookie').split(';')[0];
    assert.match(ok.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/);
    assert.equal((await fetch(base + '/api/admin/orders', { headers: { cookie } })).status, 200);
    // cross-site write is refused even with the cookie
    assert.equal((await post('/api/admin/menu', { name: 'X', cat: 'cakes', price: 1 }, { cookie, origin: 'https://evil.example' })).status, 403);
    // public: menu + order
    const menu = await (await fetch(base + '/api/menu')).json();
    assert.ok(menu.items.length > 10);
    const d = new Date(); d.setDate(d.getDate() + 2); if (d.getDay() === 1) d.setDate(d.getDate() + 1);
    const r = await post('/api/orders', { items: [{ id: menu.items[0].id, qty: 1 }], name: 'Jo', phone: '07700900123', date: ymd(d), slot: menu.slots[0] });
    assert.equal(r.status, 200, await r.clone().text());
    assert.equal((await fetch(base + '/../server.js')).status, 404);
  } finally { srv.close(); }
});
