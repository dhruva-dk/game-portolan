import type { Vec3 } from '../math/sphere.ts';

export const ARRIVAL_CAMERA = {
  seconds: 2.8,
  height: 1250,
  fov: 40,
  air: 200,
  onto: 0.6,
} as const;

export type Band = 'hit' | 'rumble';

export const SHAKE_BANDS: Record<
  Band,
  { freq: number; decay: number; pos: Vec3; rot: Vec3 }
> = {
  hit: { freq: 16, decay: 1.8, pos: [0.5, 0.4, 0.3], rot: [2.2, 2.2, 4] },
  rumble: { freq: 4, decay: 0.8, pos: [0.6, 0.5, 0.4], rot: [1.4, 1.6, 3] },
};

interface Kick {
  right?: number;
  up?: number;
  back?: number;
  pitch?: number;
  yaw?: number;
  roll?: number;
  away?: number;
  tilt?: number;
}

export interface Pulse {
  deg: number;
  attack: number;
  hold: number;
  release: number;
}

export interface Answer {
  shake?: number;
  band?: Band;
  kick?: Kick;
  fov?: Pulse;
  falloff?: readonly [number, number];
}

export const CAMERA = {
  fire: { shake: 0.2, kick: { back: 0.5, pitch: 0.9, roll: 0.4 } },
  hit: {
    shake: 0.22,
    fov: { deg: -1.6, attack: 0.035, hold: 0.03, release: 0.22 },
  },
  shieldHit: {
    shake: 0.18,
    fov: { deg: -1.2, attack: 0.035, hold: 0.02, release: 0.2 },
  },
  shieldBreak: {
    shake: 0.42,
    kick: { pitch: 0.7, back: 0.3 },
    fov: { deg: -5, attack: 0.05, hold: 0.08, release: 0.42 },
  },
  shieldLost: {
    shake: 0.5,
    kick: { away: 0.7, tilt: 2.5 },
    fov: { deg: -2.5, attack: 0.04, hold: 0.05, release: 0.35 },
  },
  hurt: { shake: 0.38, kick: { away: 0.55, tilt: 2 } },
  sink: {
    shake: 0.45,
    fov: { deg: -6, attack: 0.08, hold: 0.25, release: 0.6 },
  },
  sunk: {
    shake: 0.6,
    band: 'rumble',
    fov: { deg: -6, attack: 0.1, hold: 0.4, release: 1.2 },
  },
  near: { shake: 0.3, band: 'rumble', falloff: [40, 220] },
  gust: {
    shake: 0.3,
    band: 'rumble',
    kick: { back: 1.4, up: 0.5, pitch: -0.6 },
    fov: { deg: 9, attack: 0.12, hold: 0.35, release: 0.7 },
  },
  repair: { fov: { deg: 1, attack: 0.1, hold: 0.1, release: 0.4 } },
  built: {
    shake: 0.34,
    kick: { back: 0.3, pitch: -0.9, up: -0.2 },
    fov: { deg: -2.6, attack: 0.04, hold: 0.06, release: 0.4 },
  },
  focused: { fov: { deg: -1, attack: 0.08, hold: 0.05, release: 0.35 } },
  painted: {
    kick: { up: 0.25, roll: 0.5 },
    fov: { deg: 1.6, attack: 0.14, hold: 0.12, release: 0.55 },
  },
  pickup: [
    {},
    {},
    { fov: { deg: -1, attack: 0.05, hold: 0.04, release: 0.25 } },
    {
      shake: 0.14,
      band: 'rumble',
      fov: { deg: -2, attack: 0.05, hold: 0.06, release: 0.35 },
    },
    {
      shake: 0.28,
      band: 'rumble',
      fov: { deg: -3.5, attack: 0.06, hold: 0.12, release: 0.5 },
    },
  ],
} as const satisfies Record<string, Answer | readonly Answer[]>;

export const HIT_STOP_PRIORITY = {
  hurt: 0,
  hit: 1,
  break: 2,
  kill: 3,
} as const;

type Priority = keyof typeof HIT_STOP_PRIORITY;

export interface Stop {
  scale: number;
  hold: number;
  release: number;
  priority: Priority;
}

