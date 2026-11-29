const SMOOTHER_QUINTIC = 6;
const SMOOTHER_QUARTIC = 15;
const SMOOTHER_CUBIC = 10;
const SMOOTHER_SLOPE = 30;
const INTEGRAL_QUINTIC = 3;
const INTEGRAL_QUARTIC = 2.5;
const EASE_CUBIC = 4;
const EASE_POWER = 3;
const PER_CENT = 100;

export const SMOOTH_CUBIC = 3;
export const SMOOTHER_TERMS = [
  SMOOTHER_QUINTIC,
  SMOOTHER_QUARTIC,
  SMOOTHER_CUBIC,
] as const;
export const CATMULL_ROM = [
  [-1, 2, -1, 0],
  [3, -5, 0, 2],
  [-3, 4, 1, 0],
  [1, -1, 0, 0],
] as const;
export const GOLDEN_RATIO = (1 + Math.sqrt(5)) / 2;
export const GOLDEN_SECTION = (Math.sqrt(5) - 1) / 2;
export const GOLDEN_HALF_TURNS = 3 - Math.sqrt(5);
export const GOLDEN_ANGLE = Math.PI * GOLDEN_HALF_TURNS;
export const DISCRIMINANT_AC = 4;
export const EPSILON = 1e-9;
export const UNORM8 = 255;
export const RGBA = 4;

export const clamp = (x: number, lo = 0, hi = 1) =>
  Math.min(hi, Math.max(lo, x));

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0));
  return t * t * (SMOOTH_CUBIC - 2 * t);
};

export const smoother = (t: number) =>
  t * t * t * (t * (t * SMOOTHER_QUINTIC - SMOOTHER_QUARTIC) + SMOOTHER_CUBIC);

export const smootherIntegral = (t: number) =>
  t * t * t * t * (t * (t - INTEGRAL_QUINTIC) + INTEGRAL_QUARTIC);

export const easeInOut = (p: number) =>
  p < 0.5 ? EASE_CUBIC * p * p * p : 1 - (-2 * p + 2) ** EASE_POWER / 2;

export const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export const smootherSlope = (t: number) =>
  SMOOTHER_SLOPE * t * t * (t - 1) * (t - 1);

export const toPercent = (share: number) => share * PER_CENT;

export const fromPercent = (percent: number) => percent / PER_CENT;
