import type { Rise } from '../planet/land/planet.ts';
import { distance, type Vec3 } from '../math/sphere.ts';
import { mates } from './teams.ts';
import type { Blow, Vessel } from './collision.ts';
import type { GunKind } from './gun-kinds.ts';
import { FALLOFF, GUNS, GUST } from './tuning.ts';
import { harmed, sunk, whole, type Health } from './health.ts';
import { outside, type Storm } from './storm.ts';
import {
  damageOf,
  falloff,
  gunOf,
  laid,
  reloadOf,
  spreadOf,
  type Gun,
} from './gun.ts';
import { fly, ballFrom, offHull, type Ball } from './shot.ts';
import { emptyHealSlots, type HealSlots } from './heal-slots.ts';
import { gustOf, type Gust } from './gust.ts';
import type { Sight } from './sight.ts';
import type { Depth } from './grounding.ts';
import type { ShipValues } from './setup.ts';
import { EPSILON } from '../math/scalar.ts';

export interface Crew {
  id: number;
  values: ShipValues;
  health: Health;
  gun: Gun;
  hold: HealSlots;
  gust: Gust;
  cut: number;
}

export interface Battle {
  crews: Crew[];
  balls: Ball[];
  seed: number;
  teams?: readonly number[];
}

export interface Order {
  aim: Sight | null;
  fire: boolean;
  spread?: number;
  lead?: boolean;
}

export interface Shot {
  shooter: number;
  gun: GunKind;
  from: Vec3;
  dirs: Vec3[];
  target: number | null;
}

export interface Strike {
  shooter: number;
  struck: number;
  damage: number;
  shield: number;
  hull: number;
  broke: boolean;
  at: Vec3;
  ram: boolean;
  gun: GunKind | null;
}

export interface Hit {
  shooter: number;
  struck: number;
  damage: number;
  gun: GunKind | null;
  round: number | null;
}

export interface Splash {
  shooter: number;
  gun: GunKind;
  at: Vec3;
  land: boolean;
}

export interface Cue {
  ship: number;
  at: Vec3;
  kind: 'winding' | 'reloading' | 'reloaded';
  gun: GunKind;
}

export const crewOf = (id: number, values: ShipValues): Crew => ({
  id,
  values,
  health: whole(values.hullPoints),
  gun: gunOf(values.gun),
  hold: emptyHealSlots(),
  gust: gustOf(values.gustCapacity),
  cut: 0,
});

export const battleOf = (
  crews: readonly Crew[],
  seed: number,
  teams?: readonly number[]
): Battle => ({
  crews: [...crews].sort((a, b) => a.id - b.id),
  balls: [],
  seed,
  ...(teams && { teams }),
});

export const marksOf = (
  b: Pick<Battle, 'teams'>,
  id: number,
  fleet: readonly Vessel[]
): readonly Vessel[] =>
  b.teams ? fleet.filter((o) => !mates(b.teams, id, o.id)) : fleet;

interface Worked {
  gun: Gun;
  firing: Gun | null;
  cue: Cue['kind'] | null;
}

function fireOf(
  gun: Gun,
  interval: number,
  dt: number,
  reload: number
): Worked {
  const next = {
    ...gun,
    rounds: gun.rounds - 1,
    fired: gun.fired + 1,
    windup: 0,
    cool: interval + Math.max(gun.cool, -dt),
  };
  return next.rounds <= 0
    ? {
        gun: { ...next, reload: reloadOf(next.kind, reload) },
        firing: gun,
        cue: 'reloading',
      }
    : { gun: next, firing: gun, cue: null };
}

function worked(g: Gun, trigger: boolean, dt: number, reload: number): Worked {
  const bore = GUNS[g.kind];
  const gun: Gun = { ...g, cool: g.cool - dt };
  const idle = (next: Gun, cue: Cue['kind'] | null = null): Worked => ({
    gun: next.cool >= 0 ? next : { ...next, cool: 0 },
    firing: null,
    cue,
  });
  if (gun.windup > 0) {
    const wound = { ...gun, windup: gun.windup - dt };
    return wound.windup <= EPSILON
      ? fireOf(wound, bore.interval, dt, reload)
      : idle(wound);
  }
  if (gun.reload > 0) {
    const loading = { ...gun, reload: gun.reload - dt };
    return loading.reload <= EPSILON
      ? idle({ ...loading, reload: 0, rounds: bore.mag }, 'reloaded')
      : idle(loading);
  }
  if (gun.rounds <= 0)
    return idle({ ...gun, reload: reloadOf(gun.kind, reload) }, 'reloading');
  if (trigger && gun.cool <= EPSILON)
    return bore.windup > 0
      ? idle({ ...gun, windup: bore.windup }, 'winding')
      : fireOf(gun, bore.interval, dt, reload);
  return idle(gun);
}

interface Dealt {
  crews: Map<number, Crew>;
  ships: Map<number, Vessel['ship']>;
  strikes: Strike[];
  hits: Hit[];
  sunk: number[];
}

function deal(
  d: Dealt,
  by: number,
  id: number,
  damage: number,
  at: Vec3,
  gun: GunKind | null,
  round: number | null
): void {
  const ram = gun === null;
  const c = d.crews.get(id),
    ship = d.ships.get(id);
  if (!c || !ship || sunk(c.health)) return;
  const harm = harmed(c.health, damage);
  c.health = harm.health;
  if (gun) c.cut = Math.max(c.cut, GUNS[gun].cuts);
  d.hits.push({
    shooter: by,
    struck: id,
    damage: harm.shield + harm.hull,
    gun,
    round,
  });
  const broke = harm.shield > 0 && c.health.shield <= 0;
  const same = ram
    ? undefined
    : d.strikes.find((s) => !s.ram && s.shooter === by && s.struck === id);
  if (same) {
    same.damage += harm.shield + harm.hull;
    same.shield += harm.shield;
    same.hull += harm.hull;
    same.broke ||= broke;
  } else
    d.strikes.push({
      shooter: by,
      struck: id,
      damage: harm.shield + harm.hull,
      shield: harm.shield,
      hull: harm.hull,
      broke,
      at,
      ram,
      gun,
    });
  if (sunk(c.health)) d.sunk.push(id);
}

