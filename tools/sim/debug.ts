import type { Crew } from '../../src/sim/battle.ts';
import type { Memory } from '../../src/sim/bot/bot.ts';
import type { Sighter } from '../../src/sim/crew-orders.ts';
import { STEP } from '../../src/sim/fixed-step.ts';
import type { Rarity } from '../../src/sim/gun-kinds.ts';
import { sunk } from '../../src/sim/health.ts';
import { scatterLoot, type LootField } from '../../src/sim/loot.ts';
import { PLAYER } from '../../src/sim/match.ts';
import type { Ball } from '../../src/sim/shot.ts';
import { shipAt, type Helm } from '../../src/sim/ship.ts';
import type { Storm } from '../../src/sim/storm.ts';
import { teamsOf } from '../../src/sim/teams.ts';
import { valuesOf, type SimState } from '../../src/sim/sim-state.ts';
import {
  MATCH_RULES,
  cleared,
  launch,
  started,
  statsOf,
} from '../../src/sim/sim-start.ts';
import { bearingAt, type Vec3 } from '../../src/math/sphere.ts';

const HURT = { least: 1 } as const;

export interface Mooring {
  at: Vec3;
  heading: Vec3;
  fixedHelm: Helm | null;
}

export interface Rig {
  storm?: (seconds: number) => Storm;
}

export function placeAtSea(
  s: SimState,
  start: { at: Vec3; bearing: number },
  others: readonly Mooring[]
): void {
  const ids = [PLAYER, ...others.map((_, i) => i + 1)],
    given = s.specs;
  if (!given || given.length < ids.length)
    throw new RangeError(`${ids.length} ships at sea need as many specs`);
  cleared(
    s,
    ids,
    MATCH_RULES,
    (id) => given[id],
    teamsOf(given.slice(0, ids.length))
  );
  s.loose = true;
  launch(
    s,
    PLAYER,
    shipAt(start.at, bearingAt(start.at, start.bearing)),
    null,
    statsOf(given[PLAYER])
  );
  others.forEach((o, i) => {
    const way = (o.fixedHelm?.throttle ?? 0) * valuesOf(s, i + 1).topSpeed;
    launch(
      s,
      i + 1,
      { ...shipAt(o.at, o.heading), speed: way },
      o.fixedHelm,
      statsOf(given[i + 1])
    );
  });
  s.territory?.begin(
    s.fleet.map((v) => v.ship.at),
    s.tick * STEP
  );
}

export function rigged(s: SimState, { storm }: Rig): void {
  s.course = { ...s.course, ...(storm && { storm }) };
  if (s.specs) started(s, s.specs, s.berthed);
}

export function strewn(s: SimState, at: Vec3, heals: readonly Rarity[]): void {
  const n = s.lootField.pieces.length;
  const f = scatterLoot(s.lootField, at, heals, s.course.seed);
  const still = (l: LootField['pieces'][number], i: number): typeof l =>
    i < n ? l : { ...l, way: [0, 0, 0], age: 10 };
  s.lootField = { ...f, pieces: f.pieces.map(still) };
}

export function volleyed(s: SimState, balls: readonly Ball[]): void {
  s.battle = { ...s.battle, balls: [...s.battle.balls, ...balls] };
}

export function hurt(s: SimState, id: number, points: number): void {
  const hurtOne = (c: Crew): Crew =>
    c.id === id && !sunk(c.health)
      ? {
          ...c,
          health: {
            ...c.health,
            hull: Math.max(HURT.least, c.health.hull - points),
          },
        }
      : c;
  s.battle = { ...s.battle, crews: s.battle.crews.map(hurtOne) };
}

export const mindOf = (s: SimState, id: number): Readonly<Memory> | null =>
  s.aboard.get(id)?.mind ?? null;

export function handSights(s: SimState, id: number, sights: Sighter): void {
  const a = s.aboard.get(id);
  if (a?.mind) a.sights = sights;
}
