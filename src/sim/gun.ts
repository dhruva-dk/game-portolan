import type { Rise } from '../planet/land/planet.ts';
import { random, GOLDEN_PRIME } from '../math/random.ts';
import {
  R,
  add,
  along,
  cross,
  distance,
  length,
  normalize,
  scale,
  toward,
  type Vec3,
} from '../math/sphere.ts';
import type { Vessel } from './collision.ts';
import type { GunKind } from './gun-kinds.ts';
import { FALLOFF, GUN, GUNS } from './tuning.ts';
import { hullAt, type Depth } from './grounding.ts';
import { thrown } from './shot.ts';
import { meets, offSight, pointOn, type Sight } from './sight.ts';
import { EPSILON } from '../math/scalar.ts';

const LEAD_ROUNDS = 8;
const ABOVE_WATER = 0.01;
const SPREAD_SALT = 0x85ebca77;

export interface Gun {
  kind: GunKind;
  rounds: number;
  cool: number;
  reload: number;
  windup: number;
  fired: number;
}

export const gunOf = (kind: GunKind): Gun => ({
  kind,
  rounds: GUNS[kind].mag,
  cool: 0,
  reload: 0,
  windup: 0,
  fired: 0,
});

export const damageOf = (kind: GunKind, factor: number) =>
  GUNS[kind].damage * factor;
export const reloadOf = (kind: GunKind, factor: number) =>
  GUNS[kind].reload * factor;
export const spreadOf = (kind: GunKind, factor: number) =>
  GUNS[kind].spread * factor;

export function falloff(kind: GunKind, meters: number): number {
  const g = GUNS[kind];
  if (!g.falls) return 1;
  const k = meters / g.range;
  return k <= FALLOFF.hold
    ? 1
    : Math.max(
        FALLOFF.floor,
        1 - ((k - FALLOFF.hold) * (1 - FALLOFF.floor)) / (1 - FALLOFF.hold)
      );
}

export interface Laying {
  from: Vec3;
  dirs: Vec3[];
  speed: number;
  target: number | null;
  fall: Vec3;
  reached: boolean;
}

export const muzzle = (v: Vessel): Vec3 =>
  scale(hullAt(v.ship.at, v.ship.heading, [GUN.ahead, 0]), R + GUN.up);

const way = (v: Vessel): Vec3 =>
  add(scale(v.ship.heading, v.ship.speed), v.shove);

const off = (up: Vec3, t: Vec3, elevation: number) =>
  add(scale(t, Math.cos(elevation)), up, Math.sin(elevation));

function ahead(v: Vessel, seconds: number): Vec3 {
  const w = way(v),
    speed = length(w);
  return speed > EPSILON
    ? along(v.ship.at, scale(w, 1 / speed), speed * seconds).p
    : v.ship.at;
}

export function chosen(
  sight: Sight,
  from: Vec3,
  cone: number,
  others: readonly Vessel[],
  range: number,
  hidden = Infinity
): Vessel | null {
  const up = normalize(from);
  let best: Vessel | null = null,
    score = Infinity;
  for (const o of [...others].sort((a, b) => a.id - b.id)) {
    const meters = distance(up, o.ship.at);
    if (meters > range) continue;
    const seen = offSight(sight, o.ship);
    if (!seen || seen.angle > cone || seen.along > hidden) continue;
    const s = seen.angle / cone + (GUN.nearer * meters) / range;
    if (s < score) [best, score] = [o, s];
  }
  return best;
}

function lead(kind: GunKind, from: Vec3, target: Vessel): Vec3 | null {
  const up = normalize(from);
  let at = target.ship.at;
  for (let i = 0; i < LEAD_ROUNDS; i++) {
    const t = thrown(kind, distance(up, at));
    if (t === null) return null;
    at = ahead(target, t.time);
  }
  return thrown(kind, distance(up, at)) === null ? null : at;
}

function now(kind: GunKind, from: Vec3, target: Vessel): Vec3 | null {
  return thrown(kind, distance(normalize(from), target.ship.at)) === null
    ? null
    : target.ship.at;
}

interface Lay {
  seed: number;
  depth: Depth;
  spread: number;
  cone: number;
  rises?: readonly Rise[];
  lead?: boolean;
}

export function laid(
  shooter: Vessel,
  gun: Gun,
  sight: Sight | null,
  others: readonly Vessel[],
  lay: Lay
): Laying {
  const { seed, depth, spread, cone, rises } = lay;
  const g = GUNS[gun.kind],
    from = muzzle(shooter),
    up = normalize(from);
  const s = sight ?? { from, dir: shooter.ship.heading };
  const meet = meets(s, depth, rises),
    land = meet !== null && length(pointOn(s, meet)) - R > ABOVE_WATER;
  const mark = chosen(
    s,
    from,
    cone,
    others.filter((o) => o.id !== shooter.id),
    g.range,
    land ? meet! : Infinity
  );
  const at =
    mark &&
    (lay.lead === false
      ? now(gun.kind, from, mark)
      : lead(gun.kind, from, mark));
  const point = at ?? normalize(pointOn(s, meet ?? GUN.beyond));
  const t = toward(up, point) ?? toward(up, s.dir) ?? shooter.ship.heading;
  const d = distance(up, point),
    meters = Math.max(g.least, Math.min(d, g.range));
  const reached = !!at || (meet !== null && d <= g.range && d >= g.least);
  const fall = along(up, t, meters).p;
  const how = thrown(gun.kind, meters)!;
  const dir = off(up, t, how.elevation);
  const draw = random(
    (seed ^
      Math.imul(shooter.id + 1, GOLDEN_PRIME) ^
      Math.imul(gun.fired + 1, SPREAD_SALT)) >>>
      0
  );
  const side = normalize(cross(up, t)),
    lift = cross(dir, side);
  const dirs = Array.from({ length: g.pellets }, () => {
    const r = spread * Math.sqrt(draw()),
      a = 2 * Math.PI * draw();
    return normalize(
      add(add(dir, side, r * Math.cos(a)), lift, r * Math.sin(a))
    );
  });
  return {
    from,
    dirs,
    speed: how.speed,
    target: at && mark ? mark.id : null,
    fall,
    reached,
  };
}
