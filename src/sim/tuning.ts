import { STEP } from './fixed-step.ts';
import type { GunKind, Rarity } from './gun-kinds.ts';
import type { DriverStats, MatchSetup } from './setup.ts';

export const HEAL = {
  restores: { common: 0.15, rare: 0.3, epic: 0.5, legendary: 1 },
  found: { common: 0.5, rare: 0.3, epic: 0.15, legendary: 0.05 },
  slots: 3,
  using: 0.6,
  spots: 640,
  cache: {
    count: 8,
    found: { common: 0, rare: 0.5, epic: 0.35, legendary: 0.15 },
  },
} as const satisfies {
  restores: Record<Rarity, number>;
  found: Record<Rarity, number>;
  slots: number;
  using: number;
  spots: number;
  cache: { count: number; found: Record<Rarity, number> };
};

export const GUST_METER = { drain: 1, refill: 0.5, least: 0.3 } as const;

export const SHIELD = { start: 0, most: 100, held: 0.01 } as const;

export const STORM_SCHEDULE = { today: 458, race: 300 } as const;

export const STORM_FACTOR: Readonly<Record<MatchSetup['storm'], number>> = {
  1: 1.3,
  2: 1.15,
  3: 1,
  4: 0.85,
  5: 0.7,
};

export const MATCH_END = { overtime: 180, credit: 8, afloatAt: 4 } as const;

export const HEAL_COUNT: Readonly<Record<MatchSetup['heals'], number>> = {
  1: 0.5,
  2: 0.75,
  3: 1,
  4: 1.25,
  5: 1.5,
};

export const DRIVER = {
  stat: { least: 1, most: 20 },
  want: { base: 0.25, slope: 1.5, over: 20, flip: 21 },
  react: [2.2, 0.3],
  aim: [-0.55, 1],
  helm: [0, 1],
  breakOff: [0.6, 0.15],
  loop: [60, 250],
  setOff: [0, 25],
  notice: [60, 300],
} as const;

export const TRICKS = {
  lead: { stat: 'gunnery', needs: 8 },
  returnFire: { stat: 'lookout', needs: 10 },
  dodge: { stat: 'helm', needs: 12 },
  outrun: { stat: 'stormcraft', needs: 10 },
  loops: { stat: 'territory', needs: 8 },
  healUnderFire: { stat: 'nerve', needs: 12 },
} as const satisfies Record<string, { stat: keyof DriverStats; needs: number }>;

export const RETURN_FIRE = { beyond: 90 } as const;

export const SHIP = {
  drag: 0.5,
  answer: 4.5,
  bite: 0.55,
  fullBite: 0.32,
  steer: 1.2,
  draft: 2.2,
  length: 26,
  beam: 6.5,
  rig: 21.5,
  astern: 0.2,
  aback: 1,
  ahead: 1,
  stopped: 1,
} as const;

export const RAM = {
  least: 7.72,
  damage: 1.994,
  past: 5.517,
  most: 45,
  bear: 0.3,
  bow: 0.5,
  side: 1,
  stern: 0.75,
  stem: 0.87,
  bounce: 0.2,
  grip: 0.2,
  sway: 2,
  gyration: 0.3 * SHIP.length,
  ease: 1.5,
  still: 0.01,
  skin: 0.01,
  rearm: 3,
} as const;

export const GUST = {
  speed: 12.1,
  accel: 26,
  shed: 4.2,
  turn: 1.35,
  spread: 1.6,
  hop: 6.3,
  gravity: 9.8,
} as const;

interface Bore {
  damage: number;
  pellets: number;
  interval: number;
  mag: number;
  reload: number;
  windup: number;
  speed: number;
  carry: number;
  range: number;
  lob: number;
  least: number;
  spread: number;
  splash: number;
  falls: boolean;
  cuts: number;
}

export const RIGGING = 0.5;

export const GUNS: Readonly<Record<GunKind, Bore>> = {
  cannon: {
    damage: 20,
    pellets: 1,
    interval: 0.42,
    mag: 8,
    reload: 1.9,
    windup: 0,
    speed: 154,
    carry: 200,
    range: 200,
    lob: 0,
    least: 0,
    spread: 0.03,
    splash: 0,
    falls: true,
    cuts: 0,
  },
  scatter: {
    damage: 8,
    pellets: 8,
    interval: 1,
    mag: 4,
    reload: 2.3,
    windup: 0,
    speed: 126,
    carry: 110,
    range: 70,
    lob: 0,
    least: 0,
    spread: 0.09,
    splash: 0,
    falls: true,
    cuts: 4,
  },
  repeater: {
    damage: 7,
    pellets: 1,
    interval: 0.1,
    mag: 30,
    reload: 2,
    windup: 0,
    speed: 172,
    carry: 360,
    range: 150,
    lob: 0,
    least: 0,
    spread: 0.05,
    splash: 0,
    falls: true,
    cuts: 0,
  },
  harpoon: {
    damage: 80,
    pellets: 1,
    interval: 1.4,
    mag: 1,
    reload: 2.1,
    windup: 0.75,
    speed: 279,
    carry: 900,
    range: 240,
    lob: 0,
    least: 0,
    spread: 0,
    splash: 0,
    falls: false,
    cuts: 0,
  },
  mortar: {
    damage: 75,
    pellets: 1,
    interval: 1.3,
    mag: 2,
    reload: 2.8,
    windup: 0.6,
    speed: 157,
    carry: 254,
    range: 220,
    lob: Math.PI / 3,
    least: 30,
    spread: 0.02,
    splash: 11,
    falls: false,
    cuts: 0,
  },
};

