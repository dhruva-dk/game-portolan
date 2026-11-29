import { battleOf, crewOf } from './battle.ts';
import { botAt, freshMemory } from './bot/bot.ts';
import { driver } from './bot/driver.ts';
import { afloat } from './collision.ts';
import { STEP } from './fixed-step.ts';
import { lootLayout } from './loot.ts';
import { PLAYER } from './match.ts';
import { pose, settled } from './ride.ts';
import type { DriverStats, ShipSpec, ShipValues } from './setup.ts';
import { shipAt, type Helm, type ShipState } from './ship.ts';
import { tallyOf } from './tally.ts';
import { teamsOf } from './teams.ts';
import { createTerritory } from './territory.ts';
import { EMPTY_STEP, seedOf, valuesOf, type SimState } from './match-state.ts';
import { bearingAt, type Vec3 } from '../math/sphere.ts';
import { stale } from './indexed.ts';

const AMIDSHIPS: Helm = { course: null, throttle: 0 };

interface Rules {
  loot: boolean;
  held: boolean;
}
const MATCH_RULES: Rules = { loot: true, held: true };
const LOBBY_RULES: Rules = { loot: false, held: false };

const statsOf = (spec: ShipSpec): DriverStats | null =>
  spec.hands === 'player' ? null : spec.hands;

function launch(
  s: SimState,
  id: number,
  ship: ShipState,
  fixedHelm: Helm | null,
  stats: DriverStats | null
): void {
  s.fleet.push(afloat(id, ship));
  stale(s.vessels);
  const top = valuesOf(s, id).topSpeed,
    r = settled(ship, top, s.sea, s.tick * STEP, id),
    p = pose(ship, r);
  s.manned.set(id, {
    top,
    mind: stats && !fixedHelm ? freshMemory(seedOf(s, id), ship.at) : null,
    bot: stats && botAt(seedOf(s, id), s.brain, driver(stats)),
    steady: fixedHelm ?? AMIDSHIPS,
    ride: r,
    before: p,
    after: p,
    ...(s.teams && { team: s.teams[id] }),
  });
}

function cleared(
  s: SimState,
  ids: readonly number[],
  { loot, held }: Rules,
  values: (id: number) => ShipValues,
  by?: readonly number[]
): void {
  s.specOf.clear();
  for (const id of ids) s.specOf.set(id, values(id));
  s.teams = by;
  s.tally = by ? tallyOf(by, s.course.closed) : null;
  s.loose = false;
  s.lay =
    loot && s.course.heals !== null
      ? lootLayout(s.course.seed, s.depth, s.course.heals)
      : null;
  s.lootField = s.lay ? s.lay.strewn() : { pieces: [], next: 0 };
  s.dropped = s.lay ? 0 : Infinity;
  s.gunfire = [];
  s.fleet = [];
  s.manned.clear();
  s.aims.clear();
  s.sunkNow.length = 0;
  s.happened = null;
  s.last = EMPTY_STEP;
  s.born.clear();
  s.sinkings.length = 0;
  s.struck.clear();
  s.alive = null;
  s.battle = battleOf(
    ids.map((id) => crewOf(id, valuesOf(s, id))),
    s.course.seed,
    s.teams
  );
  s.territory = held
    ? createTerritory(by?.length ?? Math.max(...ids) + 1, s.teams)
    : null;
  s.begun = s.tick;
  s.quiet = false;
}

export interface Placed {
  ship: ShipState;
  fixedHelm: Helm | null;
}

export function placed(
  s: SimState,
  ships: readonly ShipSpec[],
  at: readonly Placed[]
): void {
  const ids = at.map((_, id) => id);
  cleared(
    s,
    ids,
    MATCH_RULES,
    (id) => ships[id],
    teamsOf(ships.slice(0, ids.length))
  );
  at.forEach((p, id) => launch(s, id, p.ship, p.fixedHelm, statsOf(ships[id])));
}

export function anchored(
  s: SimState,
  at: { at: Vec3; bearing: number },
  values: ShipValues
): void {
  cleared(s, [PLAYER], LOBBY_RULES, () => values);
  s.quiet = true;
  launch(s, PLAYER, shipAt(at.at, bearingAt(at.at, at.bearing)), null, null);
}
