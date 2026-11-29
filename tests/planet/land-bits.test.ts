import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planetOf } from '../../src/planet/land/land.ts';
import { coastLines } from '../../src/planet/land/coastline.ts';
import { createTerrain } from '../../src/planet/land/terrain.ts';
import { scatterTerrain } from '../../src/planet/land/terrain-scatter.ts';
import { normalize, type Vec3 } from '../../src/math/sphere.ts';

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

const SHAPES = { shrubs: 4, big: 3, boulders: 3 };
const terrain = createTerrain(3);
const planet = planetOf(3, terrain);

test('the land, its coast and its planet are what they were, to the bit', () => {
  assert.deepEqual(
    [
      hashed((into) => {
        take(into, terrain.height);
        take(into, terrain.shore);
        take(into, terrain.relief);
      }),
      hashed((into) => {
        for (const line of coastLines(terrain.shore))
          for (const p of line) take(into, p);
      }),
      hashed((into) => {
        for (const r of planet.rises) {
          take(into, r.at);
          take(into, [r.reach, r.top]);
        }
        take(into, planet.start.at);
        take(into, [planet.start.bearing]);
        take(into, planet.heart);
      }),
      hashed((into) => {
        for (let i = 0; i < 4096; i++) {
          const c = planet.cover(at(i));
          take(into, [planet.height(at(i)), c.grass, c.rubble, c.mottle]);
          take(into, [c.clump]);
        }
      }),
    ],
    ['ee275b7d', 'b9941c82', 'c350fcf2', '98255cb5']
  );
});

test('the things scattered on the land are where they were, to the bit', () => {
  assert.equal(
    hashed((into) => {
      for (const t of scatterTerrain(terrain, planet, 3, SHAPES)) {
        take(into, t.chart.at);
        take(into, t.chart.axis);
        take(into, [t.reach, t.top]);
        for (const p of t.palms)
          take(into, [p.x, p.y, p.z, p.height, p.lean, p.heading]);
        for (const s of t.shrubs)
          take(into, [s.x, s.y, s.z, s.size, s.yaw, s.shape, s.tint]);
        for (const r of t.rocks)
          take(into, [r.x, r.y, r.z, r.size, r.yaw, +r.big, r.shape]);
      }
    }),
    '8f2d06b4'
  );
});
