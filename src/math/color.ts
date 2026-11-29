import { clamp } from './scalar.ts';

const LUMA_RED = 0.2126;
const LUMA_GREEN = 0.7152;
const LUMA_BLUE = 0.0722;
const SRGB_KNEE = 0.04045;
const SRGB_SLOPE = 12.92;
const SRGB_OFFSET = 0.055;
const SRGB_SCALE = 1.055;
const SRGB_GAMMA = 2.4;
const LINEAR_KNEE = 0.0031308;
const HEX = 16;
const RED_SHIFT = 16;
const BYTE = 255;
const GREEN_SHIFT = 8;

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
  const n = typeof hex === 'number' ? hex : parseInt(hex.slice(1), HEX);
  return [
    srgbToLinear(((n >> RED_SHIFT) & BYTE) / BYTE),
    srgbToLinear(((n >> GREEN_SHIFT) & BYTE) / BYTE),
    srgbToLinear((n & BYTE) / BYTE),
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
      Math.round(v * BYTE)
        .toString(HEX)
        .padStart(2, '0')
    )
    .join('')}`;
