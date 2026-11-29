import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CELLS, N, beyond, cosTo } from '../../src/planet/cells.ts';
import { sunAt, sunAtOrigin, sunPlaces } from '../../src/planet/sky/sun.ts';
import { MEAN, SWING } from '../../src/planet/sky/weather.ts';
import { SEED, createWorld, environmentAt } from '../../src/planet/world.ts';
import { normalize, type Out3, type Vec3 } from '../../src/math/sphere.ts';

const f64 = new Float64Array(1),
  bytes = new Uint8Array(f64.buffer);

function hashed(
  run: (take: (v: readonly number[]) => void, i: number) => void,
  n: number
): string {
  let h = 0x811c9dc5;
  const take = (v: readonly number[]) => {
    for (const x of v) {
      f64[0] = x;
      for (const b of bytes) h = Math.imul(h ^ b, 0x01000193) >>> 0;
    }
  };
  for (let i = 0; i < n; i++) run(take, i);
  return h.toString(16).padStart(8, '0');
}

const at = (i: number): Vec3 =>
  normalize([Math.sin(i * 0.37), Math.cos(i * 1.3), Math.sin(i * 0.71) + 0.2]);

test('a cell faces a point and steps past its face to the bit', () => {
  assert.deepEqual(
    [
      hashed((take, i) => take([cosTo((i * 7919) % CELLS, at(i))]), 20000),
      hashed(
        (take, i) =>
          take([beyond(i % 6, (i % (N + 4)) - 2, ((i * 13) % (N + 4)) - 2)]),
        20000
      ),
    ],
    ['a56c2045', 'f1d34ee0']
  );
});

test('the sun stands where it stood, to the bit', () => {
  const places = sunPlaces(at(1), at(2)),
    into: Out3 = [0, 0, 0];
  assert.deepEqual(
    [
      hashed((take, i) => take(sunAtOrigin(places, (i % 97) / 4)), 2000),
      hashed((take, i) => take(sunAt(places, (i % 89) / 4, at(i), into)), 2000),
      hashed((take, i) => take(sunAt(places, i / 90, at(i + 3))), 2000),
    ],
    ['f0228878', 'c7d47a63', 'b9f911f6']
  );
});

test('the weather and light at an eye are read to the bit', () => {
  const world = createWorld(SEED, MEAN, SWING, 16.3),
    into = environmentAt(world, 0, at(0));
  const take = (
    t: (v: readonly number[]) => void,
    e: ReturnType<typeof environmentAt>
  ) => {
    t([e.clock, e.timeOfDay, e.windSpeed, e.cloudCoverage, e.haze]);
    t(e.sunDirection);
    t(e.windDirection);
  };
  assert.deepEqual(
    [
      hashed((t, i) => take(t, environmentAt(world, i * 3.7, at(i))), 600),
      hashed(
        (t, i) => take(t, environmentAt(world, i * 1.9, at(i + 5), into)),
        600
      ),
    ],
    ['9f609c7f', 'eb3f4627']
  );
});
