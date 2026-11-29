import type { MatchBerths, Waters } from '../sim/depths.ts';
import {
  blendPose,
  createMooring,
  type Hands,
  type Match,
  STEP,
  type Stepped,
} from '../sim/engine.ts';
import type { GunKind } from '../sim/gun-kinds.ts';
import { PLAYER } from '../sim/match.ts';
import type { ShipPose } from '../sim/pose.ts';
import { type Crew, indexed, wearOf } from '../sim/read.ts';
import type { MatchSetup, ShipValues } from '../sim/setup.ts';
import type { BallDraw, Look, Sea, ShipDraw } from '../render/snapshot.ts';
import type { Hull } from '../planet/sea/swell.ts';
import { hash } from '../math/random.ts';
import { add, scale, type Vec3 } from '../math/sphere.ts';
import type { Livery } from '../livery/livery.ts';
import type { Race } from './status.ts';
import { createDrawing } from './draw-list.ts';
import { held } from './territory-changes.ts';
import { MOORED, cleared, sunkInto, type PlayParts } from './parts.ts';
import { NOTHING_DONE, logged } from './deeds.ts';
import { createStandings } from './standings.ts';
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

export function createState(
  waters: Waters,
  start: { at: Vec3; bearing: number },
  moored: ShipValues,
  race: (setup: MatchSetup, waters: Waters) => Match
) {
  let offset = 0;
  const shifted = (): Waters => ({ ...waters, sea: later(waters.sea, offset) });
  let match: Match = createMooring(shifted(), start, moored);
  const view = () => match.view;
  const byId = indexed<Crew>().of;
  let parts: PlayParts = MOORED;
  let standings: ReturnType<typeof createStandings> | null = null;
  const drawing = createDrawing();

  const clock = (between: number) => offset + view().clock(between);

  const next = (make: (waters: Waters) => Match) => {
    offset = clock(1);
    match = make(shifted());
  };

  const clearedFor = (lobby: boolean) => {
    parts = cleared(parts, lobby);
    const teams = view().teams();
    standings = teams ? createStandings(teams) : null;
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

  const outfitted = (setup: MatchSetup, liveries: readonly Livery[]) => {
    clearedFor(false);
    parts = {
      ...parts,
      dressing: fleetDressed(parts.dressing, setup, liveries, view().vessels()),
    };
  };

  const state = {
    step(hands: Hands): Stepped {
      match.step(hands);
      parts = {
        ...parts,
        teammate: rode(parts.teammate, waters.sea, moored.topSpeed, clock(1)),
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
        crews = byId(v.crews()),
        fleet = v.vessels(),
        fitted = parts.dressing.fitted;
      let n = 0;
      for (let i = 0; i < fleet.length; i++) {
        const { id, ship, shove } = fleet[i],
          a = v.poses(id),
          look = parts.dressing.looks.get(id),
          c = crews.get(id);
        if (!a || !look) continue;
        const d = drawing.slot(n++, id, look, true);
        blendPose(a.before, a.after, between, d.pose);
        add(scale(ship.heading, ship.speed, d.velocity), shove, 1, d.velocity);
        if (c)
          d.gun = drawing.armed(
            d,
            parts.anchored && id === PLAYER && fitted ? fitted : c.gun,
            v.aim(id) ?? ship.heading
          );
        if (c) d.wear = wearOf(c.health);
      }
      n = drawWrecks(parts.wrecks, now, n, (k, id, look) =>
        drawing.slot(k, id, look, false)
      );
      n = drawTeammate(parts.teammate, n, between, (k, id, look) =>
        drawing.slot(k, id, look, true)
      );
      return drawing.ships(n);
    },
    poseOf(id: number, between: number): ShipPose | null {
      const a = view().poses(id);
      if (a) return blendPose(a.before, a.after, between);
      return wreckPose(parts.wrecks, id, clock(between));
    },
    after: (id: number) => view().after(id),
    balls: (between: number): readonly BallDraw[] =>
      drawing.balls(view().balls(), (between - 1) * STEP),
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
        territory,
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
      standings && standings(id, view().standing(), { order: view().order }),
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
    match: () => match,
    start(
      setup: MatchSetup,
      liveries: readonly Livery[],
      berthed?: MatchBerths,
      place?: (m: Match) => void
    ): ShipPose {
      next((w) => race(setup, { ...w, berthed }));
      place?.(match);
      outfitted(setup, liveries);
      return view().after(PLAYER)!;
    },
    startPlaced(
      setup: MatchSetup,
      place: (m: Match, from: { at: Vec3; bearing: number }) => void,
      looks: readonly Look[]
    ): ShipPose {
      next((w) => race(setup, w));
      place(match, start);
      clearedFor(false);
      parts = {
        ...parts,
        dressing: dressed(parts.dressing, PLAYER, ownLook(parts.dressing)),
      };
      looks.forEach(
        (look, i) =>
          (parts = { ...parts, dressing: dressed(parts.dressing, i + 1, look) })
      );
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
      next((w) => createMooring(w, start, moored));
      clearedFor(true);
      parts = {
        ...parts,
        dressing: dressed(parts.dressing, PLAYER, ownLook(parts.dressing)),
      };
      return view().after(PLAYER)!;
    },
    moor(id: number, berth: { at: Vec3; heading: Vec3 } | null) {
      if (!parts.anchored || !berth) {
        parts = { ...parts, teammate: null };
        return;
      }
      parts = {
        ...parts,
        teammate: mateAt(
          id,
          berth,
          ownLook(parts.dressing),
          clock(1),
          waters.sea,
          moored.topSpeed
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

export type PlayState = ReturnType<typeof createState>;
