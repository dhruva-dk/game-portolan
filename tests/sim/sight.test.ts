import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHIP } from '../../src/sim/tuning.ts';
import { meets, offSight, pointOn, seaAlong } from '../../src/sim/sight.ts';
import { shipAt } from '../../src/sim/ship.ts';
import { landOf, planetOf } from '../../src/planet/land/land.ts';
import { SEED } from '../../src/planet/world.ts';
import { random } from '../../src/math/random.ts';
import {
  R,
  add,
  along,
  bearingAt,
  distance,
  dot,
  frameAt,
  fromLatLon,
  length,
  normalize,
  scale,
  type Vec3,
} from '../../src/math/sphere.ts';

const at = fromLatLon(0.4, -0.7),
  f = frameAt(at),
  deep = () => 30;
const onto = (height: number, meters: number) => {
  const from = scale(at, R + height);
  return {
    from,
    dir: normalize(add(scale(along(at, f.north, meters).p, R), from, -1)),
  };
};

test('a sight onto the sea meets it there; one level or above the horizon never meets it', () => {
  for (const [h, m] of [
    [20, 40],
    [20, 120],
    [5, 30],
    [40, 190],
  ]) {
    const s = onto(h, m),
      t = seaAlong(s)!;
    assert.ok(Math.abs(length(pointOn(s, t)) - R) < 1e-6);
    assert.ok(
      distance(normalize(pointOn(s, t)), along(at, f.north, m).p) < 1e-6,
      `${h} m up, ${m} m off`
    );
    assert.ok(
      Math.abs(meets(s, deep)! - t) < 1e-9,
      'with no land, meets() is the sea'
    );
  }
  const level = { from: scale(at, R + 20), dir: f.north };
  assert.equal(seaAlong(level), null);
  assert.equal(meets(level, deep), null);
});

test('the land in the way is met first, within a few centimeters of its face', () => {
  const cliff = (p: Vec3) => (dot(p, f.north) > Math.sin(60 / R) ? -15 : 30);
  const s = onto(20, 120),
    t = meets(s, cliff)!,
    p = pointOn(s, t);
  assert.ok(t < seaAlong(s)!);
  assert.ok(
    Math.abs(R * Math.asin(dot(normalize(p), f.north)) - 60) < 0.05,
    `${R * Math.asin(dot(normalize(p), f.north))} m`
  );
  assert.ok(length(p) - R <= 15 + 1e-6);
});

test("looked for only near the land's rises, a sight meets what it met looking all along it, from fewer of its heights", () => {
  const planet = planetOf(SEED, landOf(SEED)),
    rises = planet.rises,
    draw = random(5);
  let reads = 0,
    all = 0,
    fewer = 0,
    none = 0,
    sights = 0,
    met = 0;
  const depth = (p: Vec3) => (reads++, -planet.height(p));
  const offshore = (): { base: Vec3; back: number } => {
    for (;;) {
      const rise = rises[Math.floor(draw() * rises.length)],
        out = draw() * 2 * Math.PI;
      const base = along(
        rise.at,
        bearingAt(rise.at, out),
        rise.reach * (1 + 0.6 * draw())
      ).p;
      if (rise.top > 3 && planet.height(base) < 0)
        return { base, back: out + Math.PI };
    }
  };
  const anywhere = (): Vec3 => {
    for (;;) {
      const p = normalize([draw() - 0.5, draw() - 0.5, draw() - 0.5]);
      if (planet.height(p) < 0) return p;
    }
  };
  for (let k = 0; k < 600; k++) {
    const nearLand = k % 3 === 0,
      off = nearLand ? offshore() : null;
    const base = off ? off.base : anywhere();
    const a = off ? off.back + 0.6 * (draw() - 0.5) : draw() * 2 * Math.PI,
      ahead = bearingAt(base, a);
    const s = {
      from: scale(base, R + (nearLand ? 2 + 6 * draw() : 3 + 37 * draw())),
      dir: normalize(add(ahead, base, -(nearLand ? 0.02 : 0.15) * draw())),
    };
    reads = 0;
    const whole = meets(s, depth);
    all += reads;
    reads = 0;
    assert.equal(meets(s, depth, rises), whole, `sight ${k}`);
    fewer += reads;
    if (reads === 0) none++;
    sights++;
    if (whole !== null && length(pointOn(s, whole)) - R > 0.01) met++;
  }
  console.log(
    `# a sight: ${(all / sights).toFixed(0)} heights read looking all along it, ${(fewer / sights).toFixed(1)} ` +
      `near the rises; ${met} met land, ${none} read none`
  );
  assert.ok(met > 50 && none > 5, `${met} met land, ${none} read no height`);
  assert.ok(
    fewer < all / 2.5,
    `${fewer} heights read near the rises, ${all} all along`
  );
});

test("a ship's body: on the line it stands 0 off; beside it, the angle to its nearest point; behind the eye, nowhere", () => {
  const target = shipAt(along(at, f.north, 100).p, f.east);
  assert.equal(offSight(onto(20, 100), target)!.angle, 0);
  const from = scale(at, R + 20),
    high = {
      from,
      dir: normalize(add(scale(target.at, R + SHIP.rig - 1), from, -1)),
    };
  assert.equal(offSight(high, target)!.angle, 0);
  const past = along(target.at, target.heading, SHIP.length / 2 + 10).p;
  const beside = { from, dir: normalize(add(scale(past, R + 5), from, -1)) },
    o = offSight(beside, target)!;
  assert.ok(
    Math.tan(o.angle) * o.along > 9 && Math.tan(o.angle) * o.along <= 10,
    `${Math.tan(o.angle) * o.along} m`
  );
  assert.equal(offSight({ from, dir: scale(f.north, -1) }, target), null);
});
