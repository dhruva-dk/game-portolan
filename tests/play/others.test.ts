import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leaderOf, nearestRival, raceOf } from '../../src/play/others.ts';
import { bearingAt, along, type Vec3 } from '../../src/math/sphere.ts';
import { shipAt } from '../../src/sim/ship.ts';
import type { Vessel } from '../../src/sim/collision.ts';

const here: Vec3 = [0, 0, 1];
const vesselAt = (id: number, meters: number): Vessel => {
  const at = along(here, bearingAt(here, 0), meters).p;
  return {
    id,
    ship: shipAt(at, bearingAt(at, 0)),
    shove: [0, 0, 0],
    engaged: [],
  };
};

test('the leader to watch is a living teammate first, else the best placed ship still afloat, else none', () => {
  const unasked = () => assert.fail('the order was asked');
  assert.equal(leaderOf(0, [0, 3, 1], [0, 0, 1, 1], unasked), 1);
  assert.equal(
    leaderOf(0, [0, 2, 3], [0, 0, 1, 1], () => [1, 3, 2, 0]),
    3
  );
  assert.equal(
    leaderOf(0, [0], [0, 0], () => [1, 0]),
    null
  );
  assert.equal(leaderOf(0, [0, 2], undefined, unasked), 2);
});

test('the nearest rival is the closest living ship of another team, in meters, or none', () => {
  const fleet = [
    vesselAt(0, 0),
    vesselAt(1, 50),
    vesselAt(2, 300),
    vesselAt(3, 120),
  ];
  const near = nearestRival(0, here, fleet, [0, 1, 2, 3], [0, 0, 1, 2]);
  assert.ok(near !== null && Math.abs(near - 120) < 1e-6);
  assert.ok(
    Math.abs(nearestRival(0, here, fleet, [0, 1, 2], [0, 0, 1, 2])! - 300) <
      1e-6
  );
  assert.equal(nearestRival(0, here, fleet, [0, 1], [0, 0, 1, 2]), null);
});

test('the race is known only with teams, and its place only once it is over', () => {
  const order = () => [2, 0, 1];
  assert.equal(raceOf(0, undefined, true, order), null);
  assert.deepEqual(raceOf(0, [0, 1, 2], false, order), {
    teams: [0, 1, 2],
    over: false,
    place: 0,
  });
  assert.equal(raceOf(0, [0, 1, 2], true, order)?.place, 2);
});
