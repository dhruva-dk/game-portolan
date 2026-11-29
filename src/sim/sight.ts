import { SIGHT_LINE, SHIP } from './tuning.ts';
import type { Rise } from '../planet/land/planet.ts';
import {
  R,
  add,
  cross,
  dot,
  length,
  normalize,
  scale,
  type Vec3,
  XYZ,
} from '../math/sphere.ts';
import type { ShipState } from './ship.ts';
import type { Depth } from './grounding.ts';
import { GOLDEN_SECTION } from '../math/scalar.ts';

const BISECTIONS = 12;
const GOLDEN_STEPS = 40;
const GRAZE = 1e-6;

export interface Sight {
  from: Vec3;
  dir: Vec3;
}

export const pointOn = (s: Sight, t: number): Vec3 => add(s.from, s.dir, t);

export function seaAlong(s: Sight): number | null {
  const b = dot(s.from, s.dir),
    c = dot(s.from, s.from) - R * R,
    disc = b * b - c;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  return t > 0 ? t : null;
}

function lookAlong(
  s: Sight,
  end: number,
  rises: readonly Rise[] | undefined
): [number, number][] {
  const spans: [number, number][] = [];
  if (!rises || length(s.from) <= R) {
    spans.push([0, end]);
    return spans;
  }
  const [fx, fy, fz] = s.from,
    [dx, dy, dz] = s.dir;
  for (const r of rises) {
    const ox = fx - r.at[0] * R,
      oy = fy - r.at[1] * R,
      oz = fz - r.at[2] * R,
      round = r.reach + r.top;
    const b = ox * dx + oy * dy + oz * dz,
      disc = b * b - (ox * ox + oy * oy + oz * oz - round * round);
    if (disc < 0) continue;
    const q = Math.sqrt(disc),
      a = Math.max(0, -b - q),
      z = Math.min(end, -b + q);
    if (a < z) spans.push([a, z]);
  }
  spans.sort((x, y) => x[0] - y[0]);
  let n = 0;
  for (const sp of spans) {
    if (n > 0 && sp[0] <= spans[n - 1][1])
      spans[n - 1][1] = Math.max(spans[n - 1][1], sp[1]);
    else spans[n++] = sp;
  }
  spans.length = n;
  return spans;
}

export function meets(
  s: Sight,
  depth: Depth,
  rises?: readonly Rise[]
): number | null {
  const sea = seaAlong(s),
    end = Math.min(sea ?? SIGHT_LINE.far, SIGHT_LINE.far);
  const under = (t: number) => {
    const p = pointOn(s, t);
    return length(p) - R <= -depth(normalize(p));
  };
  for (const [a, z] of lookAlong(s, end, rises)) {
    for (
      let t = Math.max(
        SIGHT_LINE.step,
        Math.ceil(a / SIGHT_LINE.step) * SIGHT_LINE.step
      );
      t < end && t <= z;
      t += SIGHT_LINE.step
    ) {
      if (!under(t)) continue;
      let lo = t - SIGHT_LINE.step,
        hi = t;
      for (let k = 0; k < BISECTIONS; k++) {
        const mid = (lo + hi) / 2;
        if (under(mid)) hi = mid;
        else lo = mid;
      }
      return hi;
    }
  }
  return sea !== null && sea <= SIGHT_LINE.far ? sea : null;
}

export function offSight(
  s: Sight,
  ship: ShipState
): { angle: number; along: number } | null {
  const up = ship.at,
    ahead = ship.heading,
    side = cross(ahead, up),
    base = scale(up, R);
  const local = (v: Vec3): Vec3 => [dot(v, ahead), dot(v, side), dot(v, up)];
  const o = local(add(s.from, base, -1)),
    d = local(s.dir);
  const half: Vec3 = [SHIP.length / 2, SHIP.beam / 2, SHIP.rig / 2],
    center: Vec3 = [0, 0, SHIP.rig / 2];
  const gap = (t: number) => {
    let g = 0;
    for (let k = 0; k < XYZ; k++) {
      const x = Math.abs(o[k] + d[k] * t - center[k]) - half[k];
      if (x > 0) g += x * x;
    }
    return Math.sqrt(g);
  };
  const near = -dot(add(o, center, -1), d),
    span = length(half) + 1;
  let lo = Math.max(0, near - span),
    hi = Math.max(0, near + span);
  if (hi <= 0) return null;
  const k = GOLDEN_SECTION;
  for (let i = 0; i < GOLDEN_STEPS; i++) {
    const a = hi - k * (hi - lo),
      b = lo + k * (hi - lo);
    if (gap(a) <= gap(b)) hi = b;
    else lo = a;
  }
  const t = (lo + hi) / 2;
  if (t <= GRAZE) return null;
  return { angle: Math.atan2(gap(t), t), along: t };
}
