import { UTILITY } from './tuning.ts';
import { clamp } from '../../math/scalar.ts';

export const ramp = (x: number, lo: number, hi: number): number =>
  clamp((x - lo) / (hi - lo));

export const logistic = (x: number, mid: number, width: number): number =>
  1 / (1 + Math.exp((-2 * (x - mid)) / width));

export function utility(...factors: number[]): number {
  const n = factors.length;
  if (n === 0) return 0;
  const make = 1 - 1 / n;
  let p = 1;
  for (const f of factors) {
    const s = clamp(f);
    if (s === 0) return 0;
    p *= s + (1 - s) * make * s;
  }
  return p;
}

export interface Option<C> {
  readonly name: string;
  score(ctx: C): number;
}

export const momentum = (since: number): number => {
  const m = UTILITY.momentum;
  return m.held + (m.fresh - m.held) * ramp(since, m.settle, 0);
};

export function choose<C>(
  options: readonly Option<C>[],
  weights: readonly number[],
  ctx: C,
  current: number,
  skill: number,
  roll: () => number,
  held: number = UTILITY.momentum.held
): number {
  const scores = options.map(
    (o, k) => weights[k] * o.score(ctx) * (k === current ? held : 1)
  );
  const best = Math.max(0, ...scores);
  if (best <= 0) return -1;
  const floor = best * (1 - UTILITY.band * (1 - clamp(skill)));
  if (current >= 0 && scores[current] >= floor) return current;
  let total = 0;
  for (const s of scores) if (s >= floor) total += s;
  let pick = roll() * total;
  for (let k = 0; k < options.length; k++) {
    if (scores[k] < floor) continue;
    pick -= scores[k];
    if (pick <= 0) return k;
  }
  for (let k = options.length - 1; k >= 0; k--)
    if (scores[k] >= floor) return k;
  return -1;
}
