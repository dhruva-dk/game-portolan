import type { MatchSpawns, Waters } from '../sim/depths.ts';
import {
  blendPose,
  createIdleMatch,
  type Afloat,
  type Hands,
  type LootField,
  type Match,
  type MatchResult,
  type Sinking,
  STEP,
  type Stepped,
  type Storm,
} from '../sim/engine.ts';
import type { GunKind } from '../sim/gun-kinds.ts';
import { PLAYER } from '../sim/match.ts';
import type { ShipPose } from '../sim/pose.ts';
import {
  byIdOf,
  changesOf,
  type Crew,
  indexed,
  lastChange,
  type Vessel,
  wearOf,
} from '../sim/read.ts';
import type { MatchSetup, ShipValues } from '../sim/setup.ts';
import type {
  BallDraw,
  Blast,
  Look,
  Sea,
  ShipDraw,
} from '../render/snapshot.ts';
import type { Hull } from '../planet/sea/swell.ts';
import { hash } from '../math/random.ts';
import { add, scale, type Vec3 } from '../math/sphere.ts';
import type { Livery } from '../livery/livery.ts';
import type { Deed } from './deed.ts';
import type { Race } from './status.ts';
import {
  armedWith,
  ballsDrawn,
  drawListOf,
  shipsDrawn,
  slotOf,
} from './draw-list.ts';
import { held } from './territory-changes.ts';
import { idleParts, cleared, sunkInto, type PlayParts } from './parts.ts';
import { NOTHING_DONE, logged } from './deeds.ts';
import { raceOf, standingsOf, type Standings } from './standings.ts';
import { drawWrecks, settled, wreckPose } from './wrecks.ts';
import { drawTeammate, mateAt, redressed, rode } from './teammate.ts';
import {
  armed,
  dressed,
  fleetDressed,
  ownLook,
  repainted,
  wearing,
} from './dressing.ts';

const later =
  (sea: Hull, by: number): Hull =>
  (at, heading, reach, rail, time) =>
    sea(at, heading, reach, rail, time + by);

export interface PlayState {
  step(hands: Hands): Stepped;
  time(): number;
  clock(between: number): number;
  storm(between: number): Storm;
  drawn(between: number): readonly ShipDraw[];
  poseOf(id: number, between: number): ShipPose | null;
  after(id: number): ShipPose | null;
  balls(between: number): readonly BallDraw[];
  blasts(): readonly Blast[];
  loot(): LootField;
  born(id: number): number | undefined;
  deeds(): readonly Deed[];
  sea(between?: number): Sea | undefined;
  share(id: number): number;
  teamShare(id: number): number;
  done(): boolean;
  result(): MatchResult;
  race(id: number): Race | null;
  order(): number[];
  teams(): readonly number[] | undefined;
  marks(id: number): readonly Vessel[];
  vessels(): readonly Vessel[];
  vessel(id: number): Vessel | null;
  crew(id: number): Crew;
  mine(): Vessel | null;
  alive(): readonly number[];
  sinkings(): readonly Sinking[];
  sinking(id: number): Sinking | null;
  ships(): Afloat[];
  start(
    setup: MatchSetup,
    look: (id: number) => Look,
    dealt?: MatchSpawns
  ): ShipPose;
  sink(id: number, by: number | null): void;
  anchor(start: { at: Vec3; bearing: number }): ShipPose;
  placeMate(id: number, place: { at: Vec3; heading: Vec3 } | null): void;
  wear(l: Livery): Livery;
  worn(): Livery;
  anchored(): boolean;
  arm(kind: GunKind | null): void;
  paint(look: Look): void;
}

