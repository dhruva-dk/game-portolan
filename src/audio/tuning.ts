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

export const NOISE = { seconds: 6 } as const;
