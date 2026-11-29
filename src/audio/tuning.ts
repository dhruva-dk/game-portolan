import type { Bus } from './cues.ts';

export const MIXER: {
  readonly ceiling: number;
  readonly gain: number;
  readonly bus: Readonly<Record<Bus | 'bed', number>>;
  readonly voices: number;
} = {
  ceiling: -1,
  gain: 4,
  bus: { bed: -4, world: -2, own: 0, ui: -3 },
  voices: 16,
};

export const SOUND_SPACE = {
  speed: 340,
  near: 14,
  fall: 0.8,
  quiet: 0.005,
  open: 16000,
  dull: 90,
  floor: 550,
} as const;

export const LISTENING = {
  rings: [25, 60, 110, 200],
  ways: 8,
  pass: 30,
  whistle: 0.3,
  apart: 0.12,
} as const;

export const GALE = { heard: 380, inside: 45 } as const;

export interface BedLayer {
  readonly loop: number;
  readonly chain: readonly BiquadFilterOptions[];
  readonly moves: boolean;
  readonly glide: number;
}

export const BED_LOOPS = [1, 0.83, 1.13];

export const BED: Record<
  | 'swell'
  | 'wash'
  | 'hiss'
  | 'wind'
  | 'rig'
  | 'surf'
  | 'gale'
  | 'rain'
  | 'strain',
  BedLayer
> = {
  swell: {
    loop: 0,
    chain: [
      { type: 'lowpass', frequency: 320, Q: 0.5 },
      { type: 'peaking', frequency: 180, Q: 1, gain: 4 },
      { type: 'highpass', frequency: 60 },
    ],
    moves: true,
    glide: 0.4,
  },
  wash: {
    loop: 0,
    chain: [
      { type: 'bandpass', frequency: 700, Q: 0.6 },
      { type: 'lowpass', frequency: 2500, Q: 0.5 },
    ],
    moves: true,
    glide: 0.5,
  },
  hiss: {
    loop: 0,
    chain: [
      { type: 'highpass', frequency: 1800, Q: 0.6 },
      { type: 'peaking', frequency: 3800, Q: 0.8, gain: 3 },
      { type: 'lowpass', frequency: 8000 },
    ],
    moves: false,
    glide: 0.25,
  },
  wind: {
    loop: 1,
    chain: [{ type: 'bandpass', frequency: 400, Q: 0.8 }],
    moves: true,
    glide: 0.6,
  },
  rig: {
    loop: 1,
    chain: [{ type: 'bandpass', frequency: 1100, Q: 3 }],
    moves: true,
    glide: 0.8,
  },
  surf: {
    loop: 2,
    chain: [
      { type: 'lowpass', frequency: 600, Q: 0.6 },
      { type: 'highpass', frequency: 70 },
    ],
    moves: true,
    glide: 0.35,
  },
  gale: {
    loop: 1,
    chain: [
      { type: 'lowpass', frequency: 400, Q: 0.6 },
      { type: 'peaking', frequency: 300, Q: 0.9, gain: 6 },
      { type: 'highpass', frequency: 70 },
    ],
    moves: true,
    glide: 1.2,
  },
  rain: {
    loop: 2,
    chain: [
      { type: 'bandpass', frequency: 5200, Q: 0.5 },
      { type: 'peaking', frequency: 2400, Q: 1, gain: 3 },
    ],
    moves: false,
    glide: 1.2,
  },
  strain: {
    loop: 2,
    chain: [
      { type: 'bandpass', frequency: 270, Q: 6 },
      { type: 'peaking', frequency: 540, Q: 4, gain: 6 },
    ],
    moves: false,
    glide: 0.6,
  },
};

export const BED_OUT = {
  open: { type: 'lowpass', frequency: 18000, Q: 0.5 },
  tilt: { type: 'highshelf', frequency: 3000, gain: -8 },
  presenceGlide: 0.5,
  openGlide: 0.25,
} as const;

export const NOISE = { seconds: 6 } as const;
