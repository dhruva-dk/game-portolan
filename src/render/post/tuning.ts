import { DAWN_MIST, STORM_SLATE, type Rgb } from '../palette.ts';

export const BLOOM_KNEE = [1.15, 2.4] as const;

export const DAY: readonly (readonly [number, Look])[] = [
  [
    0.17,
    {
      exposure: 0,
      temp: 0.2,
      tint: 0.02,
      contrast: 1,
      saturation: 1,
      warm: 1.05,
      sea: 1,
      sky: 1,
      fade: 0,
      fadeTo: [0, 0, 0],
      vignette: 0.2,
    },
  ],
  [
    0.47,
    {
      exposure: 0,
      temp: 0.04,
      tint: 0,
      contrast: 1,
      saturation: 1,
      warm: 1,
      sea: 1,
      sky: 1,
      fade: 0,
      fadeTo: [0, 0, 0],
      vignette: 0.14,
    },
  ],
  [
    0.97,
    {
      exposure: 0,
      temp: 0,
      tint: 0,
      contrast: 1,
      saturation: 1,
      warm: 1,
      sea: 1,
      sky: 1,
      fade: 0,
      fadeTo: [0, 0, 0],
      vignette: 0.1,
    },
  ],
];
export const DAWN: Look = {
  exposure: 0,
  temp: -0.02,
  tint: -0.06,
  contrast: 1,
  saturation: 1,
  warm: 1.05,
  sea: 1,
  sky: 1,
  fade: 0.02,
  fadeTo: DAWN_MIST,
  vignette: 0.16,
};
export const STORM: Look = {
  exposure: 0.8,
  temp: -0.15,
  tint: -0.1,
  contrast: 1,
  saturation: 0.92,
  warm: 1,
  sea: 0.9,
  sky: 0.95,
  fade: 0.03,
  fadeTo: STORM_SLATE,
  vignette: 0.32,
};
export const GRADE_KNEE = 0.85;
export const BURNT = 6,
  WHITENED = 0.7;

export const TAPS = 16;
export const FLOOR = 0.12,
  CLAMP = 0.5;
export const AROUND = 9,
  THIN = 2.2;
export const DECAY = 0.93;
export const LOOSEN = 1.5,
  OFF_FADE = 0.8;

export interface Look {
  exposure: number;
  temp: number;
  tint: number;
  contrast: number;
  saturation: number;
  warm: number;
  sea: number;
  sky: number;
  fade: number;
  fadeTo: Rgb;
  vignette: number;
}
