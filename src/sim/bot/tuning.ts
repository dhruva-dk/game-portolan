import type { Widen } from '../widen.ts';
import { SHIP } from '../tuning.ts';
import type { GunKind } from '../gun-kinds.ts';

export const BOT = { every: 6, open: 0.3 } as const;

const CHOICE = {
  storm: 6,
  heal: 3.5,
  flee: 3.3,
  fight: 2.6,
  hunt: 2,
  loot: 1.8,
  claim: 1.5,
  roam: 1,
} as const satisfies Record<Mode, number>;

const CLAIMING = {
  depth: [30, 90] as const,
  probe: 5,
  edgeMost: 200,
  inside: 10,
  room: 3,
  arrive: 14,
  rest: [4, 16] as const,
  danger: 110,
  clear: 160,
  out: 0.75,
  setOut: 0.45,
  round: 22,
  past: 10,
} as const;

export const FIGHTING = {
  grudge: 5,
  roused: 0.4,
  cool: 3,
  fresh: 3,
  crowd: 150,
  crowding: 0.25,
  beaten: 0.25,
  will: 0.35,
  willWidth: 0.1,
  closeFrom: 50,
  closeAt: 35,
  letGo: 90,
  run: 120,
  cover: 180,
  rings: 3,
  wide: Math.PI / 3,
  gain: 0.6,
  restraint: [0.5, 0.5, 0.45, 0.35, 0.25, 0.1, 0, 0] as const,
  lastFew: 3,
  more: 0.4,
  shotFresh: 5,
  breaking: [0.08, 0.04] as const,
  won: 0.2,
  hurt: 0.45,
  settle: 45,
  band: 0.5,
} as const;

export const AIM = {
  error: 0.2,
  wander: [0.6, 1.4] as const,
  unsteady: 6,
  shake: {
    cannon: 1,
    scatter: 1 / 3,
    repeater: 1,
    harpoon: 1,
    mortar: 1,
  } satisfies Record<GunKind, number>,
  aloft: 20,
} as const;

const GUNNERY = {
  pref: {
    cannon: 95,
    scatter: 35,
    repeater: 70,
    harpoon: 170,
    mortar: 140,
  } satisfies Record<GunKind, number>,
  inside: 0.6,
  out: 1.2,
  swing: 0.5,
  rush: {
    cannon: 0,
    scatter: 0,
    repeater: 0,
    harpoon: 0,
    mortar: 0,
  } satisfies Record<GunKind, number>,
  weave: [4, 9] as const,
  reach: {
    cannon: 0.95,
    scatter: 0.95,
    repeater: 0.95,
    harpoon: 0.95,
    mortar: 0.95,
  } satisfies Record<GunKind, number>,
  burst: [1.5, 4] as const,
  pause: [0.8, 2.2] as const,
  pauses: {
    cannon: true,
    scatter: false,
    repeater: true,
    harpoon: true,
    mortar: true,
  } satisfies Record<GunKind, boolean>,
} as const;

const STEERING = {
  feel: 14,
  feelSide: 16,
  side: 0.6,
  firm: 0.9,
  hard: 1.2,
  avoid: 0.8,
  crawl: 0.93,
  bow: 4,
  wade: 1,
  sound: 14,
  stuck: 2.5,
  full: 2.4,
  rate: 0.56,
  least: 1,
  most: 4.5,
  slack: 0.6,
  slow: 0.6,
  budge: 1.5,
  swing: 0.15,
  pivot: 0.5,
  patience: 8,
  tighten: 0.8,
  leastWay: 0.35,
  cramp: Math.PI / 2,
  gently: 0.55,
  near: 25,
  threat: 90,
  aimed: 0.6,
  closing: 0.8,
  warn: 5,
  miss: 0.75 * SHIP.length,
} as const;

export const HEARD_FOR = 6;

const HUNTING = {
  earshot: 500,
  far: 450,
  near: 150,
  weak: 70,
  whole: 140,
  keep: 20,
  arrive: 45,
  rest: 15,
  edge: 20,
} as const;

const SIGHTINGS = {
  fade: 60,
  most: 8,
  wounded: 0.5,
  prey: 350,
  shun: 150,
} as const;

const PERCEPTION = {
  sightMax: 240,
  forget: 4,
  sightLine: 2.5,
  sightStep: 20,
  nearer: 0.5,
} as const;

