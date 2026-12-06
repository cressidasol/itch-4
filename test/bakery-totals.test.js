import { test } from 'node:test';
import assert from 'node:assert/strict';
import { totals } from '../bakery/site.js';

test('bakery order totals', () => {
  assert.deepEqual(totals([], true), { sub: 0, ship: 0, total: 0 });
  // 1 kg Strawberry Cloud (950) + 2 croissants (220) with delivery under ₹1,500
  assert.deepEqual(totals([{ name: 'Strawberry Cloud', size: 1, qty: 1 }, { name: 'Butter Croissant', size: 0, qty: 2 }], true),
    { sub: 1170, ship: 60, total: 1230 });
  assert.equal(totals([{ name: 'Strawberry Cheesecake', size: 1, qty: 1 }], true).ship, 60); // ₹1,450 is under the free line
  assert.equal(totals([{ name: 'Strawberry Cheesecake', size: 1, qty: 2 }], true).ship, 0);
  assert.equal(totals([{ name: 'Butter Croissant', size: 0, qty: 1 }], false).ship, 0); // pickup
});