export function createState(
  waters: Waters,
  start: { at: Vec3; bearing: number },
  idle: ShipValues,
  race: (setup: MatchSetup, waters: Waters) => Match
): PlayState {
  let offset = 0;
  const shifted = (): Waters => ({ ...waters, sea: later(waters.sea, offset) });
  let match: Match = createIdleMatch(shifted(), start, idle);
  const view = () => match.view;
  const crewIndex = indexed<Crew>();
  let parts: PlayParts = idleParts();
  let standings: Standings | null = null;
  const drawing = drawListOf();

  const clock = (between: number) => offset + view().clock(between);

  const next = (make: (waters: Waters) => Match) => {
    offset = clock(1);
    match = make(shifted());
  };

  const clearedFor = (lobby: boolean) => {
    parts = cleared(parts, lobby);
    const teams = view().teams();
    standings = teams ? standingsOf(teams) : null;
  };

  const markSunk = () => {
    for (const sunk of view().sunkNow())
      parts = sunkInto(
        parts,
        sunk,
        clock(1),
        hash(view().seed(), sunk.id) & 1 ? 1 : -1
      );
  };

  const outfitted = (look: (id: number) => Look) => {
    clearedFor(false);
    parts = {
      ...parts,
      dressing: fleetDressed(parts.dressing, look, view().vessels()),
    };
  };

  const state: PlayState = {
    step(hands: Hands): Stepped {
      match.step(hands);
      parts = {
        ...parts,
        teammate: rode(parts.teammate, waters.sea, idle.topSpeed, clock(1)),
      };
      const v = view();
      markSunk();
      parts = { ...parts, wrecks: settled(parts.wrecks, clock(0)) };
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
            clock(1)
          ),
        };
      return v.last();
    },

    time: () => view().time(),
    clock,
    storm: (between: number) => view().storm(between),
    drawn(between: number): readonly ShipDraw[] {
      const v = view(),
        now = clock(between),
        crews = byIdOf(crewIndex, v.crews()),
        fleet = v.vessels(),
        fitted = parts.dressing.fitted;
      let n = 0;
      for (let i = 0; i < fleet.length; i++) {
        const { id, ship, shove } = fleet[i],
          a = v.poses(id),
          look = parts.dressing.looks.get(id),
          c = crews.get(id);
        if (!a || !look) continue;
        const d = slotOf(drawing, n++, id, look, true);
        blendPose(a.before, a.after, between, d.pose);
        add(scale(ship.heading, ship.speed, d.velocity), shove, 1, d.velocity);
        if (c)
          d.gun = armedWith(
            d,
            parts.anchored && id === PLAYER && fitted ? fitted : c.gun,
            v.aim(id) ?? ship.heading
          );
        if (c) d.wear = wearOf(c.health);
      }
      n = drawWrecks(parts.wrecks, now, n, (k, id, look) =>
        slotOf(drawing, k, id, look, false)
      );
      n = drawTeammate(parts.teammate, n, between, (k, id, look) =>
        slotOf(drawing, k, id, look, true)
      );
      return shipsDrawn(drawing, n);
    },
    poseOf(id: number, between: number): ShipPose | null {
      const a = view().poses(id);
      if (a) return blendPose(a.before, a.after, between);
      return wreckPose(parts.wrecks, id, clock(between));
    },
    after: (id: number) => view().after(id),
    balls: (between: number): readonly BallDraw[] =>
      ballsDrawn(drawing, view().balls(), (between - 1) * STEP),
    blasts: () => parts.log.blasts,
    loot: () => view().loot(),
    born: (id: number): number | undefined => {
      const t = view().born(id);
      return t === undefined ? undefined : t + offset;
    },
    deeds: () => parts.log.deeds,
    sea: (_between = 1): Sea | undefined => {
      const territory = view().territory();
      if (!territory) return undefined;
      const kept = held(
        parts.territorial,
        {
          owner: territory.owner,
          ships: territory.ships,
          changes: changesOf(territory),
          last: lastChange(territory),
        },
        parts.generation,
        parts.dressing.colors,
        offset
      );
      if (kept !== parts.territorial) parts = { ...parts, territorial: kept };
      return kept.sea;
    },
    share: (id: number) => view().share(id),
    teamShare: (id: number) => view().teamShare(id),

    done: () => match.done,
    result: () => match.result(),
    race: (id: number): Race | null =>
      standings &&
      raceOf(standings, id, view().standing(), { order: view().order }),
    order: () => view().order(),
    teams: () => view().teams(),
    marks: (id: number) => view().marks(id),

    vessels: () => view().vessels(),
    vessel: (id: number) => view().vessel(id),
    crew: (id: number) => view().crew(id),
    mine: () => view().mine(),
    alive: () => view().alive(),
    sinkings: () => view().sinkings(),
    sinking: (id: number) => view().sinking(id),
    ships: () => view().ships(),
    start(
      setup: MatchSetup,
      look: (id: number) => Look,
      dealt?: MatchSpawns
    ): ShipPose {
      next((w) => race(setup, { ...w, dealt }));
      outfitted(look);
      return view().after(PLAYER)!;
    },
    sink(id: number, by: number | null) {
      if (!view().poses(id)) return;
      match.sink(id, by);
      markSunk();
      parts = {
        ...parts,
        log: logged(
          parts.log,
          PLAYER,
          NOTHING_DONE,
          NOTHING_DONE,
          NOTHING_DONE,
          null,
          clock(1)
        ),
      };
    },
    anchor(start: { at: Vec3; bearing: number }): ShipPose {
      next((w) => createIdleMatch(w, start, idle));
      clearedFor(true);
      parts = {
        ...parts,
        dressing: dressed(parts.dressing, PLAYER, ownLook(parts.dressing)),
      };
      return view().after(PLAYER)!;
    },
    placeMate(id: number, place: { at: Vec3; heading: Vec3 } | null) {
      if (!parts.anchored || !place) {
        parts = { ...parts, teammate: null };
        return;
      }
      parts = {
        ...parts,
        teammate: mateAt(
          id,
          place,
          ownLook(parts.dressing),
          clock(1),
          waters.sea,
          idle.topSpeed
        ),
      };
    },
    wear(l: Livery): Livery {
      parts = { ...parts, dressing: wearing(parts.dressing, l) };
      if (parts.anchored && view().poses(PLAYER))
        parts = {
          ...parts,
          dressing: repainted(parts.dressing, PLAYER, ownLook(parts.dressing)),
        };
      parts = {
        ...parts,
        teammate: redressed(parts.teammate, ownLook(parts.dressing)),
      };
      return parts.dressing.livery;
    },
    worn: () => parts.dressing.livery,
    anchored: () => parts.anchored,
    arm(kind: GunKind | null) {
      parts = { ...parts, dressing: armed(parts.dressing, kind) };
    },
    paint(look: Look) {
      if (parts.anchored && view().poses(PLAYER))
        parts = { ...parts, dressing: repainted(parts.dressing, PLAYER, look) };
      parts = { ...parts, teammate: redressed(parts.teammate, look) };
    },
  };
  return state;
}
