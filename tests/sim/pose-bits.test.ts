import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalize,
  tangent,
  type Out3,
  type Vec3,
} from '../../src/math/sphere.ts';
import { blendPose } from '../../src/sim/fixed-step.ts';
import { hullAt } from '../../src/sim/grounding.ts';
import { inFrame, poseOut, port, type ShipPose } from '../../src/sim/pose.ts';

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
  for (let i = 0; i < 2048; i++) run(take, i);
  return h.toString(16).padStart(8, '0');
}

const at = (i: number): Vec3 =>
  normalize([Math.sin(i * 0.37), Math.cos(i * 1.3), Math.sin(i * 0.71) + 0.2]);
const way = (i: number): Vec3 =>
  normalize(tangent([Math.cos(i), 0.3, Math.sin(i * 2)], at(i)));
const pose = (i: number): ShipPose => {
  const up = at(i);
  return {
    position: [up[0] * 554, up[1] * 554, up[2] * 554],
    forward: way(i),
    up,
  };
};

test('a hull point is found to the bit, with and without an output', () => {
  const out: Out3 = [0, 0, 0];
  assert.deepEqual(
    [
      hashed((take, i) =>
        take(hullAt(at(i), way(i), [(i % 13) - 6, (i % 7) * 0.5 - 1.5]))
      ),
      hashed((take, i) =>
        take(hullAt(at(i), way(i), [(i % 11) - 5, (i % 5) - 2], out))
      ),
    ],
    ['001db8f4', '0a47723f']
  );
});

test('a pose is blended, crossed and framed to the bit', () => {
  const into = poseOut(),
    side: Out3 = [0, 0, 0];
  assert.deepEqual(
    [
      hashed((take, i) => {
        const p = blendPose(pose(i), pose(i + 1), (i % 9) / 8);
        take(p.position);
        take(p.forward);
        take(p.up);
      }),
      hashed((take, i) => {
        const p = blendPose(pose(i), pose(i + 3), (i % 5) / 4, into);
        take(p.position);
        take(p.forward);
        take(p.up);
      }),
      hashed((take, i) => take(port(pose(i)))),
      hashed((take, i) => take(inFrame(pose(i), way(i + 7)))),
      hashed((take, i) => take(inFrame(pose(i), at(i + 2), side))),
    ],
    ['0b8ce8ef', '07bdaf34', 'e6e2ceda', '7a85ebe1', 'e6ce9599']
  );
});
