import type {
  Afloat,
  LootField,
  MatchResult,
  Sinking,
  Stepped,
  Storm,
} from '../sim/engine.ts';
import type { ShipPose } from '../sim/pose.ts';
import type { Crew, Vessel } from '../sim/read.ts';
import type { PlayState } from './matches.ts';
import { raceOf } from './standings.ts';
import type { Race } from './status.ts';

export const time = (p: PlayState): number => p.match.view.time();
export const storm = (p: PlayState, between: number): Storm =>
  p.match.view.storm(between);
export const after = (p: PlayState, id: number): ShipPose | null =>
  p.match.view.after(id);
export const loot = (p: PlayState): LootField => p.match.view.loot();
export const share = (p: PlayState, id: number): number =>
  p.match.view.share(id);
export const teamShare = (p: PlayState, id: number): number =>
  p.match.view.teamShare(id);
export const done = (p: PlayState): boolean => p.match.done;
export const result = (p: PlayState): MatchResult => p.match.result();
export const order = (p: PlayState): number[] => p.match.view.order();
export const teams = (p: PlayState): readonly number[] | undefined =>
  p.match.view.teams();
export const marks = (p: PlayState, id: number): readonly Vessel[] =>
  p.match.view.marks(id);
export const vessels = (p: PlayState): readonly Vessel[] =>
  p.match.view.vessels();
export const vessel = (p: PlayState, id: number): Vessel | null =>
  p.match.view.vessel(id);
export const crew = (p: PlayState, id: number): Crew => p.match.view.crew(id);
export const mine = (p: PlayState): Vessel | null => p.match.view.mine();
export const alive = (p: PlayState): readonly number[] => p.match.view.alive();
export const sinkings = (p: PlayState): readonly Sinking[] =>
  p.match.view.sinkings();
export const sinking = (p: PlayState, id: number): Sinking | null =>
  p.match.view.sinking(id);
export const ships = (p: PlayState): Afloat[] => p.match.view.ships();
export const stepped = (p: PlayState): Stepped => p.match.view.last();

export const race = (p: PlayState, id: number): Race | null =>
  p.standings &&
  raceOf(p.standings, id, p.match.view.standing(), {
    order: p.match.view.order,
  });
