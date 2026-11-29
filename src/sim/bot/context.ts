import { BOT, type Brain } from './tuning.ts';
import { add, cross, scale, type Vec3 } from '../../math/sphere.ts';
import {
  random,
  GOLDEN_PRIME,
  MURMUR_FIRST,
  MULBERRY_STEP,
} from '../../math/random.ts';
import { STEP } from '../fixed-step.ts';
import { SHIP } from '../tuning.ts';
import type { AimMemory } from './aim.ts';
import type { ShipState } from '../ship.ts';
import type { NavGrid } from '../nav-grid.ts';
import type { Field } from '../distance-field.ts';
import type { Depth } from '../grounding.ts';
import type { Cap, Storm } from '../storm.ts';
import type { Temper } from './temper.ts';
import type { Crew } from '../battle.ts';
import type { Loot } from '../loot.ts';
import type { ClaimMemory } from './claim.ts';
import type { Territory } from '../territory.ts';
import type { ChoiceMemory } from './bot.ts';
import type { MoodMemory } from './fight.ts';
import type { SteerMemory } from './steer.ts';
import type { HuntMemory, Report } from './hunt.ts';
import type { LookMemory } from './perceive.ts';
import type { PathMemory } from './path.ts';
import type { PlaceMemory } from './placing.ts';
import type { SightingsMemory } from './sightings.ts';
import type { SupplyMemory } from './supplies.ts';
import type { RamMemory } from './ram.ts';

export interface Seen {
  id: number;
  ship: ShipState;
  shove?: Vec3;
  hull: number;
  shield: number;
  crew?: Crew;
  team?: number;
}

export interface Own extends Seen {
  crew: Crew;
}

export interface Sea {
  depth: Depth;
  chart?: NavGrid | null;
  storm?: Storm | null;
  loot?: readonly Loot[];
  holdings?: Territory | null;
  gunfire?: readonly Report[];
  calm?: Calm | null;
}

interface Calm {
  readonly cap: Cap;
  readonly field: Field;
  readonly heart: number;
}

export interface Intent {
  goal: Vec3;
  foe: number;
  arrive: 'through' | 'gently';
}

interface Chance {
  rand: number;
}

export interface Memory
  extends Chance,
    ChoiceMemory,
    LookMemory,
    RamMemory,
    PathMemory,
    SteerMemory,
    SupplyMemory,
    ClaimMemory,
    HuntMemory,
    PlaceMemory,
    SightingsMemory,
    MoodMemory,
    AimMemory {}

export interface Ctx {
  own: Own;
  others: readonly Seen[];
  sea: Sea;
  m: Memory;
  b: Brain;
  t: Temper;
  foe: Seen | null;
  foeD: number;
  seed: number;
}

export const rotate = (p: Vec3, t: Vec3, a: number): Vec3 =>
  add(scale(t, Math.cos(a)), cross(p, t), Math.sin(a));
export const velocity = (o: Seen): Vec3 =>
  add(scale(o.ship.heading, o.ship.speed), o.shove ?? [0, 0, 0]);

export const unitHash = (a: number, b: number) =>
  random((Math.imul(a, GOLDEN_PRIME) ^ Math.imul(b, MURMUR_FIRST)) >>> 0)();
export const roll = (m: Memory) => {
  const r = random(m.rand)();
  m.rand = (m.rand + MULBERRY_STEP) >>> 0;
  return r;
};
export const between = (m: Memory, lo: number, hi: number) =>
  lo + (hi - lo) * roll(m);

export const open = (c: Ctx, p: Vec3) =>
  c.sea.depth(p) >= SHIP.draft + BOT.open;

export const aggroOf = (c: Ctx) =>
  Math.min(1, Math.max(0, c.t.aggro + c.m.heat));

export const mate = (c: Ctx, o: Seen) =>
  c.own.team !== undefined && o.team === c.own.team;

export const inSight = (c: Ctx) =>
  c.m.foe >= 0 && c.m.clock - c.m.seen < (BOT.every - 0.5) * STEP;
