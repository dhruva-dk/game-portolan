import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMoments } from '../../src/play/moments.ts';
import { LIFT, type Deed } from '../../src/play/player.ts';
import type { Eye } from '../../src/render/snapshot.ts';
import { R, type Vec3 } from '../../src/math/sphere.ts';

const eye: Eye = {
  kind: 'air',
  position: [0, 0, R + 50],
  orientation: [0, 0, 0, 1],
  fov: 60,
};
const screen = { width: 1180, height: 820 };
const deed = (seq: number): Deed => ({
  seq,
  time: seq,
  at: [0, 0, 1],
  ship: 0,
  kind: 'gust',
});

test('moments follow the deeds kept: new deeds are seen once, deeds let go are dropped, each one seen again from the eye', () => {
  const asked: number[] = [];
  const momentsOf = createMoments((d) => {
    asked.push(d.seq);
    return null;
  });
  const first = momentsOf([deed(1), deed(2)], eye, screen);
  assert.deepEqual(
    first.map((m) => m.seq),
    [1, 2]
  );
  assert.ok(Math.abs(first[0].meters - (50 - LIFT.gust)) < 1e-6);
  const later = momentsOf([deed(2), deed(3)], eye, screen);
  assert.equal(later, first);
  assert.deepEqual(
    later.map((m) => m.seq),
    [2, 3]
  );
  assert.deepEqual(asked, [1, 2, 2, 3]);
  assert.deepEqual(momentsOf([], eye, screen), []);
});

test('a moment struck by another ship carries the bearing it came from', () => {
  const from: Vec3 = [0, 1, 0];
  const momentsOf = createMoments(() => from);
  const [m] = momentsOf([deed(1)], eye, screen);
  assert.notEqual(m.whence, null);
});
