import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SEED } from '../../src/planet/world.ts';
import {
  playStateOf,
  raceBegun,
  sinkInPlace,
  stepInPlace,
} from '../../src/play/matches.ts';
import {
  done,
  race as raceIn,
  result,
  share,
  storm,
  teamShare,
} from '../../src/play/match-reads.ts';
import { raceOf, standingsOf } from '../../src/play/standings.ts';
import { crewOf } from '../../src/sim/battle.ts';
import type { Race } from '../../src/play/status.ts';
import { STILL } from '../../tools/sim/still.ts';
import { SHIELD } from '../../src/sim/tuning.ts';
import { calmShare } from '../../src/sim/territory-regain.ts';
import { PLAYER } from '../../src/sim/match.ts';
import { watersAt } from '../../tools/sim/waters.ts';
import { LIVERY } from '../../src/livery/livery.ts';
import { landOf, planetOf } from '../../src/planet/land/land.ts';
import { setupOf, EVEN_SHIP } from '../sim/setups.ts';
import { createMatch } from '../../src/sim/engine.ts';
import { teamLook } from '../../src/play/dressing.ts';

const planet = planetOf(SEED, landOf(SEED)),
  waters = watersAt(planet);
function begun() {
  const race = setupOf(SEED, { teams: 6, player: true }),
    state = raceBegun(
      playStateOf(waters, planet.start, EVEN_SHIP, createMatch),
      race,
      teamLook(race, [LIVERY])
    );
  return { race, state };
}
function sound(r: Race, ships: number) {
  assert.equal(r.of, ships);
  const places = [r.place, ...r.mates.map((m) => m.place)];
  assert.equal(new Set(places).size, places.length);
  assert.ok(places.every((p) => p >= 1 && p <= ships));
  for (const m of r.mates) assert.ok(m.hull >= 0 && m.hull <= m.hullMax);
}

test('at anchor there is no race to read', () => {
  const state = stepInPlace(
    playStateOf(waters, planet.start, EVEN_SHIP, createMatch),
    STILL
  );
  assert.equal(raceIn(state, PLAYER), null);
});

test('as a race begins: its team, its mate whole', () => {
  const { race, state: begin } = begun();
  const state = stepInPlace(begin, STILL);
  const r = raceIn(state, PLAYER);
  assert.ok(r);
  sound(r, race.ships.length);
  assert.equal(r.team, 0);
  assert.deepEqual(
    r.mates.map((m) => m.id),
    [1]
  );
  for (const m of r.mates) {
    assert.deepEqual(
      [m.hull, m.hullMax, m.shieldMax],
      [EVEN_SHIP.hullPoints, EVEN_SHIP.hullPoints, SHIELD.most]
    );
  }
  assert.equal(raceIn(state, PLAYER), r);
  const other = raceIn(state, 5);
  assert.ok(other);
  assert.equal(other.team, 2);
  assert.deepEqual(
    other.mates.map((m) => m.id),
    [4]
  );
});

test('a mate sunk: no hull, and placed last', () => {
  const { race, state: begin } = begun();
  const state = stepInPlace(
    sinkInPlace(stepInPlace(begin, STILL), 1, 5),
    STILL
  );
  const r = raceIn(state, PLAYER);
  assert.ok(r);
  sound(r, race.ships.length);
  const mate = r.mates.find((m) => m.id === 1);
  assert.deepEqual([mate?.hull, mate?.place], [0, race.ships.length]);
});

test('through a whole race the standings hold, and at its end they are the result', () => {
  const begin = begun(),
    { race } = begin;
  let { state } = begin;
  for (let tick = 1; !done(state); tick++) {
    state = stepInPlace(state, STILL);
    if (tick % 90 !== 0) continue;
    const r = raceIn(state, PLAYER);
    assert.ok(r);
    sound(r, race.ships.length);
  }
  const r = raceIn(state, PLAYER),
    made = result(state);
  assert.ok(r);
  sound(r, race.ships.length);
  assert.equal(r.place, made.ships[PLAYER].place);
  for (const m of r.mates) assert.equal(m.place, made.ships[m.id].place);
});

test('a team’s sea is its ships’ water together, and its share inside the ring is between 0 and 1', () => {
  let { state } = begun();
  for (let i = 0; i < 30; i++) state = stepInPlace(state, STILL);
  const team = teamShare(state, PLAYER);
  assert.ok(team > 0);
  assert.ok(Math.abs(team - (share(state, 0) + share(state, 1))) < 1e-12);
  const inside = calmShare(team, storm(state, 1));
  assert.ok(inside >= team && inside <= 1);
});

const TEAMS = [0, 1, 0, 1, 0];

const crew = (id: number, hull: number, shield: number) => {
  const c = crewOf(id, EVEN_SHIP);
  return { ...c, health: { ...c.health, hull, shield } };
};

const crews = [crew(0, 90, 5), crew(1, 80, 4), crew(2, 70, 3), crew(3, 60, 2)];

test('a ship’s race: its team, its place in the order, and its mates with their hulls, shields and places, itself left out', () => {
  const race = raceOf(
    standingsOf(TEAMS),
    0,
    { seconds: 1, crews },
    { order: () => [3, 0, 4, 2, 1] }
  );
  assert.equal(race.team, 0);
  assert.equal(race.place, 2);
  assert.equal(race.of, TEAMS.length);
  assert.deepEqual(race.mates, [
    {
      id: 2,
      hull: 70,
      hullMax: EVEN_SHIP.hullPoints,
      shield: 3,
      shieldMax: SHIELD.most,
      place: 4,
    },
    { id: 4, hull: 0, hullMax: 0, shield: 0, shieldMax: SHIELD.most, place: 3 },
  ]);
});

test('asked again in the same second for the same ship, the race is the one already made', () => {
  const standings = standingsOf(TEAMS),
    order = [0, 1, 2, 3, 4];
  const first = raceOf(
    standings,
    1,
    { seconds: 2, crews },
    { order: () => order }
  );
  assert.equal(first.place, 2);
  const again = raceOf(
    standings,
    1,
    { seconds: 2, crews: [] },
    { order: () => [4, 3, 2, 0, 1] }
  );
  assert.equal(again, first);
  assert.equal(again.place, 2);
  assert.equal(again.mates[0].hull, 60);
});

test('a new second or another ship makes the race anew in the same record, its mates cut to that ship’s', () => {
  const standings = standingsOf(TEAMS);
  const first = raceOf(
    standings,
    0,
    { seconds: 3, crews },
    { order: () => [0, 1, 2, 3, 4] }
  );
  assert.equal(first.mates.length, 2);
  const other = raceOf(
    standings,
    3,
    { seconds: 3, crews },
    { order: () => [0, 1, 2, 3, 4] }
  );
  assert.equal(other, first);
  assert.equal(other.team, 1);
  assert.equal(other.place, 4);
  assert.deepEqual(
    other.mates.map((m) => [m.id, m.hull, m.place]),
    [[1, 80, 2]]
  );
  const later = raceOf(
    standings,
    3,
    { seconds: 4, crews },
    { order: () => [3, 1, 0, 2, 4] }
  );
  assert.equal(later.place, 1);
  assert.deepEqual(
    later.mates.map((m) => [m.id, m.place]),
    [[1, 2]]
  );
});
