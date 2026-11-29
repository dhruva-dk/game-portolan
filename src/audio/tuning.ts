import type { GunKind } from '../sim/gun-kinds.ts';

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

export interface Heard {
  takes: number;
  level: number;
  priority: number;
  reach: number;
}

export const REPORTS_HEARD: Record<GunKind, Heard> = {
  cannon: { takes: 3, level: -1, priority: 8, reach: 1400 },
  scatter: { takes: 3, level: -1, priority: 8, reach: 1100 },
  repeater: { takes: 5, level: -7, priority: 7, reach: 900 },
  harpoon: { takes: 2, level: -3, priority: 8, reach: 900 },
  mortar: { takes: 2, level: 0, priority: 8, reach: 1600 },
};

export const HEARD = {
  ready: { takes: 2, level: -12, priority: 6, reach: 0 },
  wind: { takes: 2, level: -10, priority: 6, reach: 160 },
  reload: { takes: 2, level: -13, priority: 5, reach: 0 },
  select: { takes: 2, level: -14, priority: 3, reach: 0 },
  whistle: { takes: 3, level: -12, priority: 6, reach: 60 },
  splash: { takes: 3, level: -8, priority: 4, reach: 700 },
  thud: { takes: 2, level: -9, priority: 4, reach: 700 },
  strike: { takes: 3, level: -5, priority: 6, reach: 900 },
  hurt: { takes: 2, level: -3, priority: 9, reach: 0 },
  ring: { takes: 2, level: -4, priority: 8, reach: 0 },
  shatter: { takes: 1, level: -5, priority: 9, reach: 0 },
  sink: { takes: 2, level: -4, priority: 7, reach: 1400 },
  gust: { takes: 2, level: -7, priority: 6, reach: 0 },
  took: { takes: 2, level: -5, priority: 6, reach: 0 },
  mendHull: { takes: 1, level: -6, priority: 6, reach: 0 },
  claim: { takes: 1, level: -6, priority: 7, reach: 0 },
  closing: { takes: 1, level: -10, priority: 5, reach: 0 },
  thunder: { takes: 1, level: -6, priority: 7, reach: 0 },
  tap: { takes: 2, level: -16, priority: 5, reach: 0 },
  open: { takes: 1, level: -16, priority: 5, reach: 0 },
  close: { takes: 1, level: -12, priority: 5, reach: 0 },
  launch: { takes: 1, level: -7, priority: 9, reach: 0 },
  lost: { takes: 1, level: -6, priority: 9, reach: 0 },
  salute: { takes: 1, level: -5, priority: 9, reach: 0 },
  stamp: { takes: 2, level: -17, priority: 4, reach: 0 },
  row: { takes: 2, level: -19, priority: 4, reach: 0 },
  coin: { takes: 3, level: -22, priority: 4, reach: 0 },
  standing: { takes: 1, level: -20, priority: 4, reach: 0 },
  landed: { takes: 2, level: -15, priority: 4, reach: 0 },
  tossed: { takes: 2, level: -18, priority: 4, reach: 0 },
  slam: { takes: 1, level: -15.5, priority: 4, reach: 0 },
  seal: { takes: 1, level: -17, priority: 4, reach: 0 },
  built: { takes: 1, level: -15, priority: 4, reach: 0 },
  painted: { takes: 1, level: -17, priority: 4, reach: 0 },
  knock: { takes: 2, level: -17.5, priority: 4, reach: 0 },
  unroll: { takes: 2, level: -19, priority: 4, reach: 0 },
  furl: { takes: 2, level: -19, priority: 4, reach: 0 },
  laurel: { takes: 1, level: -18, priority: 4, reach: 0 },
  card: { takes: 2, level: -17, priority: 4, reach: 0 },
  frost: { takes: 1, level: -22, priority: 4, reach: 0 },
  debt: { takes: 1, level: -16.5, priority: 4, reach: 0 },
} as const satisfies Record<string, Heard>;

export type Bus = 'world' | 'own' | 'ui';