export const FALLOFF = { hold: 0.6, floor: 0.5, edge: 0.6 } as const;

export const GUN = {
  nearer: 0.5,
  ahead: -1.44,
  up: 2.63,
  freeboard: 4,
  probe: 0.25,
  life: 8,
  beyond: 1000,
} as const;

export const SMOKE = { light: 0.4, heavy: 0.25 } as const;

export const PIECE = {
  second: 0.4,
  within: 0.5,
  reach: 9.5,
  drift: 2.2,
  kick: 3,
  open: 1,
  room: 14,
  ring: 8,
  shore: 240,
} as const;

export const RIDE = {
  heave: { frequency: 2.2, damping: 0.8, carried: true },
  pitch: { frequency: 2, damping: 0.7, carried: true },
  roll: { frequency: 1.6, damping: 0.7, carried: false },
  reach: 0.4 * SHIP.length,
  rail: 0.45 * SHIP.beam,
  shortest: 0.25 * SHIP.length,
  every: Math.round(0.2 / STEP),
  heel: 0.274,
  lean: 2.5,
  knock: 0.045,
} as const;

export const SPAWN = {
  lattice: 32,
  depth: 1.5,
  clear: 45,
  ring: 15,
  round: 16,
  shake: 0.08,
  rounds: 6,
  bearings: 16,
  ahead: 160,
  step: 8,
} as const;

export interface Phase {
  readonly wait: number;
  readonly close: number;
  readonly radius: number;
  readonly damage: number;
}

export const STORM = {
  phases: [
    { wait: 60, close: 70, radius: 800, damage: 0.01 },
    { wait: 45, close: 40, radius: 480, damage: 0.02 },
    { wait: 40, close: 32, radius: 320, damage: 0.03 },
    { wait: 35, close: 26, radius: 220, damage: 0.05 },
    { wait: 25, close: 20, radius: 150, damage: 0.07 },
    { wait: 20, close: 16, radius: 110, damage: 0.09 },
    { wait: 15, close: 14, radius: 75, damage: 0.12 },
  ] satisfies readonly Phase[],
  rise: 0.04,
  every: 10,
  open: 4,
  wander: 0.9,
  tries: 400,
} as const;

export const CLOUD = { base: 58, lowest: 40, out: 50 } as const;

export const TERRITORY = {
  home: 30,
  brush: 5.5,
  ahead: 3,
  grace: 8,
  sweep: 15,
  kept: 8,
} as const;

export const WAKE = {
  spacing: 1.5,
  every: 0.25,
  life: 24,
  most: 64,
  jump: 40,
} as const;

export const ROUTE = {
  n: 128,
  open: 0.3,
  sounding: 2.3,
  offshore: 2,
  hug: 2.5,
  greed: 1.2,
  work: 4000,
  wade: 6,
  far: 12,
  repath: 2,
  moved: 30,
  spread: 6,
  reached: 10,
  ahead: 6,
  step: 6,
  wide: 2,
} as const;

export const EVEN = {
  teams: { least: 2, most: 40 },
  standing: { best: 1, worst: 40 },
} as const;

export const FLEET_SIZE = { least: 2, most: 80 } as const;

export const HURT = { least: 1 } as const;

export const SIGHT_LINE = { far: 600, step: 2 } as const;

export const COLLISION = { passes: 8, slide: 0.25 } as const;

export const CALM = { heart: 0.6, work: 8000 } as const;

export const GROUNDING: {
  readonly warning: number;
  readonly near: number;
  readonly ease: number;
  readonly grind: number;
  readonly hull: readonly (readonly [number, number])[];
  readonly probe: number;
  readonly stem: readonly [number, number];
} = {
  warning: 2,
  near: 0.3,
  ease: 0.6,
  grind: 1.5,
  hull: [
    [0.4 * SHIP.length, 0],
    [0, 0],
    [-0.3 * SHIP.length, 0.3 * SHIP.beam],
    [-0.3 * SHIP.length, -0.3 * SHIP.beam],
    [-0.4 * SHIP.length, 0],
  ],
  probe: 1.5,
  stem: [0.4 * SHIP.length + 3, 0],
};
