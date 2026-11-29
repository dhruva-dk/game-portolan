import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CASCADES, FETCH } from '../../src/planet/sea/cascades.ts';
import { initialSpectrum, likeness } from '../../src/planet/sea/spectrum.ts';
import { createSwell } from '../../src/planet/sea/swell.ts';
import {
  FREQUENCY,
  anchors,
  geodesic,
  icosphere,
} from '../../src/planet/lattice.ts';
import { normalize, tangent, type Vec3 } from '../../src/math/sphere.ts';
import { createWind } from '../../src/planet/sky/wind.ts';

const f64 = new Float64Array(1),
  bytes = new Uint8Array(f64.buffer);

interface Hash {
  h: number;
}

const take = (into: Hash, v: ArrayLike<number>) => {
  for (let i = 0; i < v.length; i++) {
    f64[0] = v[i];
    for (const b of bytes) into.h = Math.imul(into.h ^ b, 0x01000193) >>> 0;
  }
};

const hashed = (run: (into: Hash) => void): string => {
  const into: Hash = { h: 0x811c9dc5 };
  run(into);
  return into.h.toString(16).padStart(8, '0');
};

const at = (i: number): Vec3 =>
  normalize([Math.sin(i * 0.37), Math.cos(i * 1.3), Math.sin(i * 0.71) + 0.2]);
const way = (i: number): Vec3 =>
  normalize(tangent([Math.cos(i), 0.3, Math.sin(i * 2)], at(i)));

test('the lattice and the drawn sea are what they were, to the bit', () => {
  const sea = { wind: 9, fetch: FETCH };
  const alike = likeness(64, CASCADES[1], sea, [0.05, 2]);
  assert.deepEqual(
    [
      hashed((into) => {
        const { points, triangles } = geodesic(FREQUENCY);
        for (const p of points) take(into, p);
        for (const t of triangles) take(into, t);
      }),
      hashed((into) => {
        take(into, initialSpectrum(64, CASCADES[0], sea, 7));
        take(into, initialSpectrum(32, CASCADES[2], sea, 3, [0.1, 1]));
      }),
      hashed((into) => {
        for (let i = 0; i < 512; i++)
          take(into, [alike((i % 37) * 3.1 - 50, (i % 41) * 2.3 - 40)]);
      }),
    ],
    ['3f446782', '093c0539', 'db4d0dce']
  );
});

test('the swell and what a hull feels of it are what they were, to the bit', () => {
  const all = anchors(icosphere(FREQUENCY), createWind(3), CASCADES[0]);
  const ground = (p: Vec3) => -40 + 60 * p[0];
  const whole = createSwell(all, ground, 11),
    near = createSwell(all, ground, 8, { shortest: 20, count: 600 });
  assert.deepEqual(
    [
      hashed((into) => {
        for (let i = 0; i < 1024; i++)
          take(into, [whole.at(at(i), (i % 9) * 0.7), near.at(at(i), i * 0.3)]);
      }),
      hashed((into) => {
        for (let i = 0; i < 1024; i++) {
          const u = whole.hull(at(i), way(i), 12, 4, (i % 5) * 0.4);
          take(into, [u.bow, u.stern, u.port, u.starboard]);
          const v = near.hull(at(i), way(i), 30, 7, i * 0.21);
          take(into, [v.bow, v.stern, v.port, v.starboard]);
        }
      }),
    ],
    ['08fa21f1', '3bd38a6c']
  );
});
