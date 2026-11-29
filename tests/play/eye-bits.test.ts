import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  playShake,
  shakeOf,
  shakenEye,
  stepShake,
} from '../../src/play/camera-shake.ts';
import { LOOSE, eyeOut, lobbyEye } from '../../src/play/lobby-camera.ts';
import { sinking } from '../../src/play/sinking.ts';
import { CAMERA } from '../../src/play/tuning.ts';
import { normalize, tangent, type Vec3 } from '../../src/math/sphere.ts';
import { poseOut, type ShipPose } from '../../src/sim/pose.ts';
import type { Eye } from '../../src/render/snapshot.ts';

const f64 = new Float64Array(1),
  bytes = new Uint8Array(f64.buffer);

function hashed(
  run: (take: (v: readonly number[]) => void, i: number) => void,
  n = 600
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
const pose = (i: number): ShipPose => {
  const up = at(i);
  return {
    position: [up[0] * 554, up[1] * 554, up[2] * 554],
    forward: normalize(tangent([Math.cos(i), 0.3, Math.sin(i * 2)], up)),
    up,
  };
};

test('a shaken eye moves and turns to the bit', () => {
  const shake = shakeOf(3),
    blows = [CAMERA.hit, CAMERA.sink, CAMERA.fire, CAMERA.shieldBreak];
  assert.equal(
    hashed((take, i) => {
      if (i % 75 === 0)
        playShake(shake, blows[(i / 75) % 4], 1, i * 0.01, 30 + i / 10);
      stepShake(shake, 1 / 60);
      const a = i * 0.013;
      const eye: Eye = {
        kind: 'air',
        position: [Math.sin(a) * 600, 40 + i, Math.cos(a) * 600],
        orientation: [0, Math.sin(a / 2), 0, Math.cos(a / 2)],
        fov: 50,
      };
      const seen = shakenEye(shake, eye);
      take(seen.position);
      take(seen.orientation);
      take([seen.fov]);
    }),
    '3a98c317'
  );
});

test('the lobby eye stands where it stood, to the bit', () => {
  const into = eyeOut();
  assert.deepEqual(
    [
      hashed((take, i) => {
        const eye = lobbyEye(
          pose(i),
          {
            orbit: { yaw: (i % 17) * 0.1 - 0.8, pitch: (i % 5) * 0.05 },
            focus: { ...LOOSE, ahead: (i % 3) * 4 },
            side: i % 2 ? 1 : -1,
          },
          i * 0.37,
          (p) => p[0] * 3 - p[1]
        );
        take(eye.position);
        take(eye.orientation);
      }),
      hashed((take, i) => {
        const eye = lobbyEye(
          pose(i + 11),
          { orbit: { yaw: 0, pitch: 0 }, focus: LOOSE },
          i,
          () => 600,
          into
        );
        take(eye.position);
        take(eye.orientation);
      }),
    ],
    ['104c23f6', '2077912b']
  );
});

test('a sinking ship lists and settles to the bit', () => {
  const into = poseOut();
  assert.deepEqual(
    [
      hashed((take, i) => {
        const p = sinking(pose(i), (i % 40) * 0.2, i % 2 ? 1 : -1);
        if (!p) return take([i]);
        take(p.position);
        take(p.forward);
        take(p.up);
      }),
      hashed((take, i) => {
        const p = sinking(pose(i + 5), (i % 31) * 0.15, -1, into);
        if (!p) return take([-i]);
        take(p.position);
        take(p.forward);
        take(p.up);
      }),
    ],
    ['eb094431', 'edbe2cb4']
  );
});
