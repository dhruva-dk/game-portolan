import type { GunKind } from '../../sim/gun-kinds.ts';
import { SMOKE } from '../palette.ts';
import type * as sphere from '../../math/sphere.ts';

export const BALLS = 512;
export const STREAK = 0.02,
  RIM = 0.55;
export const TRACER_WIDE = 0.22,
  TRACER_PIXELS = 3;

export const MARKS = 64;
export const MARK_PIXELS = 2;
export const FLIGHT = 5;

export const PUFFS = 4096;
export const TRAIL_GROW = 1.4,
  TRAIL_LIFE = 1.6,
  TRAIL_INK: sphere.Vec3 = SMOKE.lit,
  TRAIL_OPACITY = 0.26;
export const FIRING: Record<
  GunKind,
  readonly [number, number, number, number, number]
> = {
  cannon: [3, 0.9, 12, 1.2, 0.5],
  scatter: [4, 1.2, 14, 3, 0.5],
  repeater: [1, 0.55, 2, 0.6, 0.35],
  harpoon: [0, 0, 5, 1.5, 0.22],
  mortar: [3, 1.3, 18, 2, 0.6],
};
export const EYE = [3, 12] as const;
export const SHAPE = 0.86,
  CRISP = 0.04,
  SCALLOP = 0.2,
  UNDER = -0.18,
  SOLID = 2.5;
export const SHADE: sphere.Vec3 = [
  SMOKE.shadow[0] / SMOKE.lit[0],
  SMOKE.shadow[1] / SMOKE.lit[1],
  SMOKE.shadow[2] / SMOKE.lit[2],
];
