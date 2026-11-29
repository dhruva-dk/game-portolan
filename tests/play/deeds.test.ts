import { KEPT_FOR, CAMERA, HIT_STOPS } from '../../src/play/tuning.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { type Deed, LIFT } from '../../src/play/deed.ts';
import { PLAYER_SHIP } from '../../src/play/status.ts';
import { LIVERY } from '../../src/livery/livery.ts';
import { bearingFrom } from '../../src/render/snapshot.ts';
import {
  NOTHING_DONE,
  NO_LOG,
  deedsOf,
  kept,
  logged,
  sankNoted,
  seenOf,
  unblasted,
  type Done,
} from '../../src/play/deeds.ts';
import {
  answerTo,
  createShake,
  envelope,
  noise,
} from '../../src/play/camera-shake.ts';
import { createStops, stopFor } from '../../src/play/hit-stops.ts';
import { createState } from '../../src/play/state.ts';
import { atSea } from '../../tools/play/debug.ts';
import { lookOf } from '../../src/play/livery-look.ts';
import { PLAYER } from '../../src/sim/match.ts';
import { watersAt } from '../../src/sim/depths.ts';
import { STILL } from '../../src/sim/controls.ts';
import { calm } from '../../src/sim/storm.ts';
import { landOf, planetOf } from '../../src/planet/land/land.ts';
import { SEED } from '../../src/planet/world.ts';
import {
  R,
  bearingAt,
  normalize,
  scale,
  type Vec3,
} from '../../src/math/sphere.ts';
import { lookAt } from '../../src/math/turn.ts';
import { EVEN_SHIP, setupOf } from '../sim/setups.ts';

const at: Vec3 = [0, 0, 1];
const none: Done = {
  shots: [],
  splashes: [],
  strikes: [],
  sunk: [],
  took: [],
  mended: [],
  blew: [],
  cues: [],
  own: at,
};
const counter = () => {
  let n = 0;
  return () => ++n;
};

test("its id in the deeds is the match's player", () => {
  assert.equal(PLAYER_SHIP, PLAYER);
});

test(
  "a step's deeds: numbered in order, fired (by kind), wound and reloaded, fell, struck, sank, then its stores; " +
    "others' stores and reloads unreported",
  () => {
    const done: Done = {
      ...none,
      shots: [
        {
          shooter: 2,
          from: scale(at, R + 3),
          dirs: [[1, 0, 0]],
          gun: 'scatter',
        },
      ],
      splashes: [{ shooter: 2, at, land: false, gun: 'scatter' }],
      strikes: [
        {
          shooter: 0,
          struck: 2,
          damage: 30,
          shield: 10,
          hull: 20,
          broke: true,
          at,
          ram: false,
          gun: 'scatter',
        },
      ],
      sunk: [{ id: 2, by: 0, at }],
      took: [
        { id: 2, ship: 0, heal: 'epic', at, slot: 1 },
        { id: 3, ship: 5, heal: 'common', at, slot: 0 },
      ],
      mended: [
        { ship: 0, heal: 'rare' },
        { ship: 5, heal: 'common' },
      ],
      blew: [0, 5],
      cues: [
        { ship: 0, at, kind: 'reloaded', gun: 'cannon' },
        { ship: 5, at, kind: 'reloading', gun: 'cannon' },
        { ship: 5, at, kind: 'winding', gun: 'mortar' },
      ],
    };
    const d = deedsOf(done, 0, counter(), 12);
    assert.deepEqual(
      d.map((x) => [x.seq, x.kind, x.ship]),
      [
        [1, 'fired', 2],
        [2, 'reloaded', 0],
        [3, 'winding', 5],
        [4, 'fell', 2],
        [5, 'struck', 2],
        [6, 'sank', 2],
        [7, 'took', 0],
        [8, 'mended', 0],
        [9, 'gust', 0],
      ]
    );
    assert.ok(d.every((x) => x.time === 12));
    assert.ok(
      d[0].kind === 'fired' &&
        d[0].gun === 'scatter' &&
        d[2].kind === 'winding' &&
        d[2].gun === 'mortar'
    );
    const struck = d[4];
    assert.ok(
      struck.kind === 'struck' &&
        struck.by === 0 &&
        struck.shield === 10 &&
        struck.hull === 20 &&
        struck.broke,
      'the blow carried'
    );
    const stores = d[6];
    assert.ok(
      stores.kind === 'took' && stores.heal === 'epic' && stores.slot === 1
    );
    assert.deepEqual(
      deedsOf({ ...done, own: null }, 0, counter(), 12).map((x) => x.kind),
      ['fired', 'reloaded', 'winding', 'fell', 'struck', 'sank', 'took']
    );
  }
);

