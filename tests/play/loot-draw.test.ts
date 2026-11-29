import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawLoot, lootDrawnOf } from '../../src/play/loot-draw.ts';
import { LOOT_DRAWN } from '../../src/play/tuning.ts';
import { R, along, bearingAt, type Vec3 } from '../../src/math/sphere.ts';
import type { Loot } from '../../src/sim/loot.ts';

const here: Vec3 = [0, 0, 1];
const pieceAt = (id: number, meters: number): Loot => ({
  id,
  at: along(here, bearingAt(here, 0), meters).p,
  heal: id % 2 ? 'rare' : 'common',
  age: 0,
  way: [0, 0, 0],
});

test('loot is drawn only near the eye, riding the sea only near the ship, its birth or long ago', () => {
  const ld = lootDrawnOf(() => 2),
    born = (id: number) => (id === 1 ? 4 : undefined);
  const pieces = [
    pieceAt(1, 10),
    pieceAt(2, LOOT_DRAWN.riding + 50),
    pieceAt(3, LOOT_DRAWN.within + 50),
  ];
  const drawn = drawLoot(ld, pieces, here, here, 0, born);
  assert.deepEqual(
    drawn.map((d) => [d.id, d.heal, d.born]),
    [
      [1, 'rare', 4],
      [2, 'common', -1e3],
    ]
  );
  const radius = (p: readonly number[]) => Math.hypot(p[0], p[1], p[2]);
  assert.ok(Math.abs(radius(drawn[0].at) - (R + 2)) < 1e-6);
  assert.ok(Math.abs(radius(drawn[1].at) - R) < 1e-6);
  const again = drawLoot(ld, [pieces[1]], here, here, 0, born);
  assert.equal(again, drawn);
  assert.deepEqual(
    again.map((d) => d.id),
    [2]
  );
});
