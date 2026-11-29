import { placeAtSea, rigged } from '../../tools/sim/debug.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { heldMatch, type HeldMatch } from '../../tools/sim/held.ts';
import { type Hands } from '../../src/sim/controls.ts';
import { STILL } from '../../tools/sim/still.ts';
import { PLAYER } from '../../src/sim/match.ts';
import { clearance, under } from '../../src/sim/grounding.ts';
import { calm } from '../../src/sim/storm.ts';
import { STEP } from '../../src/sim/fixed-step.ts';
import { gap } from '../../src/sim/collision.ts';
import { RAM } from '../../src/sim/tuning.ts';
import type { Helm, ShipState } from '../../src/sim/ship.ts';
import { type Waters } from '../../src/sim/depths.ts';
import { watersAt } from '../../tools/sim/waters.ts';
import { landOf, planetOf } from '../../src/planet/land/land.ts';
import { seedOf } from '../../src/planet/seeds.ts';
import {
  along,
  bearingAt,
  distance,
  dot,
  frameAt,
  normalize,
  type Vec3,
} from '../../src/math/sphere.ts';
import { setupOf } from './setups.ts';
import { OPEN, SECOND, waters } from './small.ts';

interface Pose {
  at: Vec3;
  bearing: number;
}

const WEDGED: Pose = {
  at: normalize([0.5348627248074604, -0.5517973673830988, -0.6398761840861248]),
  bearing: -2.302679458470532,
};
const NOTCHED: Pose = {
  at: normalize([-0.48527048927222743, 0.7571533740190067, -0.43730003481949]),
  bearing: 1.5274157701964295,
};

function aground(pose: Pose, player: boolean, match = 1): HeldMatch {
  const m = heldMatch(setupOf(match, { teams: 2, perTeam: 1, player }), waters);
  rigged(m.state, { storm: () => calm(OPEN) });
  placeAtSea(m.state, pose, [
    { at: OPEN, heading: bearingAt(OPEN, 0), fixedHelm: null },
  ]);
  return m;
}

const own = (m: HeldMatch) => m.view.vessel(PLAYER)!.ship;

function voyage(
  m: HeldMatch,
  seconds: number,
  hands: (m: HeldMatch) => Hands,
  sea: Waters = waters
) {
  const from = own(m).at,
    first = clearance(from, own(m).heading, sea.depth).least;
  let least = Infinity,
    out = Infinity,
    still = 0,
    longest = 0,
    idle = 0,
    last = from;
  for (let i = 0; i < Math.round(seconds * SECOND); i++) {
    m.step(hands(m));
    const s = own(m);
    least = Math.min(least, clearance(s.at, s.heading, sea.depth).least);
    if (out === Infinity && distance(from, s.at) > 30) out = i / SECOND;
    still = distance(last, s.at) < 0.1 * STEP ? still + STEP : 0;
    if (out === Infinity) {
      longest = Math.max(longest, still);
      if (still > 0) idle = Math.max(idle, s.speed);
    }
    last = s.at;
  }
  return { first, least, out, longest, idle, off: distance(from, last) };
}

const dry = (v: { first: number; least: number }) =>
  v.least >= Math.min(v.first, 0) - 1e-9;

test('where bots lay for minutes: bow on a bank it faces, and nowhere to sail on to', () => {
  for (const pose of [WEDGED, NOTCHED]) {
    const s = own(aground(pose, true));
    const c = clearance(s.at, s.heading, waters.depth).least;
    assert.ok(c >= 0 && c < 0.05, `${c} m under its keel`);
    assert.ok(
      under(along(s.at, s.heading, 0.5).p, s.heading, waters.depth) < 0,
      'the bank is not under its bow'
    );
  }
});

test('nosed into a notch, a ship steered away turns on the spot and gets off, never over land', () => {
  for (const away of [Math.PI / 3, Math.PI / 2, (2 * Math.PI) / 3, Math.PI]) {
    const course = bearingAt(NOTCHED.at, NOTCHED.bearing + away);
    const v = voyage(aground(NOTCHED, true), 15, () => ({
      ...STILL,
      course,
      throttle: 1,
    }));
    assert.ok(dry(v), `${away}: ${v.least} m under its keel`);
    assert.ok(v.out < 10, `${away}: 30 m off only after ${v.out} s`);
    assert.ok(v.idle < 1, `${away}: ${v.idle.toFixed(2)} m/s while still`);
  }
});

test('held on into the bank it is wedged on, a ship stays where it is and says it is still', () => {
  const course = bearingAt(WEDGED.at, WEDGED.bearing);
  const v = voyage(aground(WEDGED, true), 10, () => ({
    ...STILL,
    course,
    throttle: 1,
  }));
  assert.ok(dry(v), `${v.least} m under its keel`);
  assert.ok(v.off < 1, `${v.off} m: it sailed through the bank`);
  assert.ok(v.idle < 1, `${v.idle.toFixed(2)} m/s while still`);
});

