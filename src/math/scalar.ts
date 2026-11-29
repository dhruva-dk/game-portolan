const SMOOTH_CUBIC = 3;
const SMOOTHER_QUINTIC = 6;
const SMOOTHER_QUARTIC = 15;
const SMOOTHER_CUBIC = 10;
const INTEGRAL_QUINTIC = 3;
const INTEGRAL_QUARTIC = 2.5;
const EASE_CUBIC = 4;
const CUBE = 3;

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
  p < 0.5 ? EASE_CUBIC * p * p * p : 1 - (-2 * p + 2) ** CUBE / 2;

export const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
