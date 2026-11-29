import { test } from 'node:test';
import assert from 'node:assert/strict';
import { worldOf } from '../../tools/sim/world.ts';
import { SEED } from '../../src/planet/world.ts';
import { normalize, type Vec3 } from '../../src/math/sphere.ts';

test("a tool's world is made once for its seed, its depth is the planet's height below the sea, and its waters are charted from it", () => {
  const w = worldOf();
  assert.equal(worldOf(SEED), w);
  assert.equal(w.seed, SEED);
  for (const p of [
    [1, 0, 0],
    [0, 1, 0],
    [0.3, -0.4, 0.8],
  ] as Vec3[]) {
    const at = normalize(p);
    assert.equal(w.depth(at), -w.planet.height(at));
    assert.equal(w.waters.depth(at), w.depth(at));
  }
  assert.ok(w.ms >= 0);
});
