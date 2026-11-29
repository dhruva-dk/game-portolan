import { GROUNDING, SHIP } from './tuning.ts';
import { smoothstep } from '../math/scalar.ts';
import {
  add,
  along,
  cross,
  dot,
  frameAt,
  length,
  normalize,
  put,
  scale,
  transport,
  R,
  type Out3,
  type Vec3,
} from '../math/sphere.ts';
import type { ShipState } from './ship.ts';

const SHORTEST = 1e-6;
const EPSILON = 1e-9;

export type Depth = (p: Vec3) => number;

export function hullAt(
  at: Vec3,
  heading: Vec3,
  point: readonly [number, number],
  out?: Out3
): Vec3 {
  const ahead = point[0],
    across = point[1];
  if (ahead === 0 && across === 0)
    return out ? put(out, at[0], at[1], at[2]) : at;
  const [ax, ay, az] = at,
    [hx, hy, hz] = heading;
  const dx = hx * ahead + (ay * hz - az * hy) * across,
    dy = hy * ahead + (az * hx - ax * hz) * across,
    dz = hz * ahead + (ax * hy - ay * hx) * across,
    meters = Math.sqrt(dx * dx + dy * dy + dz * dz),
    k = 1 / meters;
  const lu = 1 / Math.sqrt(ax * ax + ay * ay + az * az),
    a = meters / R,
    c = Math.cos(a),
    s = Math.sin(a);
  const sx = ax * lu * c + dx * k * s,
    sy = ay * lu * c + dy * k * s,
    sz = az * lu * c + dz * k * s,
    lq = 1 / Math.sqrt(sx * sx + sy * sy + sz * sz);
  return put(out, sx * lq, sy * lq, sz * lq);
}

export function under(at: Vec3, heading: Vec3, depth: Depth): number {
  const point: Out3 = [0, 0, 0];
  let least = Infinity;
  for (let i = 0; i < GROUNDING.hull.length; i++) {
    const c = depth(hullAt(at, heading, GROUNDING.hull[i], point)) - SHIP.draft;
    if (c < least) least = c;
  }
  return least;
}

export function clearance(
  at: Vec3,
  heading: Vec3,
  depth: Depth
): { least: number; where: Vec3 } {
  const point: Out3 = [0, 0, 0];
  let least = Infinity,
    shallowest = -1;
  for (let i = 0; i < GROUNDING.hull.length; i++) {
    const c = depth(hullAt(at, heading, GROUNDING.hull[i], point)) - SHIP.draft;
    if (c < least) {
      least = c;
      shallowest = i;
    }
  }
  return {
    least,
    where:
      shallowest < 0 ? at : hullAt(at, heading, GROUNDING.hull[shallowest]),
  };
}

export const aground = (s: ShipState, depth: Depth): boolean =>
  depth(hullAt(s.at, s.heading, GROUNDING.stem)) - SHIP.draft < GROUNDING.near;

function deeper(p: Vec3, depth: Depth): Vec3 | null {
  const f = frameAt(p);
  const slope = (t: Vec3) =>
    (depth(along(p, t, GROUNDING.probe).p) -
      depth(along(p, t, -GROUNDING.probe).p)) /
    (2 * GROUNDING.probe);
  const g = add(scale(f.east, slope(f.east)), f.north, slope(f.north));
  const size = length(g);
  return size > SHORTEST ? scale(g, 1 / size) : null;
}

function swing(s: ShipState, angle: number, depth: Depth): Vec3 {
  let share = 1,
    kick: Vec3 = [0, 0, 0];
  const port = cross(s.at, s.heading);
  for (const [ahead, across] of GROUNDING.hull) {
    if (ahead === 0 && across === 0) continue;
    const p = hullAt(s.at, s.heading, [ahead, across]),
      c = depth(p) - SHIP.draft;
    if (c >= GROUNDING.warning) continue;
    const n = deeper(p, depth);
    if (!n) continue;
    const way = add(scale(port, ahead * angle), s.heading, -across * angle);
    const can = smoothstep(0, GROUNDING.warning, c);
    if (can < share && dot(way, normalize(add(n, s.at, -dot(n, s.at)))) < 0)
      [share, kick] = [can, scale(way, can - 1)];
  }
  return kick;
}

function ease(s: ShipState, dt: number, depth: Depth): Vec3 {
  let off: Vec3 = [0, 0, 0],
    most = 0;
  for (const point of GROUNDING.hull) {
    const p = hullAt(s.at, s.heading, point),
      c = depth(p) - SHIP.draft;
    if (c >= GROUNDING.near) continue;
    const n = deeper(p, depth);
    if (!n) continue;
    const w = 1 - Math.max(c, 0) / GROUNDING.near;
    off = add(off, normalize(add(n, s.at, -dot(n, s.at))), w);
    most = Math.max(most, w);
  }
  const size = length(off);
  return size > EPSILON ? scale(off, (GROUNDING.ease * dt * most) / size) : off;
}

export function moved(
  at: Vec3,
  heading: Vec3,
  move: Vec3
): { at: Vec3; heading: Vec3 } {
  const meters = length(move);
  if (meters === 0) return { at, heading };
  const to = along(at, scale(move, 1 / meters), meters).p;
  return { at: to, heading: normalize(transport(heading, at, to)) };
}

export function navigate(
  s: ShipState,
  heading: Vec3,
  dt: number,
  depth: Depth
): ShipState {
  const before = clearance(s.at, s.heading, depth);
  let move = scale(heading, s.speed * dt),
    kick: Vec3 = [0, 0, 0],
    off: Vec3 = [0, 0, 0],
    speed = s.speed;
  if (before.least < GROUNDING.warning) {
    kick = swing(
      s,
      Math.atan2(dot(cross(s.heading, heading), s.at), dot(s.heading, heading)),
      depth
    );
    const n0 = deeper(before.where, depth);
    if (n0) {
      const n = normalize(add(n0, s.at, -dot(n0, s.at)));
      const into = -dot(move, n);
      if (into > 0) {
        const taken =
          into * (1 - smoothstep(0, GROUNDING.warning, before.least));
        move = add(move, n, taken);
        speed *= Math.exp((-GROUNDING.grind * taken) / Math.abs(s.speed));
      }
    }
    off = ease(s, dt, depth);
  }
  const fine = (to: { at: Vec3; heading: Vec3 }) => {
    const c = under(to.at, to.heading, depth);
    return c >= 0 || c >= before.least;
  };
  const swung = add(kick, off);
  const turning = moved(s.at, heading, add(move, swung));
  if (fine(turning)) return { ...turning, speed, turn: s.turn };
  const straight = moved(s.at, s.heading, add(move, swung));
  if (fine(straight)) return { ...straight, speed, turn: 0 };
  const pivoted = moved(s.at, heading, swung);
  if (fine(pivoted)) return { ...pivoted, speed: 0, turn: s.turn };
  const eased = moved(s.at, s.heading, off);
  if (fine(eased)) return { ...eased, speed: 0, turn: 0 };
  const swiveled = moved(s.at, heading, kick);
  if (fine(swiveled)) return { ...swiveled, speed: 0, turn: s.turn };
  return { at: s.at, heading: s.heading, speed: 0, turn: 0 };
}
