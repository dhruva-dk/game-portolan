import { STORM, type StormPhase } from './tuning.ts';
import {
  R,
  add,
  along,
  cross,
  dot,
  normalize,
  scale,
  tangentAt,
  type Vec3,
  WAYS_AROUND,
} from '../math/sphere.ts';
import { random } from '../math/random.ts';
import type { Depth } from './grounding.ts';
import type { Widen } from './widen.ts';
import { EPSILON } from '../math/scalar.ts';

const STORM_MULTIPLIER = 48271;
const STORM_SALT = 7;

export type StormTable = Omit<Widen<typeof STORM>, 'phases'> & {
  readonly phases: readonly StormPhase[];
};

export interface Cap {
  center: Vec3;
  radius: number;
}

export interface Storm extends Cap {
  next: Cap;
  closing: boolean;
  secondsToNext: number;
  secondsToShut: number;
  phase: number;
  final: boolean;
  damage: number;
}

const WHOLE = Math.PI;
const angle = (meters: number) => meters / R;

export const calm = (center: Vec3): Storm => ({
  center,
  radius: WHOLE,
  next: { center, radius: WHOLE },
  closing: false,
  secondsToNext: Infinity,
  secondsToShut: Infinity,
  phase: 0,
  final: false,
  damage: 0,
});

const between = (a: Vec3, b: Vec3) =>
  Math.atan2(Math.hypot(...cross(a, b)), dot(a, b));

function slerp(a: Vec3, b: Vec3, f: number): Vec3 {
  const d = between(a, b);
  if (d < EPSILON) return a;
  const w = normalize(add(b, a, -dot(a, b)));
  return add(scale(a, Math.cos(d * f)), w, Math.sin(d * f));
}

export function planStorm(
  seed: number,
  depth: Depth,
  table: StormTable
): Vec3[] {
  const rand = random(seed * STORM_MULTIPLIER + STORM_SALT),
    phases = table.phases;
  const n = phases.length;
  const unit = (): Vec3 => {
    const z = 2 * rand() - 1,
      a = 2 * Math.PI * rand(),
      s = Math.sqrt(1 - z * z);
    return [s * Math.cos(a), z, s * Math.sin(a)];
  };
  const wet = (u: Vec3) => depth(scale(u, R));
  const final = phases[n - 1].radius;
  const rim = (u: Vec3) =>
    Math.min(
      ...Array.from({ length: WAYS_AROUND }, (_, k) =>
        wet(
          along(
            scale(u, R),
            tangentAt(u, (k * Math.PI) / (WAYS_AROUND / 2)),
            final
          ).p
        )
      )
    );
  let best: Vec3 = [0, 1, 0],
    score = -Infinity;
  for (let i = 0; i < table.tries; i++) {
    const u = unit();
    const s = Math.min(wet(u) - table.open, rim(u));
    if (s > score) [best, score] = [u, s];
    if (s >= 0) break;
  }
  const centers: Vec3[] = new Array(n);
  centers[n - 1] = best;
  for (let k = n - 2; k >= 0; k--) {
    const inner = centers[k + 1],
      room = angle(phases[k].radius - phases[k + 1].radius) * table.wander;
    centers[k] = inner;
    for (let i = 0; i < table.tries; i++) {
      const c = normalize(
        along(
          inner,
          tangentAt(inner, 2 * Math.PI * rand()),
          room * R * Math.sqrt(rand())
        ).p
      );
      if (wet(c) > 0) {
        centers[k] = c;
        break;
      }
    }
  }
  return centers;
}

export function createStorm(seed: number, depth: Depth, table: StormTable) {
  const centers = planStorm(seed, depth, table),
    phases = table.phases,
    n = phases.length;
  const held = (k: number): Cap =>
    k === 0
      ? { center: centers[0], radius: WHOLE }
      : { center: centers[k - 1], radius: angle(phases[k - 1].radius) };
  const target = (k: number): Cap => ({
    center: centers[k],
    radius: angle(phases[k].radius),
  });
  return (seconds: number): Storm => {
    let t = Math.max(seconds, 0);
    for (let k = 0; k < n; k++) {
      const p = phases[k],
        from = held(k),
        to = target(k);
      if (t < p.wait)
        return {
          ...from,
          next: to,
          closing: false,
          secondsToNext: p.wait - t,
          secondsToShut: p.wait - t + p.close,
          phase: k,
          final: false,
          damage: p.damage,
        };
      t -= p.wait;
      if (t < p.close) {
        const f = t / p.close;
        const center = slerp(from.center, to.center, f),
          radius = from.radius + (to.radius - from.radius) * f;
        return {
          center,
          radius,
          next: to,
          closing: true,
          secondsToNext: p.close - t,
          secondsToShut: p.close - t,
          phase: k,
          final: false,
          damage: p.damage,
        };
      }
      t -= p.close;
    }
    const last = target(n - 1);
    const damage =
      phases[n - 1].damage + table.rise * Math.floor(t / table.every + 1);
    return {
      ...last,
      next: last,
      closing: false,
      secondsToNext: Infinity,
      secondsToShut: Infinity,
      phase: n,
      final: true,
      damage,
    };
  };
}

export function closings(table: StormTable): number[] {
  const out: number[] = [];
  let t = 0;
  for (const p of table.phases) out.push((t += p.wait + p.close));
  return out;
}

export const toEdge = (p: Vec3, cap: Cap) =>
  (cap.radius - between(normalize(p), cap.center)) * R;

export const outside = (p: Vec3, cap: Cap) => toEdge(p, cap) < 0;

export const STORM_CLOUD = { base: 58, lowest: 40, out: 50 } as const;