export interface Fought {
  battle: Battle;
  shots: Shot[];
  strikes: Strike[];
  hits: Hit[];
  splashes: Splash[];
  cues: Cue[];
  sunk: number[];
}

export function stepBattle(
  b: Battle,
  fleet: readonly Vessel[],
  orders: readonly Order[],
  blows: readonly Blow[],
  dt: number,
  depth: Depth,
  rises?: readonly Rise[]
): Fought {
  const crews = new Map(b.crews.map((c) => [c.id, { ...c }]));
  const afloat = (id: number) => {
    const c = crews.get(id);
    return !!c && !sunk(c.health);
  };
  const dealt: Dealt = {
    crews,
    ships: new Map(fleet.map((v) => [v.id, v.ship])),
    strikes: [],
    hits: [],
    sunk: [],
  };

  for (const blow of blows) {
    if (mates(b.teams, blow.striker.id, blow.struck.id)) continue;
    deal(
      dealt,
      blow.struck.id,
      blow.striker.id,
      blow.striker.damage,
      blow.at,
      null,
      null
    );
    deal(
      dealt,
      blow.striker.id,
      blow.struck.id,
      blow.struck.damage,
      blow.at,
      null,
      null
    );
  }

  const marks = fleet
    .filter((v) => afloat(v.id))
    .map((v) => ({ id: v.id, ship: v.ship }));
  const flight = fly(b.balls, marks, dt, depth);
  const splashes: Splash[] = [];
  for (const f of flight.falls) {
    const { shooter, kind, round } = f.ball,
      splash = GUNS[kind].splash;
    const damage = f.ball.damage * falloff(kind, distance(f.ball.from, f.at));
    if (splash > 0) {
      for (const m of marks) {
        const d = m.id === f.struck ? 0 : offHull(m.ship, f.at);
        if (m.id !== shooter && d <= splash && !mates(b.teams, shooter, m.id))
          deal(
            dealt,
            shooter,
            m.id,
            damage * (1 - (FALLOFF.edge * d) / splash),
            f.at,
            kind,
            round
          );
      }
    } else if (f.struck !== null && !mates(b.teams, shooter, f.struck))
      deal(dealt, shooter, f.struck, damage, f.at, kind, round);
    if (f.struck === null)
      splashes.push({ shooter, gun: kind, at: f.at, land: f.land });
  }

  const balls = flight.balls,
    shots: Shot[] = [],
    cues: Cue[] = [];
  const targets = fleet.filter((v) => afloat(v.id));
  const ordered = fleet
    .map((v, i) => [v, orders[i]] as const)
    .sort(([a], [c]) => a.id - c.id);
  for (const [v, order] of ordered) {
    const c = crews.get(v.id);
    if (!c || sunk(c.health)) continue;
    const g = c.gun,
      values = c.values;
    const work = worked(g, !!order?.fire, dt, values.reloadFactor);
    const gun = work.firing;
    if (gun) {
      const spread =
        spreadOf(gun.kind, values.spreadFactor) *
        (order?.spread ?? 1) *
        (c.gust.on ? GUST.spread : 1);
      const lay = laid(v, gun, order?.aim ?? null, marksOf(b, v.id, targets), {
        seed: b.seed,
        depth,
        spread,
        cone: values.assistCone,
        rises,
        lead: order?.lead ?? true,
      });
      for (const dir of lay.dirs)
        balls.push(
          ballFrom(
            v.id,
            gun.kind,
            lay.from,
            dir,
            lay.speed,
            damageOf(gun.kind, values.damageFactor),
            lay.fall,
            gun.fired
          )
        );
      shots.push({
        shooter: v.id,
        gun: gun.kind,
        from: lay.from,
        dirs: lay.dirs,
        target: lay.target,
      });
    }
    if (work.cue)
      cues.push({ ship: v.id, at: v.ship.at, kind: work.cue, gun: g.kind });
    c.gun = work.gun;
  }

  return {
    battle: {
      ...b,
      crews: [...crews.values()].sort((x, y) => x.id - y.id),
      balls,
    },
    shots,
    strikes: dealt.strikes,
    hits: dealt.hits,
    splashes,
    cues,
    sunk: dealt.sunk,
  };
}

export function weathered(
  b: Battle,
  fleet: readonly Vessel[],
  storm: Pick<Storm, 'center' | 'radius' | 'damage'>,
  dt: number
): { battle: Battle; sunk: number[] } {
  const out = new Set(
    fleet.filter((v) => outside(v.ship.at, storm)).map((v) => v.id)
  );
  if (out.size === 0 || !(storm.damage > 0)) return { battle: b, sunk: [] };
  const crews = b.crews.map((c) =>
    !out.has(c.id) || sunk(c.health)
      ? c
      : {
          ...c,
          health: harmed(c.health, storm.damage * c.health.most * dt, true)
            .health,
        }
  );
  const sunkNow = crews
    .filter((c, i) => c !== b.crews[i] && sunk(c.health))
    .map((c) => c.id);
  return { battle: { ...b, crews }, sunk: sunkNow };
}
