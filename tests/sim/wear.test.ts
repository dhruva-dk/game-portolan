import assert from 'node:assert/strict';
import { test } from 'node:test';
import { wearOf } from '../../src/sim/health.ts';
import { SMOKE } from '../../src/sim/tuning.ts';
import { EVEN_SHIP } from './setups.ts';

test('a ship smokes lightly below SMOKE.light of its full hull, heavily below SMOKE.heavy', () => {
  const most = EVEN_SHIP.hullPoints * 1.5,
    by = 0.01;
  const at = (share: number) => wearOf({ hull: most * share, shield: 0, most });
  assert.equal(at(1), 0);
  assert.equal(at(SMOKE.light + by), 0);
  assert.equal(at(SMOKE.light - by), 1);
  assert.equal(at(SMOKE.heavy + by), 1);
  assert.equal(at(SMOKE.heavy - by), 2);
  assert.equal(at(by), 2);
});
