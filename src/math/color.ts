import { clamp, UNORM8 } from './scalar.ts';

const LUMA_RED = 0.2126;
const LUMA_GREEN = 0.7152;
const LUMA_BLUE = 0.0722;
const SRGB_KNEE = 0.04045;
const RED_SHIFT = 16;
const GREEN_SHIFT = 8;

export const SRGB_SLOPE = 12.92;
export const SRGB_OFFSET = 0.055;
export const SRGB_SCALE = 1.055;
export const SRGB_GAMMA = 2.4;
export const LINEAR_KNEE = 0.0031308;
export const HEX_RADIX = 16;

export type Rgb = readonly [number, number, number];

export const luma = (c: Rgb) =>
  LUMA_RED * c[0] + LUMA_GREEN * c[1] + LUMA_BLUE * c[2];

export const srgbToLinear = (c: number) =>
  c <= SRGB_KNEE
    ? c / SRGB_SLOPE
    : ((c + SRGB_OFFSET) / SRGB_SCALE) ** SRGB_GAMMA;

export const linearToSrgb = (c: number) =>
  c <= LINEAR_KNEE
    ? c * SRGB_SLOPE
    : SRGB_SCALE * c ** (1 / SRGB_GAMMA) - SRGB_OFFSET;

export function hexToLinear(hex: string | number): Rgb {
  const n = typeof hex === 'number' ? hex : parseInt(hex.slice(1), HEX_RADIX);
  return [
    srgbToLinear(((n >> RED_SHIFT) & UNORM8) / UNORM8),
    srgbToLinear(((n >> GREEN_SHIFT) & UNORM8) / UNORM8),
    srgbToLinear((n & UNORM8) / UNORM8),
  ];
}

export function linearToSrgbRgb(c: Rgb): Rgb {
  return [
    linearToSrgb(clamp(c[0])),
    linearToSrgb(clamp(c[1])),
    linearToSrgb(clamp(c[2])),
  ];
}

export const linearToHex = (c: Rgb) =>
  `#${linearToSrgbRgb(c)
    .map((v) =>
      Math.round(v * UNORM8)
        .toString(HEX_RADIX)
        .padStart(2, '0')
    )
    .join('')}`;
