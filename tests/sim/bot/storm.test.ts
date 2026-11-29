import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshMemory, think } from '../../../src/sim/bot/bot.ts';
import { afloat } from '../../../src/sim/collision.ts';
import { build, building, fieldAt } from '../../../src/sim/distance-field.ts';
import { navGridOf } from '../../../src/sim/nav-grid.ts';
import type { Depth } from '../../../src/sim/grounding.ts';
import { shipAt } from '../../../src/sim/ship.ts';
import type { Cap, Storm } from '../../../src/sim/storm.ts';
import { R, along, distance, dot, frameAt } from '../../../src/math/sphere.ts';
import { fromLatLon } from '../../../tools/math/lat-lon.ts';
import { ownOf, botOf } from '../setups.ts';

const center = fromLatLon(0.2, 0.3),
  { north, east } = frameAt(center);
const offsets = (p: readonly number[]) => ({
  n: R * Math.asin(dot(p as [number, number, number], north)),
  e: R * Math.asin(dot(p as [number, number, number], east)),
});
const walled: Depth = (p) => {
  const { n, e } = offsets(p);
  return Math.abs(n - 200) < 15 && Math.abs(e) < 350 ? -4 : 20;
};
const ch = navGridOf(walled);
const next: Cap = { center, radius: 300 / R },
  heart = 0.6 * 300;
const found = building(ch, (p) => distance(p, center) <= heart);
while (!build(found, 1e6));
const storm: Storm = {
  center,
  radius: 900 / R,
  next,
  closing: false,
  secondsToNext: 10,
  secondsToShut: 30,
  phase: 2,
  final: false,
  damage: 0.03,
};

test('a bot behind a wall inside the next cap reckons itself outside it by water, and makes down the way in', () => {
  const at = along(center, north, 240).p;
  const sea = {
    depth: walled,
    chart: ch,
    storm,
    calm: { cap: next, field: found.field, heart },
  };
  for (const seed of [1, 2, 3, 4, 5]) {
    const own = afloat(1, shipAt(at, north));
    let m = freshMemory(seed, at);
    for (let k = 0; k < 7; k++)
      m = think(ownOf(own), [], sea, m, botOf(seed)).memory;
    assert.equal(m.mode, 'storm', `${seed}: ${m.mode}`);
    const here = fieldAt(ch, found.field, at),
      there = fieldAt(ch, found.field, m.goal);
    assert.ok(there < here - 100, `${seed}: ${here} -> ${there}`);
    let free = freshMemory(seed, at);
    for (let k = 0; k < 7; k++)
      free = think(
        ownOf(own),
        [],
        { depth: walled, chart: ch, storm },
        free,
        botOf(seed)
      ).memory;
    assert.notEqual(free.mode, 'storm');
  }
});