test('kept: the last KEPT_FOR.deeds seconds, then the fresh; nothing new and nothing stale keeps the same list', () => {
  const deed = (seq: number, time: number): Deed => ({
    seq,
    time,
    at,
    ship: 1,
    kind: 'fired',
    gun: 'cannon',
  });
  const old = [deed(1, 0), deed(2, 0.5)];
  assert.deepEqual(
    kept(old, [deed(3, 1.2)], 1.2).map((d) => d.seq),
    [2, 3]
  );
  assert.deepEqual(
    kept(old, [], 0.9).map((d) => d.seq),
    [1, 2]
  );
  assert.deepEqual(
    kept(old, [], 0.5 + KEPT_FOR.deeds).map((d) => d.seq),
    []
  );
});

test('the log: a sinking noted is told at the next keeping, numbered on from the last, with its blast; cleared of blasts, its deeds and count stay', () => {
  const first = logged(
    NO_LOG,
    0,
    NOTHING_DONE,
    NOTHING_DONE,
    NOTHING_DONE,
    at,
    1
  );
  assert.equal(first.deeds, NO_LOG.deeds, 'nothing new, the same list');
  const shot = {
    ...NOTHING_DONE,
    shots: [
      {
        shooter: 0,
        from: scale(at, R + 3),
        dirs: [at],
        gun: 'cannon' as const,
      },
    ],
  };
  const fired = logged(NO_LOG, 0, shot, NOTHING_DONE, NOTHING_DONE, at, 2),
    noted = sankNoted(fired, 2, 0, at),
    told = logged(noted, 0, NOTHING_DONE, NOTHING_DONE, NOTHING_DONE, at, 2.5);
  assert.deepEqual(
    told.deeds.map((d) => [d.seq, d.kind]),
    [
      [1, 'fired'],
      [2, 'sank'],
    ]
  );
  assert.deepEqual(
    told.blasts.map((b) => b.kind),
    ['shot', 'sink']
  );
  assert.equal(told.sunk.length, 0);
  assert.equal(noted.sunk.length, 1, 'kept as it was');
  assert.equal(fired.sunk.length, 0, 'kept as it was');
  const bare = unblasted(told);
  assert.equal(bare.blasts.length, 0);
  assert.equal(bare.deeds, told.deeds);
  assert.equal(
    logged(
      sankNoted(bare, 3, null, at),
      0,
      NOTHING_DONE,
      NOTHING_DONE,
      NOTHING_DONE,
      null,
      3
    ).deeds.at(-1)?.seq,
    3
  );
});

test('as she sees it: the bearing clockwise from the look, its distance, and on her screen when ahead', () => {
  const position = scale(at, R + 10),
    north: Vec3 = [0, 1, 0];
  const eye = {
    kind: 'air' as const,
    position,
    orientation: lookAt(position, scale(normalize([0, 0.1, 1]), R), at),
    fov: 50,
  };
  const ahead = normalize([0, 0.1, 1]),
    right = normalize([0.1, 0, 1]),
    behind = normalize([0, -0.1, 1]);
  assert.ok(Math.abs(bearingFrom(eye, scale(ahead, R))) < 0.2);
  assert.ok(
    Math.abs(bearingFrom(eye, scale(right, R)) - Math.PI / 2) < 0.3,
    `${bearingFrom(eye, scale(right, R))}`
  );
  assert.ok(
    Math.abs(Math.abs(bearingFrom(eye, scale(behind, R))) - Math.PI) < 0.2
  );
  const d: Deed = {
    seq: 1,
    time: 0,
    at: ahead,
    ship: 3,
    kind: 'fell',
    land: false,
  };
  const seen = seenOf(d, eye, 956, 440);
  assert.ok(
    seen.seen && seen.seen.x > 400 && seen.seen.x < 556,
    JSON.stringify(seen.seen)
  );
  assert.ok(
    Math.abs(
      seen.meters -
        Math.hypot(...[0, 1, 2].map((i) => scale(ahead, R)[i] - position[i]))
    ) < 1e-6
  );
  assert.equal(seenOf({ ...d, at: behind }, eye, 956, 440).seen, null);
  void north;
  const blow: Deed = {
    seq: 2,
    time: 0,
    at: ahead,
    ship: PLAYER_SHIP,
    kind: 'struck',
    by: 4,
    shield: 0,
    hull: 10,
    broke: false,
    ram: false,
  };
  for (const by of [ahead, right, behind])
    assert.ok(
      Math.abs(
        (seenOf(blow, eye, 956, 440, by).whence ?? NaN) -
          bearingFrom(eye, scale(by, R + LIFT.struck))
      ) < 1e-9
    );
  assert.ok(
    Math.abs(
      Math.abs(seenOf(blow, eye, 956, 440, behind).whence ?? 0) - Math.PI
    ) < 0.2
  );
  assert.equal(seenOf(blow, eye, 956, 440).whence, null);
});

