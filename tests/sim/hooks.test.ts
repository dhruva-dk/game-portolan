import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Sighter } from '../../src/sim/crew-orders.ts';
import { placed } from '../../src/sim/sim-start.ts';
import { PARTS, type Part } from '../../src/sim/sim-state.ts';
import { shipAt } from '../../src/sim/ship.ts';
import { along, bearingAt, normalize } from '../../src/math/sphere.ts';
import { OPEN, SECOND, sail, smallSea } from './small.ts';
import { TENS } from './setups.ts';

const bots = () => smallSea(31, () => TENS, { teams: 4 });

test('each step laps through its parts once, in the order PARTS gives', () => {
  const m = bots(),
    laps: Part[] = [];
  m.state.lap = (part) => laps.push(part);
  sail(m, 3 / SECOND);
  assert.deepEqual(laps, [...PARTS, ...PARTS, ...PARTS]);
});

test('ships placed at sea start where they are put, at the way they are given, and nobody else is afloat', () => {
  const m = bots(),
    specs = m.state.specs!;
  const at = along(OPEN, bearingAt(OPEN, 1), 60).p,
    held = { course: null, throttle: 0.5 };
  placed(m.state, specs, [
    { ship: shipAt(OPEN, bearingAt(OPEN, 0)), fixedHelm: null },
    { ship: { ...shipAt(at, bearingAt(at, 2)), speed: 3 }, fixedHelm: held },
  ]);
  const vessels = m.view.vessels();
  assert.deepEqual(
    vessels.map((v) => v.id),
    [0, 1]
  );
  assert.deepEqual(vessels[0].ship.at, OPEN);
  assert.deepEqual(vessels[1].ship.at, at);
  assert.equal(vessels[1].ship.speed, 3);
  assert.equal(m.state.aboard.get(1)!.steady, held);
  assert.equal(m.state.aboard.get(0)!.steady.throttle, 0);
});

test('a ship handed sights aims along them, and its own mind still chooses its foe', () => {
  const m = bots(),
    asked: [number, number | null][] = [];
  const upward: Sighter = (own, foe) => {
    asked.push([own.id, foe?.id ?? null]);
    return { from: own.ship.at, dir: normalize([0, 0, 1]) };
  };
  m.state.aboard.get(2)!.sights = upward;
  sail(m, 2);
  assert.ok(asked.length > 0);
  assert.ok(asked.every(([own, foe]) => own === 2 && foe !== 2));
  assert.deepEqual(m.view.aim(2), normalize([0, 0, 1]));
});
