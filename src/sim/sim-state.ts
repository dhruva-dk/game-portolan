import {
  battleOf,
  type Battle,
  type Crew,
  type Shot,
  type Splash,
  type Strike,
} from './battle.ts';
import { DEFAULT_BRAIN, type Brain } from './bot/tuning.ts';
import type { Report } from './bot/hunt.ts';
import type { Vessel } from './collision.ts';
import { createOrders, type Hand } from './crew-orders.ts';
import type { MatchBerths, Waters } from './depths.ts';
import { STEP } from './fixed-step.ts';
import { sunk } from './health.ts';
import { indexed } from './indexed.ts';
import type { lootLayout, LootField, Taken } from './loot.ts';
import type { Sunk } from './match.ts';
import type { ShipPose } from './pose.ts';
import type { Ride } from './ride.ts';
import type { ShipSpec, ShipValues, MatchSetup } from './setup.ts';
import type { NavGrid } from './route.ts';
import type { SpawnPoints } from './spawn.ts';
import { calm, type Storm } from './storm.ts';
import type { Tally } from './tally.ts';
import type { Move, Outcome, Territory } from './territory.ts';
import type { Regained } from './territory-regain.ts';
import type { asked, stored } from './heal-use.ts';
import type { stepBattle } from './battle.ts';
import type { stepFleet } from './collision.ts';
import type { Hull } from '../planet/sea/swell.ts';
import type { Rise } from '../planet/land/planet.ts';
import { hash } from '../math/random.ts';
import { remembered } from '../math/remembered.ts';
import type { Vec3 } from '../math/sphere.ts';

export const PARTS = [
  'command',
  'sail',
  'fight',
  'hold',
  'ride',
  'sink',
] as const;
export type Part = (typeof PARTS)[number];

export interface Course {
  seed: number;
  heals: MatchSetup['heals'] | null;
  storm: (seconds: number) => Storm;
  closed: readonly number[];
}

export interface Sinking extends Sunk {
  time: number;
  at: Vec3;
  heading: Vec3;
}

interface Aboard extends Hand {
  top: number;
  ride: Ride;
  before: ShipPose;
  after: ShipPose;
}

export type Met = ReturnType<typeof stepFleet>;
export type Wants = ReturnType<typeof asked>;
export type Fought = ReturnType<typeof stepBattle>;
export type Kept = ReturnType<typeof stored>;

export interface Happened {
  fought: Fought;
  wants: Wants;
  kept: Kept;
}

export interface SunkNow {
  id: number;
  by: number | null;
  at: Vec3;
  pose: ShipPose;
}

export interface Held {
  held: Outcome | null;
  regained: readonly Regained[];
}
export const UNHELD: Held = { held: null, regained: [] };

export interface Stepped extends Held {
  shots: readonly Shot[];
  strikes: readonly Strike[];
  splashes: readonly Splash[];
  took: readonly Taken[];
}
export const EMPTY_STEP: Stepped = {
  ...UNHELD,
  shots: [],
  strikes: [],
  splashes: [],
  took: [],
};

export interface SimState {
  readonly chart: NavGrid;
  readonly water: SpawnPoints;
  readonly sea: Hull;
  readonly rises: readonly Rise[];
  readonly depth: (p: Vec3) => number;
  course: Course;
  lay: ReturnType<typeof lootLayout> | null;
  specs: readonly ShipSpec[] | null;
  teams: readonly number[] | undefined;
  berthed: MatchBerths | undefined;
  tally: Tally | null;
  loose: boolean;
  fleet: Vessel[];
  readonly aboard: Map<number, Aboard>;
  battle: Battle;
  readonly aims: Map<number, Vec3 | null>;
  readonly from: Map<number, Vec3>;
  readonly born: Map<number, number>;
  lootField: LootField;
  dropped: number;
  gunfire: Report[];
  readonly sinkings: Sinking[];
  readonly struck: Map<number, { by: number; tick: number }>;
  tick: number;
  begun: number;
  quiet: boolean;
  territory: Territory | null;
  readonly sunkNow: SunkNow[];
  happened: Happened | null;
  last: Stepped;
  lap: ((part: Part) => void) | undefined;
  readonly orders: ReturnType<typeof createOrders>;
  readonly brain: Brain;
  readonly crewsById: (crews: readonly Crew[]) => ReadonlyMap<number, Crew>;
  readonly vessels: ReturnType<typeof indexed<Vessel>>;
  alive: number[] | null;
  readonly specOf: Map<number, ShipValues>;
  readonly fits: ShipValues[];
  readonly lost: number[];
  readonly sailing: Vessel[];
  readonly moves: Move[];
  readonly ids: number[];
  readonly blown: Set<number>;
  readonly pooled: { share: (id: number) => number };
}

export function simStateOf(waters: Waters, first: Course): SimState {
  const { chart, water, sea, rises } = waters;
  const depth = remembered(waters.depth);
  const s: SimState = {
    chart,
    water,
    sea,
    rises,
    depth,
    course: first,
    lay: null,
    specs: null,
    teams: undefined,
    berthed: undefined,
    tally: null,
    loose: false,
    fleet: [],
    aboard: new Map(),
    battle: battleOf([], first.seed),
    aims: new Map(),
    from: new Map(),
    born: new Map(),
    lootField: { pieces: [], next: 0 },
    dropped: Infinity,
    gunfire: [],
    sinkings: [],
    struck: new Map(),
    tick: 0,
    begun: 0,
    quiet: false,
    territory: null,
    sunkNow: [],
    happened: null,
    last: EMPTY_STEP,
    lap: undefined,
    orders: createOrders(depth, chart),
    brain: DEFAULT_BRAIN,
    crewsById: indexed<Crew>().of,
    vessels: indexed<Vessel>(),
    alive: null,
    specOf: new Map(),
    fits: [],
    lost: [],
    sailing: [],
    moves: [],
    ids: [],
    blown: new Set(),
    pooled: { share: (id: number) => s.territory?.teamShare(id) ?? 0 },
  };
  return s;
}

export const seedOf = (s: SimState, id: number) => hash(s.course.seed, id);

export const vesselOf = (s: SimState, id: number): Vessel | null =>
  s.vessels.of(s.fleet).get(id) ?? null;

export function valuesOf(s: SimState, id: number): ShipValues {
  const v = s.specOf.get(id);
  if (!v) throw new RangeError(`ship ${id} has no spec`);
  return v;
}

export const timeOf = (s: SimState) => (s.tick - s.begun) * STEP;

export const clockOf = (s: SimState, between: number) =>
  (s.tick - 1 + between) * STEP;

export const stormAt = (s: SimState, seconds: number): Storm =>
  s.quiet ? calm(s.course.storm(0).center) : s.course.storm(seconds);

export function aliveOf(s: SimState): readonly number[] {
  if (s.alive) return s.alive;
  const alive: number[] = [];
  s.alive = alive;
  for (const c of s.battle.crews) if (!sunk(c.health)) alive.push(c.id);
  return alive;
}
