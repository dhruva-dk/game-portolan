import type { MatchSpawns, Waters } from '../sim/depths.ts';
import { createIdleMatch, type Hands, type Match } from '../sim/engine.ts';
import { PLAYER } from '../sim/match.ts';
import { indexed, type Crew, type Indexed } from '../sim/read.ts';
import type { MatchSetup, ShipValues } from '../sim/setup.ts';
import type { Look } from '../render/snapshot.ts';
import { hash } from '../math/random.ts';
import type { Vec3 } from '../math/sphere.ts';
import { drawListOf, type DrawList } from './draw-list.ts';
import { idleParts, cleared, sunkInto, type PlayParts } from './parts.ts';
import { NOTHING_DONE, logged } from './deeds.ts';
import { standingsOf, type Standings } from './standings.ts';
import { settled } from './wrecks.ts';
import { rode } from './teammate.ts';
import { dressed, fleetDressed, ownLook } from './dressing.ts';
import { clock, shifted } from './match-clock.ts';

export interface PlayState {
  readonly waters: Waters;
  readonly idle: ShipValues;
  readonly race: (setup: MatchSetup, waters: Waters) => Match;
  readonly offset: number;
  readonly match: Match;
  readonly parts: PlayParts;
  readonly standings: Standings | null;
  readonly crewIndex: Indexed<Crew>;
  readonly drawing: DrawList;
}

export const playStateOf = (
  waters: Waters,
  start: { at: Vec3; bearing: number },
  idle: ShipValues,
  race: (setup: MatchSetup, waters: Waters) => Match
): PlayState => {
  const offset = 0;
  return {
    waters,
    idle,
    race,
    offset,
    match: createIdleMatch(shifted(waters, offset), start, idle),
    parts: idleParts(),
    standings: null,
    crewIndex: indexed<Crew>(),
    drawing: drawListOf(),
  };
};

function next(
  p: PlayState,
  make: (waters: Waters) => Match,
  lobby: boolean
): PlayState {
  const offset = clock(p, 1),
    match = make(shifted(p.waters, offset)),
    teams = match.view.teams();
  return {
    ...p,
    offset,
    match,
    parts: cleared(p.parts, lobby),
    standings: teams ? standingsOf(teams) : null,
  };
}

function markSunk(p: PlayState, parts: PlayParts): PlayParts {
  const v = p.match.view;
  for (const sunk of v.sunkNow())
    parts = sunkInto(
      parts,
      sunk,
      clock(p, 1),
      hash(v.seed(), sunk.id) & 1 ? 1 : -1
    );
  return parts;
}

export function stepInPlace(p: PlayState, hands: Hands): PlayState {
  p.match.step(hands);
  const v = p.match.view;
  let parts: PlayParts = {
    ...p.parts,
    teammate: rode(
      p.parts.teammate,
      p.waters.sea,
      p.idle.topSpeed,
      clock(p, 1)
    ),
  };
  parts = markSunk(p, parts);
  parts = { ...parts, wrecks: settled(parts.wrecks, clock(p, 0)) };
  const last = v.happened();
  if (last)
    parts = {
      ...parts,
      log: logged(
        parts.log,
        PLAYER,
        last.fought,
        last.wants,
        last.kept,
        v.mine()?.ship.at ?? null,
        clock(p, 1)
      ),
    };
  return { ...p, parts };
}

export function sinkInPlace(
  p: PlayState,
  id: number,
  by: number | null
): PlayState {
  if (!p.match.view.poses(id)) return p;
  p.match.sink(id, by);
  const parts = markSunk(p, p.parts);
  return {
    ...p,
    parts: {
      ...parts,
      log: logged(
        parts.log,
        PLAYER,
        NOTHING_DONE,
        NOTHING_DONE,
        NOTHING_DONE,
        null,
        clock(p, 1)
      ),
    },
  };
}

export function raceBegun(
  p: PlayState,
  setup: MatchSetup,
  look: (id: number) => Look,
  dealt?: MatchSpawns
): PlayState {
  const n = next(p, (w) => p.race(setup, { ...w, dealt }), false);
  return {
    ...n,
    parts: {
      ...n.parts,
      dressing: fleetDressed(n.parts.dressing, look, n.match.view.vessels()),
    },
  };
}

export function anchorDropped(
  p: PlayState,
  start: { at: Vec3; bearing: number }
): PlayState {
  const n = next(p, (w) => createIdleMatch(w, start, p.idle), true);
  return {
    ...n,
    parts: {
      ...n.parts,
      dressing: dressed(n.parts.dressing, PLAYER, ownLook(n.parts.dressing)),
    },
  };
}