const PLACING = {
  looks: 12,
  each: 2,
  keep: 1.2,
  round: 50,
  deep: 1,
  near: 0.6,
  open: 0.2,
  shun: 1,
  early: 30,
} as const;

export const SUPPLIES = {
  least: 0.04,
  edge: 10,
  room: 2,
  clear: 60,
  take: 9,
  far: 120,
  ceded: 0.7,
  patience: 30,
} as const;

export const ROAMING = {
  roam: 9,
  arrive: 20,
  near: 60,
  far: 160,
  drift: 600,
  drawn: 0.4,
  home: 50,
} as const;

const STORMING = {
  ease: [0.55, 0.3] as const,
  inNext: 0.5,
  nearEdge: 0.4,
  inward: 0.6,
  shore: 136,
  ring: 6.8,
  deeper: 0.5,
  ahead: 40,
  most: 40,
} as const;

const RAMMING = { recoil: 3 } as const;

export const AGGRO = { base: 0.6, gain: 0.4 } as const;

export const FIGHT_URGE = {
  edge: 0.1,
  edgeBySkill: 0.5,
  closeByRestraint: 50,
  letGoInside: 10,
  letGoBeyond: 15,
  fightingOff: [0, 0.35] as const,
  passingOff: [-0.45, -0.15] as const,
} as const;

export const LOSING = { far: 160, near: 130 } as const;

export const EVADING = { far: 140, helm: 0.3, helmGain: 0.7 } as const;

export const MENDING = {
  bySkill: 20,
  band: 8,
  clear: [55, 90] as const,
} as const;

export const LOOT_URGE = {
  worth: 0.5,
  falloff: 60,
  kept: 0.1,
  ease: [0.05, 0.3] as const,
} as const;

export const ROAM_URGE = 0.15;

export const AIMING = {
  weaveByGunnery: 0.6,
  missBySkill: 0.85,
  settle: 2,
} as const;

export const STEER = {
  soundFrom: 2,
  soundEvery: 3,
  endWeight: 0.25,
  mostTurn: 3,
  leastSine: 0.05,
  bowAt: 0.4,
  dodgeAhead: 0.5,
  dodgeHelm: 0.2,
  dodgeHelmGain: 0.75,
  backFor: 2.2,
} as const;

export const CLAIM_PLAN = {
  greed: 0.6,
  circling: [0.6, 1.1, 1.7, -0.6, -1.1, -1.7, 2.4, -2.4, Math.PI],
} as const;

export const BASE_TEMPER = {
  fight: 3.3 / 6,
  margin: 175 / 6,
  standoff: 1,
  loot: 3.35 / 6,
  mend: 60,
  claim: 3.45 / 6,
  skill: 3.65 / 6,
  aggro: 0.6,
} as const;

export const UTILITY = {
  momentum: { fresh: 1.45, held: 1.12, settle: 3 },
  band: 0.22,
} as const;

export interface Brain {
  readonly choice: Widen<typeof CHOICE>;
  readonly perception: Widen<typeof PERCEPTION>;
  readonly fighting: Widen<typeof FIGHTING>;
  readonly roaming: Widen<typeof ROAMING>;
  readonly storming: Widen<typeof STORMING>;
  readonly ramming: Widen<typeof RAMMING>;
  readonly steering: Widen<typeof STEERING>;
  readonly supplies: Widen<typeof SUPPLIES>;
  readonly claiming: Widen<typeof CLAIMING>;
  readonly hunting: Widen<typeof HUNTING>;
  readonly gunnery: Widen<typeof GUNNERY>;
  readonly placing: Widen<typeof PLACING>;
  readonly sightings: Widen<typeof SIGHTINGS>;
}

export const DEFAULT_BRAIN: Brain = {
  choice: CHOICE,
  perception: PERCEPTION,
  fighting: FIGHTING,
  roaming: ROAMING,
  storming: STORMING,
  ramming: RAMMING,
  steering: STEERING,
  supplies: SUPPLIES,
  claiming: CLAIMING,
  hunting: HUNTING,
  gunnery: GUNNERY,
  placing: PLACING,
  sightings: SIGHTINGS,
};

export type Mode =
  | 'roam'
  | 'fight'
  | 'flee'
  | 'storm'
  | 'heal'
  | 'loot'
  | 'claim'
  | 'hunt';
