import type { Crew } from './battle.ts';
import { stepGust, toggled } from './gust.ts';
import { CUT_RIGGING_SPEED, HEAL } from './tuning.ts';
import { sunk } from './health.ts';
import { begun, stepUse } from './heal-slots.ts';
import type { Rarity } from './gun-kinds.ts';
import {
  heldHeals,
  drifted,
  scatterLoot,
  swept,
  type LootField,
  type Taken,
} from './loot.ts';
import type { Vessel } from './collision.ts';
import type { Helm } from './ship.ts';
import type { Depth } from './grounding.ts';
import { EPSILON } from '../math/scalar.ts';

export interface Ask {
  heal: number | null;
  gust: boolean;
}

export interface Mended {
  ship: number;
  heal: Rarity;
}

export const NOTHING: Ask = { heal: null, gust: false };

export interface Wants {
  crews: Crew[];
  blew: number[];
}

export function asked(
  crews: readonly Crew[],
  asks: ReadonlyMap<number, Ask>
): Wants {
  const blew: number[] = [],
    after: Crew[] = [];
  for (const c of crews) {
    const ask = asks.get(c.id);
    if (!ask || sunk(c.health)) {
      after.push(c);
      continue;
    }
    let crew = c;
    if (ask.heal !== null)
      crew = {
        ...crew,
        hold: begun(crew.hold, ask.heal, crew.health, crew.values.healTime),
      };
    if (ask.gust) {
      const gust = toggled(crew.gust, crew.values.gustCapacity);
      if (gust.on && !crew.gust.on) blew.push(c.id);
      crew = { ...crew, gust };
    }
    after.push(crew);
  }
  return { crews: after, blew };
}

export function crewed(h: Helm, c: Crew | undefined): Helm {
  if (!c) return h;
  const gust = c.gust.on;
  const throttle =
    h.throttle *
    (c.hold.using ? HEAL.using : 1) *
    (c.cut > 0 ? CUT_RIGGING_SPEED : 1);
  return gust || throttle !== h.throttle ? { ...h, throttle, gust } : h;
}

export interface Kept {
  crews: Crew[];
  lootField: LootField;
  took: Taken[];
  mended: Mended[];
}

export function stored(
  crews: readonly Crew[],
  lootField: LootField,
  fleet: readonly Vessel[],
  sunkNow: readonly number[],
  dt: number,
  depth: Depth,
  seed: number
): Kept {
  const f = drifted(lootField, dt, depth);
  const mended: Mended[] = [],
    stepped: Crew[] = [];
  for (const c of crews) {
    if (sunk(c.health)) {
      stepped.push(c);
      continue;
    }
    const u = stepUse(c.hold, c.health, c.values, dt);
    if (u.done) mended.push({ ship: c.id, heal: u.done });
    stepped.push({
      ...c,
      hold: u.hold,
      health: u.health,
      gust: stepGust(c.gust, c.values.gustCapacity, dt),
      cut: c.cut - dt > EPSILON ? c.cut - dt : 0,
    });
  }
  const s = swept(f, stepped, fleet);
  return {
    ...spilled(s.crews, s.lootField, fleet, sunkNow, seed),
    took: s.took,
    mended,
  };
}

export function spilled(
  crews: readonly Crew[],
  lootField: LootField,
  fleet: readonly Vessel[],
  sunkNow: readonly number[],
  seed: number
): { crews: Crew[]; lootField: LootField } {
  let f = lootField;
  for (const id of sunkNow) {
    const c = crews.find((k) => k.id === id),
      v = fleet.find((k) => k.id === id);
    if (!c || !v) continue;
    const heals = heldHeals(c);
    if (heals.length) f = scatterLoot(f, v.ship.at, heals, seed);
  }
  const gone = new Set(sunkNow);
  const emptied = (c: Crew): Crew => ({
    ...c,
    hold: { ...c.hold, items: c.hold.items.map(() => null), using: null },
  });
  return {
    crews: crews.map((c) => (gone.has(c.id) ? emptied(c) : c)),
    lootField: f,
  };
}
