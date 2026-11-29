import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  feeling,
  filling,
  motionOut,
  moved,
  type FeelingOut,
  type Motion,
} from '../../src/render/ship/motion.ts';
import { toWorld } from '../../src/render/ship/mount.ts';
import {
  normalize,
  tangent,
  type Out3,
  type Vec3,
} from '../../src/math/sphere.ts';
import type { ShipPose } from '../../src/sim/pose.ts';

const f64 = new Float64Array(1),
  bytes = new Uint8Array(f64.buffer);

function hashed(
  run: (take: (v: readonly number[]) => void, i: number) => void
): string {
  let h = 0x811c9dc5;
  const take = (v: readonly number[]) => {
    for (const x of v) {
      f64[0] = x;
      for (const b of bytes) h = Math.imul(h ^ b, 0x01000193) >>> 0;
    }
  };
  for (let i = 0; i < 2000; i++) run(take, i);
  return h.toString(16).padStart(8, '0');
}

const at = (i: number): Vec3 =>
  normalize([Math.sin(i * 0.0037), Math.cos(i * 0.0013), 0.2]);
const pose = (i: number, swing = 0): ShipPose => {
  const up = at(i);
  return {
    position: [up[0] * 554, up[1] * 554, up[2] * 554],
    forward: normalize(
      tangent([Math.cos(i * 0.01 + swing), 0.3, Math.sin(i * 0.02)], up)
    ),
    up,
  };
};
const motionTaken = (take: (v: readonly number[]) => void, m: Motion) => {
  take(m.pose.position);
  take(m.pose.forward);
  take(m.pose.up);
  take(m.velocity);
  take(m.accel);
  take(m.spin);
  take(m.spinning);
};

test('a ship drawn moving keeps its velocity, swing and feel to the bit', () => {
  let fresh: Motion | null = null;
  const kept = motionOut(),
    felt: FeelingOut = {
      weight: [0, 0, 0],
      spin: [0, 0, 0],
      spinning: [0, 0, 0],
    };
  let into: Motion | null = null;
  assert.deepEqual(
    [
      hashed((take, i) => {
        const p = i % 97 === 0 ? pose(i + 9000) : pose(i, i % 40 < 3 ? 1 : 0);
        fresh = moved(fresh, p, i % 50 === 7 ? 0 : 1 / 60 + (i % 3) / 400);
        motionTaken(take, fresh);
        const f = feeling(fresh);
        take(f.weight);
        take(f.spin);
        take(f.spinning);
      }),
      hashed((take, i) => {
        into = moved(into, pose(i * 3), 1 / 30, kept);
        motionTaken(take, into);
        const f = feeling(into, felt);
        take(f.weight);
        take(f.spin);
        take(f.spinning);
      }),
    ],
    ['d559c97d', 'ef372847']
  );
});

test('the sails fill and a gun mounts to the bit', () => {
  const out: Out3 = [0, 0, 0];
  assert.deepEqual(
    [
      hashed((take, i) =>
        take(
          filling(
            [Math.sin(i) * 9, Math.cos(i * 0.3), Math.sin(i * 0.7) * 4],
            (i % 13) - 2,
            ((i % 9) - 4) * 0.2
          )
        )
      ),
      hashed((take, i) =>
        take(filling([Math.cos(i) * 7, 0.5, Math.sin(i) * 3], i % 7, 0.4, out))
      ),
      hashed((take, i) =>
        take(toWorld(pose(i), [(i % 5) - 2, (i % 3) * 0.5, (i % 7) - 3]))
      ),
      hashed((take, i) =>
        take(toWorld(pose(i * 7), [1.5, -0.25, (i % 11) - 5], out))
      ),
    ],
    ['df417d4f', 'ac1d92c8', 'e6fbcba1', '1e225cb0']
  );
});
