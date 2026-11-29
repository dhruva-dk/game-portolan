import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stormFor } from '../../src/sim/rules.ts';
import {
  calm,
  createStorm,
  outside,
  planStorm,
  toEdge,
  type Cap,
} from '../../src/sim/storm.ts';
import { closedBy } from '../../tools/sim/storm-end.ts';
import { STORM } from '../../src/sim/tuning.ts';
import { landOf, planetOf } from '../../src/planet/land/land.ts';
import { SEED } from '../../src/planet/world.ts';
import {
  R,
  add,
  along,
  cross,
  dot,
  normalize,
  scale,
  type Vec3,
} from '../../src/math/sphere.ts';

const SEEDS = [1, 2, 3, 4, 5, 6];
const TABLE = stormFor(3);
const DURATION = closedBy(TABLE);
const planet = planetOf(SEED, landOf(SEED));
const depth = (p: Vec3) => -planet.height(p);
const between = (a: Vec3, b: Vec3) =>
  Math.atan2(Math.hypot(...cross(a, b)), dot(a, b));
const holds = (a: Cap, b: Cap) =>
  between(a.center, b.center) + b.radius <= a.radius + 0.01 / R;
const match = (seed: number, step = 0.5) => {
  const storm = createStorm(seed, depth, TABLE);
  return Array.from({ length: Math.ceil((DURATION + 30) / step) }, (_, i) =>
    storm(i * step)
  );
};

test('the same seed gives the same storm', () => {
  const a = createStorm(3, depth, TABLE),
    b = createStorm(3, depth, TABLE);
  for (const t of [0, 61, 200, 333.3, DURATION, DURATION + 25])
    assert.deepEqual(a(t), b(t));
  assert.notDeepEqual(
    createStorm(4, depth, TABLE)(DURATION).center,
    a(DURATION).center
  );
});

test('at three stars the storm closes in 300 s, and its phases add up to it', () => {
  assert.ok(Math.abs(DURATION - 300) < 1e-9, `${DURATION} s`);
  const storm = createStorm(3, depth, TABLE);
  let t = 0;
  TABLE.phases.forEach((p, k) => {
    assert.deepEqual(
      [storm(t + 0.01).phase, storm(t + 0.01).closing],
      [k, false]
    );
    assert.ok(Math.abs(storm(t + 0.01).secondsToNext - (p.wait - 0.01)) < 1e-9);
    t += p.wait;
    assert.deepEqual(
      [storm(t + 0.01).phase, storm(t + 0.01).closing],
      [k, true]
    );
    assert.ok(
      Math.abs(storm(t + 0.01).secondsToNext - (p.close - 0.01)) < 1e-9
    );
    t += p.close;
  });
  assert.ok(Math.abs(t - DURATION) < 1e-9);
  assert.equal(storm(t + 0.01).phase, TABLE.phases.length);
  assert.equal(storm(t + 0.01).secondsToNext, Infinity);
});

test('it starts as the whole planet and closes to a cap small enough to force a fight, wide enough for the eye', () => {
  const storm = createStorm(3, depth, TABLE);
  assert.equal(storm(0).radius, Math.PI);
  assert.ok(!outside([0, -R, 0], storm(0)) && !outside([0, R, 0], storm(0)));
  assert.ok(storm(DURATION).radius * R <= 100);
  assert.ok(storm(DURATION).radius * R >= 70);
});

test('each cap lies within the last, and holds the one it closes to; the radius never grows', () => {
  for (const seed of SEEDS) {
    const all = match(seed);
    for (let i = 1; i < all.length; i++) {
      assert.ok(
        all[i].radius <= all[i - 1].radius + 1e-12,
        `seed ${seed} at ${i}`
      );
      assert.ok(
        holds(all[i - 1], all[i]),
        `seed ${seed}: cap at ${i} leaves the last`
      );
      assert.ok(
        holds(all[i], all[i].next),
        `seed ${seed}: cap at ${i} leaves its next`
      );
    }
  }
});

test('every center lies over water, the last over open water with water all round its rim', () => {
  for (const seed of SEEDS) {
    const centers = planStorm(seed, depth, TABLE),
      last = centers[centers.length - 1];
    centers.forEach((c, k) =>
      assert.ok(depth(scale(c, R)) > 0, `seed ${seed}: center ${k} on land`)
    );
    assert.ok(
      depth(scale(last, R)) >= STORM.open,
      `seed ${seed}: final center in ${depth(scale(last, R)).toFixed(1)} m`
    );
  }
});

test('damage rises by phase, and keeps rising once the last cap has closed', () => {
  const storm = createStorm(3, depth, TABLE);
  const d = match(3, 1).map((s) => s.damage);
  for (let i = 1; i < d.length; i++) assert.ok(d[i] >= d[i - 1]);
  assert.ok(storm(DURATION + 25).damage > storm(DURATION - 1).damage);
});

test('outside is past the edge and inside short of it', () => {
  const storm = createStorm(5, depth, TABLE)(200),
    c = storm.center;
  const t = normalize(add([0, 1, 0], c, -dot([0, 1, 0], c)));
  const edge = storm.radius * R;
  const at = (m: number) => scale(along(c, t, m).p, R + 3);
  assert.ok(
    !outside(at(edge - 0.05), storm) && outside(at(edge + 0.05), storm)
  );
  assert.ok(Math.abs(toEdge(at(edge - 10), storm) - 10) < 1e-6);
  assert.ok(!outside(scale(c, R), storm));
});

test("the calm (the lobby's sea) is the whole planet, held for ever, harming no one anywhere", () => {
  const c = calm([0, 1, 0]);
  assert.equal(c.radius, Math.PI);
  assert.equal(c.next.radius, Math.PI);
  assert.equal(c.damage, 0);
  assert.equal(c.secondsToNext, Infinity);
  for (const p of [
    [0, 1, 0],
    [1, 0, 0],
    [0, -1, 0],
    normalize([1, -1, 2]),
  ] as Vec3[])
    assert.ok(!outside(p, c));
});
