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
export const FIRED = {
  flash: { out: 0.6, step: 0.5, scatter: 0.5, speed: [3, 9], grow: 0.3 },
  smoke: { speed: [2, 16], out: 0.8, life: [2.5, 4.5], mortar: 1.2, size: 0.8 },
} as const;
export const SPLASH = {
  mortar: 2.5,
  light: [0.25, 0.3],
  heavy: [1, 0.8],
  flash: { count: 3, out: 1, speed: 4, size: 5 },
  dust: {
    count: 10,
    speed: [1, 5],
    spread: [0.5, 2.5],
    opacity: 0.55,
    life: [1.5, 3],
    size: 0.6,
  },
  spray: {
    count: 40,
    speed: [6, 16],
    spread: [0.3, 3],
    size: [0.4, 0.8],
    grow: 0.5,
    drag: 0.15,
    life: [1.4, 2.6],
  },
  foam: {
    count: 12,
    speed: [1, 6],
    spread: [0.5, 2.5],
    opacity: 0.35,
    life: [1.8, 3],
    size: 1.4,
    grow: 2.6,
    pull: -0.1,
    drag: 1.2,
  },
} as const;
export const HIT = {
  ram: { lift: 1.2, splinters: 10 },
  hull: { lift: 1.8, splinters: 24 },
  broken: { flashes: 3, size: 3.4, shards: 26, out: 1.5, speed: 9 },
  shield: { flashes: 2, size: 2, shards: 8, out: 0.6, speed: 4 },
  ward: { speed: 2 },
  flash: { count: 3, speed: 2, size: 2.4 },
  smoke: {
    count: 14,
    speed: [1, 5],
    spread: 2,
    opacity: 0.7,
    life: [2.5, 4],
    size: 1,
  },
} as const;
export const WRECK = {
  lift: 1,
  splinters: { count: 30, spread: [0, 4] },
  flash: { count: 3, out: 1.5, speed: 3, size: 4.5 },
  spray: {
    count: 40,
    spread: [0, 6],
    speed: [4, 12],
    wide: [1, 5],
    size: [0.6, 1.1],
    grow: 0.6,
    drag: 0.2,
    life: [1.6, 2.8],
  },
  smoke: {
    count: 16,
    spread: [0, 4],
    speed: [2, 7],
    wide: 2,
    opacity: 0.75,
    life: [4, 7],
    size: 2,
  },
} as const;
export const PUFF = {
  trail: { drag: 1, pull: -0.2, fadeIn: 0.02 },
  worn: { fadeIn: 0.12, drift: 0.8, rise: [0.7, 1.2], wander: 0.4, life: 0.8 },
  smoke: { grow: 1.6, drag: 2.2, pull: -0.5, fadeIn: 0.05, size: 0.8 },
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
