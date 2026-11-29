import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  along,
  faceDir,
  normalize,
  tangent,
  transport,
  type CourseOut,
  type Out3,
  type Vec3,
} from '../../src/math/sphere.ts';

const f64 = new Float64Array(1),
  bytes = new Uint8Array(f64.buffer);

function hashed(run: (take: (v: Vec3) => void, i: number) => void): string {
  let h = 0x811c9dc5;
  const take = (v: Vec3) => {
    for (const x of v) {
      f64[0] = x;
      for (const b of bytes) h = Math.imul(h ^ b, 0x01000193) >>> 0;
    }
  };
  for (let i = 0; i < 4096; i++) run(take, i);
  return h.toString(16);
}

const at = (i: number): Vec3 =>
  normalize([Math.sin(i * 0.37), Math.cos(i * 1.3), Math.sin(i * 0.71) + 0.2]);
const way = (i: number): Vec3 =>
  normalize(tangent([Math.cos(i), 0.3, Math.sin(i * 2)], at(i)));

test('a course carried along, a tangent carried across and a cube face turned outward, to the bit', () => {
  assert.deepEqual(
    [
      hashed((take, i) => {
        const c = along(at(i), way(i), (i % 97) * 13 - 600);
        take(c.p);
        take(c.t);
      }),
      hashed((take, i) => take(transport(way(i), at(i), at(i + 1)))),
      hashed((take, i) =>
        take(faceDir(i % 6, (i % 61) / 30 - 1, (i % 53) / 26 - 1))
      ),
    ],
    ['6ceeea84', '7c616b8e', 'bd5fe417']
  );
});

test('what along and transport write into a given output is what they return fresh', () => {
  const out: CourseOut = { p: [0, 0, 0], t: [0, 0, 0] },
    into: Out3 = [0, 0, 0];
  for (let i = 0; i < 64; i++) {
    const fresh = along(at(i), way(i), i * 9 - 300);
    assert.equal(along(at(i), way(i), i * 9 - 300, out), out);
    assert.deepEqual(out, fresh);
    const t = transport(way(i), at(i), at(i + 3));
    assert.equal(transport(way(i), at(i), at(i + 3), into), into);
    assert.deepEqual(into, t);
  }
});