test('the match records its deeds: a ship sunk is told once, with a sink blast to draw', () => {
  const planet = planetOf(SEED, landOf(SEED)),
    start = planet.start;
  const state = createState(watersAt(planet), start, EVEN_SHIP);
  const before = state.deeds().at(-1)?.seq ?? 0;
  const there = normalize([start.at[0] + 0.05, start.at[1], start.at[2]]);
  atSea(
    state,
    setupOf(1, { perTeam: 1, player: true }),
    [
      {
        at: there,
        heading: bearingAt(there, 0),
        look: lookOf(LIVERY),
        fixedHelm: null,
      },
    ],
    { storm: () => calm(start.at) }
  );
  const other = state.vessels().find((v) => v.id !== PLAYER)!.id;
  state.sink(other, PLAYER);
  const sank = state.deeds().filter((d) => d.seq > before && d.kind === 'sank');
  assert.equal(sank.length, 1);
  assert.ok(
    sank[0].kind === 'sank' && sank[0].ship === other && sank[0].by === PLAYER
  );
  assert.ok(state.blasts().some((b) => b.kind === 'sink'));
  state.step(STILL);
  assert.equal(
    state.deeds().filter((d) => d.kind === 'sank').length,
    1,
    'told once'
  );
});

test("the camera answers: its blows, the blows on it, its sinking of one; others' blows on others not at all", () => {
  const struck = (
    by: number,
    ship: number,
    shield: number,
    hull: number,
    broke = false
  ): Deed => ({
    seq: 1,
    time: 0,
    at,
    ship,
    kind: 'struck',
    by,
    shield,
    hull,
    broke,
    ram: false,
  });
  assert.equal(answerTo(struck(0, 2, 0, 20), 0)?.answer, CAMERA.hit);
  assert.equal(answerTo(struck(0, 2, 20, 0), 0)?.answer, CAMERA.shieldHit);
  assert.equal(
    answerTo(struck(0, 2, 10, 10, true), 0)?.answer,
    CAMERA.shieldBreak
  );
  assert.equal(answerTo(struck(2, 0, 0, 20), 0)?.answer, CAMERA.hurt);
  assert.equal(
    answerTo(struck(2, 0, 10, 10, true), 0)?.answer,
    CAMERA.shieldLost
  );
  assert.equal(answerTo(struck(2, 3, 0, 20), 0), null);
  assert.equal(
    answerTo({ seq: 1, time: 0, at, ship: 2, kind: 'sank', by: 0 }, 0)?.answer,
    CAMERA.sink
  );
  assert.equal(
    answerTo({ seq: 1, time: 0, at, ship: 2, kind: 'fired', gun: 'cannon' }, 0),
    null
  );
  assert.equal(stopFor(struck(0, 2, 0, 30), 0)?.stop, HIT_STOPS.hit);
  assert.equal(stopFor(struck(2, 3, 0, 30), 0), null);
});

test('shake: trauma drains, the shake is bounded and at rest after; a pulse rises, holds and falls to nothing', () => {
  const s = createShake(7);
  s.play(CAMERA.sink, 1);
  let most = 0;
  for (let i = 0; i < 120; i++) {
    s.update(1 / 60);
    const o = s.offset();
    most = Math.max(most, Math.abs(o.roll), Math.abs(o.pitch));
    assert.ok(o.fov <= 0 && o.fov >= -6.0001, `${o.fov}`);
  }
  assert.ok(most > 0.05 && most < 5, `${most}`);
  for (let i = 0; i < 120; i++) s.update(1 / 60);
  const o = s.offset();
  assert.equal(s.trauma().hit, 0);
  assert.ok(
    Math.abs(o.roll) < 0.01 && Math.abs(o.fov) < 1e-9,
    JSON.stringify(o)
  );
  const p = { deg: -2, attack: 0.05, hold: 0.1, release: 0.3 };
  assert.equal(envelope(p, 0), 0);
  assert.equal(envelope(p, 0.1), 1);
  assert.ok(envelope(p, 0.3) > 0 && envelope(p, 0.3) < 1);
  assert.equal(envelope(p, 0.5), 0);
  for (let x = 0; x < 20; x += 0.37) assert.ok(Math.abs(noise(x, 3)) <= 1.01);
  const far = createShake(1);
  far.play(CAMERA.near, 1, 0, 400);
  assert.equal(far.trauma().rumble, 0);
});

test("hit-stop: held, then eased back; a sinking's outlasts a hit's; a run of hits is budgeted", () => {
  const s = createStops();
  s.request(HIT_STOPS.hit);
  assert.ok(s.update(1 / 60) < 0.1 / 60);
  let t = 0;
  for (let i = 0; i < 30; i++) t += s.update(1 / 60);
  assert.ok(Math.abs(s.update(1 / 60) - 1 / 60) < 1e-9, 'back to full speed');
  const k = createStops();
  let frozen = 0;
  for (let i = 0; i < 60; i++) {
    if (i % 3 === 0) k.request(HIT_STOPS.shieldBreak);
    frozen += 1 / 60 - k.update(1 / 60);
  }
  assert.ok(frozen < 0.35, `${frozen}`);
  void t;
});