test('a bot wedged on a bank it faces turns away and leaves within seconds, never over land', () => {
  for (const match of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const v = voyage(aground(WEDGED, false, match), 15, () => STILL);
    assert.ok(dry(v), `${match}: ${v.least} m under its keel`);
    assert.ok(v.out < 10, `${match}: 30 m off only after ${v.out} s`);
    assert.ok(v.longest < 5, `${match}: ${v.longest.toFixed(1)} s still`);
    assert.ok(v.idle < 1, `${match}: ${v.idle.toFixed(2)} m/s while still`);
  }
});

const BEACHED: readonly Pose[] = [
  {
    at: normalize([
      -0.33963586235757187, 0.9382132549611137, -0.06635788736767144,
    ]),
    bearing: -0.37906316662053346,
  },
  {
    at: normalize([
      -0.6649081310359423, -0.34606838864106965, 0.6619167981443468,
    ]),
    bearing: -1.1173313225049704,
  },
];

test('beached bow on, a ship steered in reverse backs off the bank, comes round and sails away, never over land', () => {
  for (const [i, pose] of BEACHED.entries()) {
    const course = bearingAt(pose.at, pose.bearing + Math.PI),
      m = aground(pose, true);
    let sternmost = 0;
    const v = voyage(m, 20, () => {
      sternmost = Math.min(sternmost, own(m).speed);
      return { ...STILL, course, throttle: 1 };
    });
    assert.ok(dry(v), `${i}: ${v.least} m under its keel`);
    assert.ok(sternmost < -1, `${i}: it never backed, ${sternmost} m/s`);
    assert.ok(v.out < 12, `${i}: 30 m off only after ${v.out} s`);
    assert.ok(own(m).speed > 5, `${i}: it ends at ${own(m).speed} m/s`);
  }
});

test('with open water under its bow, a stopped ship steered in reverse turns and goes ahead, never backwards', () => {
  const m = aground({ at: OPEN, bearing: 0 }, true),
    course = bearingAt(OPEN, Math.PI);
  let sternmost = 0;
  const v = voyage(m, 10, () => {
    sternmost = Math.min(sternmost, own(m).speed);
    return { ...STILL, course, throttle: 1 };
  });
  assert.equal(sternmost, 0);
  assert.ok(v.out < 10, `30 m off only after ${v.out} s`);
});

const SHORES: readonly Pose[] = [
  {
    at: normalize([
      -0.2834627713119093, -0.32729126888455207, 0.9014040617792403,
    ]),
    bearing: -2.3279030355808086,
  },
  {
    at: normalize([
      -0.12576671462620378, 0.9174394091607652, -0.37747538199315367,
    ]),
    bearing: 0.8186890042310919,
  },
  {
    at: normalize([
      -0.2025300985208878, -0.7643670556103203, -0.6121475014167166,
    ]),
    bearing: 1.4634253439593166,
  },
];

test('where duels were lost to the storm: a bot aground on a shore with deep water abaft comes off within seconds, never over land', () => {
  for (const [i, pose] of SHORES.entries())
    for (const match of [1, 2, 3, 4]) {
      const v = voyage(aground(pose, false, match), 30, () => STILL);
      assert.ok(dry(v), `${i}/${match}: ${v.least} m under its keel`);
      assert.ok(v.out < 20, `${i}/${match}: 30 m off only after ${v.out} s`);
    }
});

const JAMMED: readonly Pose[] = [
  {
    at: normalize([
      0.9481628706792141, 0.2815670757439626, -0.14733347386913062,
    ]),
    bearing: -2.8893389587246383,
  },
  {
    at: normalize([
      -0.057735877512159674, -0.6646186167715132, 0.744948765143363,
    ]),
    bearing: -0.9070422438599245,
  },
  {
    at: normalize([
      -0.7624543856383511, 0.04499153791653575, -0.6454758487633364,
    ]),
    bearing: -2.9335331959570716,
  },
];

test('where bots lay frozen in full races: jammed bow and quarter with one way to turn, a bot finds that way and leaves, never over land', () => {
  for (const [i, pose] of JAMMED.entries())
    for (const match of [1, 2, 3, 4]) {
      const v = voyage(aground(pose, false, match), 40, () => STILL);
      assert.ok(dry(v), `${i}/${match}: ${v.least} m under its keel`);
      assert.ok(v.out < 30, `${i}/${match}: 30 m off only after ${v.out} s`);
    }
});

function fouled(
  pose: Pose,
  off: number,
  meters: number,
  match: number
): HeldMatch {
  const m = heldMatch(
      setupOf(match, { teams: 2, perTeam: 1, player: false }),
      waters
    ),
    at = along(pose.at, bearingAt(pose.at, pose.bearing + off), meters).p;
  rigged(m.state, { storm: () => calm(OPEN) });
  placeAtSea(m.state, pose, [
    {
      at,
      heading: bearingAt(at, pose.bearing),
      fixedHelm: { course: bearingAt(pose.at, pose.bearing), throttle: 0 },
    },
  ]);
  return m;
}

