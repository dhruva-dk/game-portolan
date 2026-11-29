import type { GunKind, Rarity } from '../sim/gun-kinds.ts';
import { GUST_METER, HEAL } from '../sim/tuning.ts';
import type { Vec3 } from '../math/sphere.ts';
import type { Moment } from './deed.ts';

export interface Status {
  at: Vec3;
  heading: Vec3;
  facing: Vec3;
  arriving: number;
  top: number;
  hull: number;
  hullMax: number;
  shield: number;
  shieldMax: number;
  refilling: boolean;
  gun: {
    kind: GunKind;
    rounds: number;
    ready: number;
    charge: number | null;
    locked: boolean;
  } | null;
  afloat: number;
  sea: number;
  sunk: boolean;
  storm: number;
  closing: boolean;
  final: boolean;
  eye: { center: Vec3; radius: number };
  next: { center: Vec3; radius: number } | null;
  outside: number;
  cut: boolean;
  crate: { x: number; y: number } | null;
  reticle: {
    fall: { x: number; y: number } | null;
    reach: boolean;
    spread: number;
    lob: boolean;
  } | null;
  moments: readonly Moment[];
  race: Race | null;
}

export interface Race {
  team: number;
  place: number;
  of: number;
  mates: readonly Mate[];
}

export interface Mate {
  id: number;
  hull: number;
  hullMax: number;
  shield: number;
  shieldMax: number;
  place: number;
}

export const PLAYER_SHIP = 0;

export type { GunKind } from '../sim/gun-kinds.ts';
export const HEAL_SLOTS = HEAL.slots;
export const GUST_NOTCH = GUST_METER.least;

const SCREENS = [
  'lobby',
  'settings',
  'match',
  'sinking',
  'sunk',
  'spectate',
] as const;
export type Screen = (typeof SCREENS)[number];

export interface Kit {
  heals: readonly (Rarity | null)[];
  using: { slot: number; done: number } | null;
  gust: number;
  blowing: boolean;
}

export interface Spoken {
  bubble: string | null;
}

export interface End {
  how: 'won' | 'shot' | 'ram' | 'storm';
  gun: GunKind | null;
  place: number;
  of: number;
  share: number;
  afloat: number;
  settled: boolean;
  over: boolean;
}
