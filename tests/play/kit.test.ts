import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kitOf } from '../../src/play/kit.ts';
import { crewOf } from '../../src/sim/battle.ts';
import { EVEN_SHIP } from '../sim/setups.ts';

test('the kit shows the heals carried, the one in use and how far along, and the gust as a share of its capacity', () => {
  const c = crewOf(0, EVEN_SHIP);
  const idle = kitOf(c);
  assert.deepEqual(idle.heals, c.hold.items);
  assert.equal(idle.using, null);
  assert.equal(idle.gust, c.gust.meter / EVEN_SHIP.gustCapacity);
  assert.equal(idle.blowing, false);
  const busy = kitOf({
    ...c,
    hold: {
      items: ['rare', null, 'common'],
      using: { slot: 2, left: 1, of: 4 },
    },
    gust: { ...c.gust, meter: EVEN_SHIP.gustCapacity / 2, on: true },
  });
  assert.equal(idle.using, null, 'each kit is its own value');
  assert.equal(idle.blowing, false);
  assert.deepEqual(busy.heals, ['rare', null, 'common']);
  assert.deepEqual(busy.using, { slot: 2, done: 0.75 });
  assert.equal(busy.gust, 0.5);
  assert.equal(busy.blowing, true);
});