export const HIT_STOPS = {
  hit: { scale: 0.05, hold: 0.045, release: 0.06, priority: 'hit' },
  shieldHit: { scale: 0.1, hold: 0.035, release: 0.05, priority: 'hit' },
  shieldBreak: { scale: 0, hold: 0.11, release: 0.14, priority: 'break' },
  shieldLost: { scale: 0.05, hold: 0.08, release: 0.12, priority: 'break' },
  hurt: { scale: 0.35, hold: 0.04, release: 0.08, priority: 'hurt' },
  sink: { scale: 0.2, hold: 0.32, release: 0.35, priority: 'kill' },
} as const satisfies Record<string, Stop>;

export const LOBBY_CAMERA = {
  quarter: 0.95,
  boom: 30,
  pitch: 0.1,
  height: 7,
  drift: 0.26,
  period: 90,
} as const;

const VIEWPORT = { width: 1180, height: 820 } as const;

export const LOBBY_ORBIT = {
  pitch: [-0.07, 0.42],
  turn: (Math.PI * 1.5) / VIEWPORT.width,
  tilt: 1.2 / VIEWPORT.height,
  back: 0.9,
} as const;

export const LOBBY_FOCI: Readonly<Record<PartType, Readonly<Focus>>> = {
  sails: {
    ahead: 0.5,
    height: 12,
    quarter: 1.25,
    boom: 29,
    pitch: 0.12,
    drift: 0,
  },
  rigging: {
    ahead: 4,
    height: 12,
    quarter: 0.55,
    boom: 24,
    pitch: 0.3,
    drift: 0,
  },
  rudder: {
    ahead: -9,
    height: 1.2,
    quarter: 2.55,
    boom: 13,
    pitch: 0.18,
    drift: 0,
  },
  hull: {
    ahead: 0,
    height: 2,
    quarter: Math.PI / 2,
    boom: 30,
    pitch: 0.06,
    drift: 0,
  },
  keel: {
    ahead: 1,
    height: 0.2,
    quarter: 1.9,
    boom: 16,
    pitch: 0.02,
    drift: 0,
  },
  mounts: {
    ahead: -1.4,
    height: 2.6,
    quarter: 1.2,
    boom: 11,
    pitch: 0.55,
    drift: 0,
  },
  gun: { ahead: 2, height: 2.2, quarter: 2.5, boom: 14, pitch: 0.36, drift: 0 },
};

export const TEAMMATE = {
  id: 1,
  places: [
    [-78, 34],
    [-96, 42],
    [-62, 26],
    [-116, 50],
    [-50, 20],
  ],
  depth: 3,
  reach: 16,
} as const;

export const OPENING = { steps: 72 } as const;

export const SINKING = {
  seconds: 7,
  depth: 34,
  list: 0.55,
  trim: 0.3,
} as const;

export const ENDING_CAMERA = {
  sunk: { back: 30, tilt: 0.32, turn: 0.1, rise: 3.2, beat: 2.6 },
  won: { back: 22, tilt: 0.12, turn: 0.22, rise: 2.4, beat: 2.4 },
} as const;

export const SHAKE = { gentle: 0.75, pulse: 6 } as const;

export const SHAKE_SPRING = { freq: 7, damping: 0.55 } as const;

export const FELT = { most: 1.3, dealt: 0.6, taken: 0.4, points: 40 } as const;

export const CHASE_CAMERA = {
  boom: 60,
  focus: 20,
  shoulder: 14,
  pitch: 0.43,
  highest: -0.12,
  steepest: 1.0,
  turn: 0.0056,
  tilt: 0.0046,
  room: 1.5,
  least: 0.15,
  steps: 0.05,
  in: 6,
  out: 0.8,
  clear: 1.5,
  sight: 8,
  flight: 1.6,
  liftShare: 0.5,
  liftMost: 600,
} as const;

export const HIT_STOP = {
  budget: 0.2,
  window: 1,
  maxHold: 0.6,
  frame: 1 / 60,
} as const;

export const LOBBY_MOTION = { clear: 1.5, focus: 3, frame: 5 } as const;

export const CHART_PREVIEW = { every: 2, dots: 14000 } as const;

export const KEPT_FOR = { deeds: 1, blasts: 5 } as const;

export const STICK = { dead: 0.15 } as const;

export const LOOT_DRAWN = { within: 700, riding: 320 } as const;

export interface Focus {
  ahead: number;
  height: number;
  quarter: number;
  boom: number;
  pitch: number;
  drift: number;
}

export const PARTS = [
  'sails',
  'rigging',
  'rudder',
  'hull',
  'keel',
  'mounts',
  'gun',
] as const;

export type PartType = (typeof PARTS)[number];
