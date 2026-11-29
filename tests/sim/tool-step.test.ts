import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  lapped,
  PARTS,
  type Part,
  type Sighter,
} from '../../tools/sim/step.ts';
import { placed } from '../../src/sim/sim-start.ts';
import { shipAt } from '../../src/sim/ship.ts';
import { STILL } from '../../src/sim/controls.ts';
import { along, bearingAt, normalize } from '../../src/math/sphere.ts';
import { OPEN, SECOND, sail, smallSea } from './small.ts';
import { TENS } from './setups.ts';

const bots = () => smallSea(31, () => TENS, { teams: 4 });

test('a tool stepping the sim through its parts sails exactly as the match steps it', () => {
  const m = bots(),
    by = bots();
  for (let k = 0; k < 20 * SECOND; k++) {
    m.step(STILL);
    lapped(by.state, STILL);
  }
  assert.equal(by.view.time(), m.view.time());
  assert.deepEqual(by.view.ships(), m.view.ships());
  assert.deepEqual(by.view.vessels(), m.view.vessels());
  assert.deepEqual(by.view.crews(), m.view.crews());
  assert.deepEqual(by.view.loot(), m.view.loot());
  assert.deepEqual(by.state.last, m.state.last);
  assert.deepEqual(by.state.happened, m.state.happened);
});

test('each step laps through its parts once, in the order PARTS gives', () => {
  const m = bots(),
    laps: Part[] = [];
  for (let k = 0; k < 3; k++) lapped(m.state, STILL, (part) => laps.push(part));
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

test('a ship handed sights by a tool aims along them, and its own mind still chooses its foe', () => {
  const m = bots(),
    asked: [number, number | null][] = [];
  const upward: Sighter = (own, foe) => {
    asked.push([own.id, foe?.id ?? null]);
    return { from: own.ship.at, dir: normalize([0, 0, 1]) };
  };
  for (let k = 0; k < 2 * SECOND; k++)
    lapped(m.state, STILL, undefined, new Map([[2, upward]]));
  assert.ok(asked.length > 0);
  assert.ok(asked.every(([own, foe]) => own === 2 && foe !== 2));
  assert.deepEqual(m.view.aim(2), normalize([0, 0, 1]));
  sail(m, 1 / SECOND);
  assert.notDeepEqual(
    m.view.aim(2),
    normalize([0, 0, 1]),
    'the product never hands them'
  );
});