const FOULED: readonly (readonly [Pose, number, number])[] = [
  [SHORES[0], -0.6, 12],
  [SHORES[2], 0.6, 12],
  [JAMMED[0], 0.6, 12],
  [JAMMED[0], 0.9, 10],
  [JAMMED[1], -0.9, 12],
];

test('aground with an idle hull lying against its bow, a bot still works its way off and leaves, never over land', () => {
  for (const [i, [pose, off, meters]] of FOULED.entries())
    for (const match of [1, 2]) {
      const m = fouled(pose, off, meters, match),
        between = gap(own(m), m.view.vessel(1)!.ship);
      assert.ok(
        between > 0 && between < RAM.rearm,
        `${i}/${match}: ${between} m between the hulls`
      );
      const v = voyage(m, 30, () => STILL);
      assert.ok(dry(v), `${i}/${match}: ${v.least} m under its keel`);
      assert.ok(v.out < 25, `${i}/${match}: 30 m off only after ${v.out} s`);
    }
});

const inlet = seedOf('11/1/1'),
  narrow = watersAt(planetOf(inlet, landOf(inlet)));
const LOCKED = [
  {
    at: normalize([
      -0.42767424453776576, -0.4387891970424414, -0.7902903144527972,
    ]),
    heading: normalize([
      0.13678056061283636, 0.8327988773578827, -0.536411323621984,
    ]),
  },
  {
    at: normalize([
      -0.44368267983160997, -0.43385530734837435, -0.7841653217932358,
    ]),
    heading: normalize([
      0.4314659266127188, 0.6635079412026106, -0.6112236629363275,
    ]),
  },
] as const;

const bearingOf = (p: { at: Vec3; heading: Vec3 }) => {
  const f = frameAt(p.at);
  return Math.atan2(dot(p.heading, f.east), dot(p.heading, f.north));
};

function offshore(): Vec3 {
  const from = LOCKED[0].at;
  for (let d = 300; ; d += 50)
    for (let k = 0; k < 16; k++) {
      const p = along(from, bearingAt(from, (k * Math.PI) / 8), d).p;
      if (
        [0, 1, 2, 3].every(
          (j) =>
            clearance(p, bearingAt(p, (j * Math.PI) / 2), narrow.depth).least >
            5
        )
      )
        return p;
    }
}

function locked(player: boolean, fixedHelm: Helm | null): HeldMatch {
  const m = heldMatch(setupOf(1, { teams: 2, player }), narrow),
    sea = offshore(),
    [a, b] = LOCKED;
  rigged(m.state, { storm: () => calm(sea) });
  placeAtSea(m.state, { at: a.at, bearing: bearingOf(a) }, [
    { at: b.at, heading: b.heading, fixedHelm },
    ...[0, 1].map((k) => {
      const at = along(sea, bearingAt(sea, k * Math.PI), 60).p;
      return { at, heading: bearingAt(at, 0), fixedHelm: null };
    }),
  ]);
  return m;
}

const pair = (m: HeldMatch) => [0, 1].map((id) => m.view.vessel(id)!.ship);
const shallowest = (s: ShipState) =>
  clearance(s.at, s.heading, narrow.depth).least;

test('two mates wedged hull to hull in an inlet, as in a real race, part within seconds, never over land', () => {
  const m = locked(false, null),
    first = pair(m).map(shallowest);
  assert.ok(gap(pair(m)[0], pair(m)[1]) < RAM.skin * 2, 'hull to hull');
  let widest = 0;
  for (let i = 0; i < 10 * SECOND; i++) {
    m.step(STILL);
    const [a, b] = pair(m);
    widest = Math.max(widest, gap(a, b));
    [a, b].forEach((s, k) =>
      assert.ok(shallowest(s) >= Math.min(first[k], 0) - 1e-9, `ship ${k}`)
    );
  }
  assert.ok(widest > RAM.rearm, `${widest.toFixed(2)} m apart at most`);
});

test('a hand-steered ship wedged there against its idle mate turns either way, never over land', () => {
  const [a] = LOCKED;
  for (const away of [-1.2, 1.2]) {
    const m = locked(true, { course: null, throttle: 0 }),
      course = bearingAt(a.at, bearingOf(a) + away),
      v = voyage(m, 15, () => ({ ...STILL, course, throttle: 0 }), narrow),
      swung = Math.acos(Math.min(1, dot(own(m).heading, a.heading)));
    assert.ok(dry(v), `${away}: ${v.least} m under its keel`);
    assert.ok(swung > 0.5, `${away}: swung ${swung.toFixed(2)} rad`);
  }
});
