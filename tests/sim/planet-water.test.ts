import { test } from 'node:test';
import assert from 'node:assert/strict';
import { along, bearingAt, dot, type Vec3 } from '../../src/math/sphere.ts';
import { SEED } from '../../src/planet/world.ts';
import { START } from '../../src/planet/land/planet.ts';
import { landOf, planetOf } from '../../src/planet/land/land.ts';
import {
  CELL,
  between,
  locate,
  taps,
} from '../../src/planet/land/terrain-grid.ts';
import { WADE } from '../../src/planet/land/terrain-scatter.ts';
import { SHIP } from '../../src/sim/tuning.ts';

const land = landOf(SEED),
  planet = planetOf(SEED, land);

const lattice = (count: number): Vec3[] =>
  Array.from({ length: count }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / count,
      s = Math.sqrt(1 - y * y),
      a = i * Math.PI * (3 - Math.sqrt(5));
    return [Math.cos(a) * s, y, Math.sin(a) * s] as Vec3;
  });
const at = taps();
const inland = (p: Vec3) => (locate(p, at), -between(land.shore, at));

test('it starts on the water START m off the coast, facing the land', () => {
  const { at: p, bearing } = planet.start;
  assert.ok(
    planet.height(p) < -SHIP.draft,
    `${planet.height(p).toFixed(2)} m under it`
  );
  assert.ok(
    Math.abs(-inland(p) - START) < 1.5 * CELL,
    `${(-inland(p)).toFixed(1)} m off the coast`
  );
  const ahead = bearingAt(p, bearing);
  assert.ok(
    inland(along(p, ahead, START + 4 * CELL).p) > 0,
    'no land ahead of it'
  );
  assert.ok(Math.abs(dot(ahead, p)) < 1e-9);
});

test('no hidden shallows: water too shallow to sail lies only within WADE of the coast', () => {
  let shallow = 0,
    farthest = 0;
  for (const p of lattice(120000)) {
    const h = planet.height(p);
    if (h > 0 || h <= -SHIP.draft) continue;
    shallow++;
    farthest = Math.max(farthest, -inland(p));
    assert.ok(
      -inland(p) < WADE,
      `${(-h).toFixed(2)} m deep, ${(-inland(p)).toFixed(1)} m from the coast`
    );
  }
  console.log(
    `# shallows: ${shallow} points, the farthest ${farthest.toFixed(1)} m out`
  );
  assert.ok(shallow > 0);
});
