import { marksOf, type Battle, type Crew } from './battle.ts';
import type { Vessel } from './collision.ts';
import { STEP } from './fixed-step.ts';
import { sunk } from './health.ts';
import type { LootField } from './loot.ts';
import { PLAYER } from './match.ts';
import type { ShipPose } from './pose.ts';
import type { Storm } from './storm.ts';
import { finishing, type Standing } from './tally.ts';
import { inside, shareOf, teamShare, type Territory } from './territory.ts';
import {
  aliveOf,
  clockOf,
  stormAt,
  timeOf,
  vesselOf,
  type SunkNow,
  type Happened,
  type SimState,
  type Sinking,
  type Stepped,
} from './match-state.ts';
import type { Vec3 } from '../math/sphere.ts';
import { byIdOf } from './indexed.ts';

export interface Afloat {
  id: number;
  at: Vec3;
  heading: Vec3;
  hull: number;
  shield: number;
  afloat: boolean;
}

const heldShare = (s: SimState, id: number) =>
  s.territory ? shareOf(s.territory, id) : 0;
const teamHeld = (s: SimState, id: number) =>
  s.territory ? teamShare(s.territory, id) : 0;

export const standingOf = (s: SimState): Standing => ({
  seconds: timeOf(s),
  alive: aliveOf(s),
  fleet: s.fleet,
  crews: s.battle.crews,
  sunk: s.sinkings,
  loot: s.lootField.pieces.length,
  share: (id: number) => heldShare(s, id),
  teamShare: (id: number) => teamHeld(s, id),
  shares: () => (s.territory ? inside(s.territory, stormAt(s, timeOf(s))) : []),
});

export interface MatchView {
  time(): number;
  clock(between: number): number;
  storm(between: number): Storm;
  after(id: number): ShipPose | null;
  poses(
    id: number
  ): { readonly before: ShipPose; readonly after: ShipPose } | null;
  aim(id: number): Vec3 | null | undefined;
  balls(): Battle['balls'];
  loot(): LootField;
  born(id: number): number | undefined;
  territory(): Territory | null;
  share(id: number): number;
  sunkNow(): readonly SunkNow[];
  happened(): Happened | null;
  last(): Stepped;
  seed(): number;
  standing(): Standing;
  teamShare(id: number): number;
  order(): number[];
  teams(): readonly number[] | undefined;
  marks(id: number): readonly Vessel[];
  vessels(): readonly Vessel[];
  vessel(id: number): Vessel | null;
  crew(id: number): Crew;
  crews(): readonly Crew[];
  mine(): Vessel | null;
  alive(): readonly number[];
  sinkings(): readonly Sinking[];
  sinking(id: number): Sinking | null;
  ships(): Afloat[];
}

export function viewOf(s: SimState): MatchView {
  const view: MatchView = {
    time: () => timeOf(s),
    clock: (between: number) => clockOf(s, between),
    storm(between: number): Storm {
      return stormAt(s, Math.max(0, clockOf(s, between) - s.begun * STEP));
    },
    after: (id: number): ShipPose | null => s.manned.get(id)?.after ?? null,
    poses: (
      id: number
    ): { readonly before: ShipPose; readonly after: ShipPose } | null =>
      s.manned.get(id) ?? null,
    aim: (id: number): Vec3 | null | undefined => s.aims.get(id),
    balls: (): Battle['balls'] => s.battle.balls,
    loot: (): LootField => s.lootField,
    born: (id: number): number | undefined => s.born.get(id),
    territory: (): Territory | null => s.territory,
    share: (id: number) => heldShare(s, id),
    sunkNow: (): readonly SunkNow[] => s.sunkNow,
    happened: (): Happened | null => s.happened,
    last: (): Stepped => s.last,
    seed: (): number => s.course.seed,
    standing: () => standingOf(s),
    teamShare: (id: number) => teamHeld(s, id),
    order: (): number[] =>
      finishing(aliveOf(s), s.sinkings, (id: number) => teamHeld(s, id)),
    teams: (): readonly number[] | undefined => s.teams,
    marks: (id: number): readonly Vessel[] => marksOf(s.battle, id, s.fleet),
    vessels: (): readonly Vessel[] => s.fleet,
    vessel: (id: number) => vesselOf(s, id),
    crew: (id: number): Crew => byIdOf(s.crewIndex, s.battle.crews).get(id)!,
    crews: (): readonly Crew[] => s.battle.crews,
    mine: () => vesselOf(s, PLAYER),
    alive: (): readonly number[] => aliveOf(s),
    sinkings: (): readonly Sinking[] => s.sinkings,
    sinking: (id: number): Sinking | null => {
      for (const k of s.sinkings) if (k.id === id) return k;
      return null;
    },
    ships: (): Afloat[] =>
      s.battle.crews.map((c) => {
        const at =
          vesselOf(s, c.id)?.ship ?? s.sinkings.find((k) => k.id === c.id)!;
        const { hull, shield } = c.health;
        return {
          id: c.id,
          at: at.at,
          heading: at.heading,
          hull,
          shield,
          afloat: !sunk(c.health),
        };
      }),
  };
  return view;
}
