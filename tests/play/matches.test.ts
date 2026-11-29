import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  anchorDropped,
  playStateOf,
  raceBegun,
  stepInPlace,
  type PlayState,
} from '../../src/play/matches.ts';
import {
  mine,
  share,
  stepped,
  time,
  vessels,
} from '../../src/play/match-reads.ts';
import { drawn, seaHeld, seaOf } from '../../src/play/match-draw.ts';
import { inLivery, livery } from '../../src/play/outfit.ts';
import { atSea, heldState } from '../../tools/play/debug.ts';
import { lookOf } from '../../src/play/livery-look.ts';
import { COLORS, EMBLEMS, LIVERY } from '../../src/livery/livery.ts';
import { liveryAt } from '../../tools/livery/livery-at.ts';
import { STILL } from '../../tools/sim/still.ts';
import { PLAYER } from '../../src/sim/match.ts';
import { watersAt } from '../../tools/sim/waters.ts';
import { calm, type Storm } from '../../src/sim/storm.ts';
import { landOf, planetOf } from '../../src/planet/land/land.ts';
import { SEED } from '../../src/planet/world.ts';
import { add, bearingAt } from '../../src/math/sphere.ts';
import { EVEN_SHIP, setupOf } from '../sim/setups.ts';
import { createMatch } from '../../src/sim/engine.ts';
import { teamLook } from '../../src/play/dressing.ts';

const planet = planetOf(SEED, landOf(SEED));
const waters = watersAt(planet);
const start = planet.start;
const degrees = Math.PI / 180;
const race = setupOf(1, { player: true });

const deadly =
  (at: number) =>
  (t: number): Storm =>
    t < at
      ? calm(start.at)
      : {
          ...calm(start.at),
          radius: 1e-6,
          next: { center: start.at, radius: 1e-6 },
          damage: 1e6,
        };

const seaIn = (state: PlayState) => seaOf(seaHeld(state))!;

function loop(at: number, held = heldState(waters, start, EVEN_SHIP)) {
  atSea(held, race, [], { storm: deadly(at) });
  let state = held.state;
  const legs: [number, number][] = [
    [180, 5],
    [90, 4],
  ];
  const course = (k: number) => {
    const here = vessels(state)[0]?.ship.at ?? start.at;
    let s = k / 30;
    for (const [b, seconds] of legs) {
      if (s < seconds) return bearingAt(here, b * degrees);
      s -= seconds;
    }
    return add(start.at, here, -1);
  };
  for (let k = 0; k < 30 * 30; k++) {
    const was = time(state);
    state = stepInPlace(state, { ...STILL, course: course(k), throttle: 1 });
    held.state = state;
    const did = stepped(state);
    if (did.held?.claimed.some((c) => c.id === PLAYER) || !mine(state))
      return { closed: was, did, state, held };
  }
  return { closed: null, did: null, state, held };
}

test('its livery: worn at anchor at once; its ship in it at sea, every team in the livery and emblem of its index round it, its water its dye', () => {
  let state = playStateOf(waters, start, EVEN_SHIP, createMatch);
  const chosen = { dye: 4, pattern: 2 };
  const playerLook = () => drawn(state, 1).find((d) => d.id === PLAYER)!.look;
  state = anchorDropped(state, start);
  assert.deepEqual(
    playerLook(),
    lookOf(LIVERY, 0),
    'vermilion, plain, the first emblem, till it is chosen'
  );
  state = inLivery(state, chosen);
  assert.deepEqual(playerLook(), lookOf(chosen, 0), 'at anchor, in it at once');
  const teams = Math.max(...race.ships.map((ship) => ship.team)) + 1,
    liveries = Array.from({ length: teams }, (_, t) => liveryAt(t)),
    taken = liveries.findIndex(
      (l) => l.dye === chosen.dye && l.pattern === chosen.pattern
    );
  if (taken > 0) liveries[taken] = liveries[0];
  liveries[0] = livery(state);
  state = raceBegun(state, race, teamLook(race, liveries));
  const all = drawn(state, 1);
  assert.equal(all.length, race.ships.length);
  for (const d of all)
    assert.deepEqual(
      d.look,
      lookOf(liveries[race.ships[d.id].team], race.ships[d.id].team % EMBLEMS),
      `ship ${d.id}`
    );
  assert.deepEqual(playerLook(), lookOf(chosen, 0));
  for (const d of all)
    assert.equal(
      race.ships[d.id].team === race.ships[PLAYER].team,
      d.look.sail === playerLook().sail &&
        d.look.pattern === playerLook().pattern,
      `ship ${d.id}: only its team in its livery`
    );
  const sea = seaIn(state);
  assert.deepEqual(sea.colors[PLAYER], COLORS[chosen.dye]);
  all.forEach((d) => assert.deepEqual(sea.colors[d.id], d.look.sail));
  state = inLivery(state, LIVERY);
  assert.deepEqual(playerLook(), lookOf(chosen, 0));
  state = anchorDropped(state, start);
  state = inLivery(state, { dye: 99, pattern: 1 });
  assert.deepEqual(playerLook(), lookOf({ dye: 0, pattern: 1 }, 0));
});

test('a ship sunk in a step lays, closes and cuts nothing in it: its water only drains', () => {
  const sailed = loop(Infinity);
  assert.ok(sailed.closed !== null, 'its loop closes');
  const sunk = loop(sailed.closed);
  assert.equal(mine(sunk.state), null, 'it sank');
  assert.deepEqual(sunk.did?.held?.claimed, []);
  assert.deepEqual(sunk.did?.regained, []);
  const changes = seaIn(sunk.state).changes.filter((c) => c.ship === PLAYER);
  assert.ok(
    !changes.some((c) => c.kind === 'claim'),
    'no loop of its own closed'
  );
  assert.equal(changes.at(-1)?.kind, 'drain');
  assert.equal(share(sunk.state, PLAYER), 0);
});

test("a second match on the same state starts clean: its sea as a new state's, its loop closing as it did", () => {
  const alone = loop(Infinity),
    first = loop(Infinity);
  let state = first.state;
  for (let k = 0; k < 240; k++)
    state = stepInPlace(state, {
      ...STILL,
      course: bearingAt(mine(state)!.ship.at, 180 * degrees),
      throttle: 1,
    });
  first.held.state = state;
  const was = seaIn(state);
  assert.ok(
    was.changes.some((c) => c.kind === 'paint' && c.ship === PLAYER),
    "its strip painted at the first match's end"
  );
  const second = loop(Infinity, first.held);
  assert.equal(
    second.closed,
    alone.closed,
    'its loop closes at the same moment of its match'
  );
  const a = seaIn(alone.state),
    b = seaIn(second.state),
    later = b.changes.at(-1)!.time - a.changes.at(-1)!.time,
    since = Math.max(a.changes[0].seq, b.changes[0].seq);
  const timed = (cs: typeof a.changes, by: number) =>
    cs
      .filter((c) => c.seq >= since)
      .map((c) => ({ ...c, time: Math.round((c.time - by) * 1e6) }));
  assert.equal(b.generation, was.generation + 1);
  assert.equal(b.seq, a.seq);
  assert.ok(later > 0);
  assert.ok(Math.abs(a.changes[0].seq - b.changes[0].seq) <= 1);
  assert.deepEqual(timed(b.changes, later), timed(a.changes, 0));
  assert.deepEqual(b.owner, a.owner);
  assert.equal(share(second.state, PLAYER), share(alone.state, PLAYER));
});
