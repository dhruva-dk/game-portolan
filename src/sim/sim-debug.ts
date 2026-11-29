import { HURT } from './tuning.ts';
import type { Crew } from './battle.ts';
import type { Memory } from './bot/bot.ts';
import type { Sighter } from './crew-orders.ts';
import { STEP } from './fixed-step.ts';
import type { Rarity } from './gun-kinds.ts';
import { sunk } from './health.ts';
import { spilled } from './heal-use.ts';
import { scatterLoot, type LootField } from './loot.ts';
import { PLAYER } from './match.ts';
import type { Ball } from './shot.ts';
import { shipAt, type Helm } from './ship.ts';
import type { Storm } from './storm.ts';
import { teamsOf } from './teams.ts';
import { valuesOf, type Part, type SimState } from './sim-state.ts';
import { MATCH_RULES, cleared, launch, started, statsOf } from './sim-start.ts';
import { sinkShip } from './step/sink.ts';
import { bearingAt, type Vec3 } from '../math/sphere.ts';

export interface Mooring {
  at: Vec3;
  heading: Vec3;
  fixedHelm: Helm | null;
}

export interface Rig {
  storm?: (seconds: number) => Storm;
}

export interface Debug {
  atSea(start: { at: Vec3; bearing: number }, others: readonly Mooring[]): void;
  rig(rig: Rig): void;
  strew(at: Vec3, heals: readonly Rarity[]): void;
  sink(id: number, by: number | null): void;
  volley(balls: readonly Ball[]): void;
  hurt(id: number, points: number): void;
  mindOf(id: number): Readonly<Memory> | null;
  standIn(id: number, sights: Sighter): void;
  lap(on: ((part: Part) => void) | undefined): void;
}

function atSea(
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

function rigged(s: SimState, { storm }: Rig): void {
  s.course = { ...s.course, ...(storm && { storm }) };
  if (s.specs) started(s, s.specs, s.berthed);
}

function strewn(s: SimState, at: Vec3, heals: readonly Rarity[]): void {
  const n = s.lootField.pieces.length;
  const f = scatterLoot(s.lootField, at, heals, s.course.seed);
  const still = (l: LootField['pieces'][number], i: number): typeof l =>
    i < n ? l : { ...l, way: [0, 0, 0], age: 10 };
  s.lootField = { ...f, pieces: f.pieces.map(still) };
}

function sunkBy(s: SimState, id: number, by: number | null): void {
  if (!s.aboard.has(id)) return;
  s.sunkNow.length = 0;
  const before = s.lootField.next,
    k = spilled(s.battle.crews, s.lootField, s.fleet, [id], s.course.seed);
  for (let n = before; n < k.lootField.next; n++) s.born.set(n, s.tick * STEP);
  s.lootField = k.lootField;
  const gone = (c: Crew): Crew =>
    c.id === id ? { ...c, health: { ...c.health, hull: 0, shield: 0 } } : c;
  s.battle = { ...s.battle, crews: k.crews.map(gone) };
  const held = s.battle.crews.find((c) => c.id === by);
  sinkShip(s, {
    id,
    by,
    cause: by === null ? 'storm' : 'shot',
    gun: held ? held.gun.kind : null,
  });
}

function volleyed(s: SimState, balls: readonly Ball[]): void {
  s.battle = { ...s.battle, balls: [...s.battle.balls, ...balls] };
}

function hurt(s: SimState, id: number, points: number): void {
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

export const debugFor = (s: SimState): Debug => ({
  atSea: (start, others) => atSea(s, start, others),
  rig: (rig) => rigged(s, rig),
  strew: (at, heals) => strewn(s, at, heals),
  sink: (id, by) => sunkBy(s, id, by),
  volley: (balls) => volleyed(s, balls),
  hurt: (id, points) => hurt(s, id, points),
  mindOf: (id) => s.aboard.get(id)?.mind ?? null,
  standIn: (id, sights) => {
    const a = s.aboard.get(id);
    if (a?.mind) a.sights = sights;
  },
  lap: (on) => {
    s.lap = on;
  },
});
