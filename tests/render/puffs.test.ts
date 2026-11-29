import { test } from 'node:test';
import assert from 'node:assert/strict';
import { float, vec3 } from 'three/tsl';
import {
  createPuffs,
  puffShot,
  puffSink,
  puffSplash,
  puffStrike,
  puffsDrawn,
  puffsWorn,
  type Puffs,
} from '../../src/render/gunfire/puffs.ts';
import type { Light } from '../../src/render/sky/light.ts';
import { KINDS } from '../../src/sim/gun-kinds.ts';
import {
  R,
  normalize,
  scale,
  tangent,
  type Vec3,
} from '../../src/math/sphere.ts';
import type { BallDraw, ShipDraw } from '../../src/render/snapshot.ts';

const flat: Light = {
  toon: () => vec3(1),
  polished: () => vec3(1),
  leaf: () => vec3(1),
  band: () => float(1),
  sides: () => ({ front: float(1), back: float(1) }),
  level: () => vec3(1),
};

function laid(each: (p: Puffs) => void): string {
  const puffs = createPuffs(flat, float(0));
  each(puffs);
  puffsDrawn(puffs, 10, [], 0);
  const bytes = new Uint8Array(
    puffs.mesh.geometry.getAttribute('puffAt').array.buffer
  );
  let h = 0x811c9dc5;
  for (const b of bytes) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  return `${puffs.mesh.geometry.instanceCount} ${h.toString(16)}`;
}

const at: Vec3 = normalize([0.3, 0.8, -0.5]),
  dir: Vec3 = normalize([0.6, -0.2, 0.7]);

test('what each gun lays when it fires, to the bit', () => {
  assert.equal(
    laid((p) => KINDS.forEach((g, i) => puffShot(p, i, at, dir, g))),
    '62 8d7e189e'
  );
});

test('what a ball lays where it falls, on water and on land, for each gun', () => {
  assert.equal(
    laid((p) =>
      KINDS.forEach((g, i) => {
        puffSplash(p, i, at, false, g);
        puffSplash(p, i, at, true, g);
      })
    ),
    '317 738d75f7'
  );
});

test('what a strike lays, for a ram, a shield, a broken shield and a hull, and what a sinking lays', () => {
  assert.equal(
    laid((p) => {
      puffStrike(p, 0, at, true, false, false);
      puffStrike(p, 1, at, false, true, false);
      puffStrike(p, 2, at, false, false, true);
      puffStrike(p, 3, at, false, false, false);
      puffSink(p, 4, at);
    }),
    '220 d2a92ca4'
  );
});

test('what the puffs lay and send frame by frame as the ring wraps, the worn ships smoke and the balls trail', () => {
  const puffs = createPuffs(flat, float(0));
  const position = scale(at, R),
    eye = scale(at, R + 40),
    forward = normalize(tangent(dir, at));
  const ships: ShipDraw[] = ([1, 2, 0] as const).map((wear, id) => ({
    id,
    pose: { position, forward, up: at },
    look: { paint: [0, 0, 0], sail: [0, 0, 0], pattern: 'plain', emblem: -1 },
    velocity: [0, 0, 0],
    afloat: true,
    gun: null,
    wear,
  }));
  const flying: BallDraw[] = KINDS.map((gun) => ({
    at: position,
    way: scale(dir, 90),
    gun,
    to: position,
  }));
  const attribute = puffs.mesh.geometry.getAttribute('puffAt');
  let h = 0x811c9dc5;
  const mix = (x: number) => (h = Math.imul(h ^ (x >>> 0), 0x01000193) >>> 0);
  for (let frame = 0; frame < 240; frame++) {
    const time = 3 + frame * 0.05 + (frame % 7 === 6 ? 1.5 : 0);
    if (frame % 3 === 0)
      KINDS.forEach((g) => puffShot(puffs, time, at, dir, g));
    if (frame % 5 === 1)
      KINDS.forEach((g) => puffSplash(puffs, time, at, frame % 2 === 0, g));
    if (frame % 11 === 2)
      puffStrike(puffs, time, at, false, false, frame % 4 === 0);
    if (frame % 37 === 3) puffSink(puffs, time, at);
    puffsWorn(puffs, time, ships, eye);
    puffsDrawn(puffs, time, flying, frame % 4 === 0 ? 0 : flying.length);
    mix(puffs.mesh.geometry.instanceCount);
    for (const r of 'data' in attribute ? attribute.data.updateRanges : []) {
      mix(r.start);
      mix(r.count);
    }
  }
  for (const b of new Uint8Array(attribute.array.buffer)) mix(b);
  assert.equal(h.toString(16), 'a3a30c1d');
});
