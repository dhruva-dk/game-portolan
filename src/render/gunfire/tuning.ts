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
export const PUFF = {
  trail: { drag: 1, pull: -0.2, fadeIn: 0.02 },
  worn: { fadeIn: 0.12 },
  smoke: { grow: 1.6, drag: 2.2, pull: -0.5, fadeIn: 0.05 },
  flash: { grow: 12, drag: 8, life: [0.08, 0.14], glow: 6 },
  shard: {
    size: [0.18, 0.34],
    drag: 1.6,
    pull: 2,
    life: [0.35, 0.7],
    glow: 4,
    soft: 0.2,
  },
  splinter: {
    rise: 1.2,
    speed: [4, 13],
    size: [0.12, 0.22],
    drag: 0.4,
    pull: 9.8,
    life: [1, 1.8],
  },
  spray: { pull: 9.8, opacity: 0.9, soft: 0.3 },
} as const;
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
