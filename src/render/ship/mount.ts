import type { ShipPose } from '../../sim/pose.ts';
import { put, type Out3, type Vec3 } from '../../math/sphere.ts';
import {
  LEVELS,
  MOUNT_S,
  PLINTH,
  SCALE,
  levelDeck,
  zAt,
} from './form/lines.ts';

export const GUN_MOUNT: Vec3 = [
  0,
  (levelDeck(LEVELS[2], MOUNT_S) + PLINTH.height) * SCALE,
  zAt(MOUNT_S) * SCALE,
];

export const GUN_DRAWN = { scale: 1.7, lift: 0.3 } as const;

export function toWorld(pose: ShipPose, local: Vec3, out?: Out3): Vec3 {
  const x = local[0],
    y = local[1],
    z = local[2];
  const p = pose.position,
    u = pose.up,
    f = pose.forward;
  return put(
    out,
    p[0] + (u[1] * f[2] - u[2] * f[1]) * x + u[0] * y + f[0] * z,
    p[1] + (u[2] * f[0] - u[0] * f[2]) * x + u[1] * y + f[1] * z,
    p[2] + (u[0] * f[1] - u[1] * f[0]) * x + u[2] * y + f[2] * z
  );
}
