import { ROUTE } from './tuning.ts';
import type { Vec3 } from '../math/sphere.ts';
import {
  CELLS,
  STEPS,
  cellCenter,
  clearLine,
  gap,
  nearestOpen,
  stepsOf,
  type NavGrid,
} from './nav-grid.ts';

export type Field = Float32Array;

export interface Building {
  readonly chart: NavGrid;
  readonly into: (p: Vec3) => boolean;
  readonly field: Field;
  readonly heap: Int32Array;
  readonly at: Int32Array;
  readonly steps: Int32Array;
  size: number;
  seeded: number;
}

export const building = (
  chart: NavGrid,
  into: (p: Vec3) => boolean
): Building => ({
  chart,
  into,
  field: new Float32Array(CELLS).fill(Infinity),
  heap: new Int32Array(CELLS),
  at: new Int32Array(CELLS).fill(-1),
  steps: new Int32Array(STEPS),
  size: 0,
  seeded: 0,
});

const before = (cost: Field, a: number, b: number) =>
  cost[a] < cost[b] || (cost[a] === cost[b] && a < b);

function put(b: Building, i: number, c: number) {
  b.heap[i] = c;
  b.at[c] = i;
}

function up(b: Building, i: number) {
  const { heap, field } = b;
  const c = heap[i];
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (!before(field, c, heap[p])) break;
    put(b, i, heap[p]);
    i = p;
  }
  put(b, i, c);
}

function down(b: Building, i: number) {
  const { heap, field } = b;
  const c = heap[i];
  for (;;) {
    const l = 2 * i + 1;
    if (l >= b.size) break;
    const k = l + 1 < b.size && before(field, heap[l + 1], heap[l]) ? l + 1 : l;
    if (!before(field, heap[k], c)) break;
    put(b, i, heap[k]);
    i = k;
  }
  put(b, i, c);
}

export function build(b: Building, work: number): boolean {
  const { chart: ch, field: cost, heap, at, steps } = b;
  for (; b.seeded < CELLS && work > 0; b.seeded++, work--) {
    const c = b.seeded;
    if (ch.open[c] && b.into(cellCenter(c, ch.space.looked))) {
      cost[c] = 0;
      put(b, b.size, c);
      up(b, b.size++);
    }
  }
  for (; b.size > 0 && work > 0; work--) {
    const c = heap[0];
    at[c] = -2;
    if (--b.size > 0) {
      put(b, 0, heap[b.size]);
      down(b, 0);
    }
    const step = ch.clear[c] >= ROUTE.offshore ? 1 : ROUTE.hug,
      n = stepsOf(ch, c, steps);
    for (let i = 0; i < n; i++) {
      const m = steps[i];
      if (!ch.open[m] || at[m] === -2) continue;
      const g = cost[c] + gap(ch.space, m, c) * step;
      if (g >= cost[m]) continue;
      cost[m] = g;
      if (at[m] < 0) {
        put(b, b.size, m);
        up(b, b.size++);
      } else up(b, at[m]);
    }
  }
  return b.seeded === CELLS && b.size === 0;
}

export function downField(ch: NavGrid, f: Field, at: Vec3): Vec3 | null {
  let c = nearestOpen(ch, ch.space, at, ROUTE.wade);
  if (c < 0 || !(f[c] > 0 && f[c] < Infinity)) return null;
  let to = -1;
  for (let k = 0; k < ROUTE.ahead && f[c] > 0; k++) {
    const n = stepsOf(ch, c, ch.space.steps);
    let next = -1;
    for (let i = 0; i < n; i++) {
      const m = ch.space.steps[i];
      if (ch.open[m] && f[m] < (next < 0 ? f[c] : f[next])) next = m;
    }
    if (next < 0) break;
    c = next;
    if (to >= 0 && !clearLine(ch, at, cellCenter(c, ch.space.spot), ROUTE.step))
      break;
    to = c;
  }
  return to < 0 ? null : cellCenter(to);
}

export function fieldAt(ch: NavGrid, f: Field, at: Vec3): number {
  const c = nearestOpen(ch, ch.space, at, ROUTE.wade);
  return c < 0 ? Infinity : f[c];
}

export function downTo(
  ch: NavGrid,
  f: Field,
  at: Vec3,
  until: number,
  most: number
): Vec3 | null {
  let c = nearestOpen(ch, ch.space, at, ROUTE.wade);
  if (c < 0 || !(f[c] < Infinity)) return null;
  for (let k = 0; k < most && f[c] > until; k++) {
    const n = stepsOf(ch, c, ch.space.steps);
    let next = -1;
    for (let i = 0; i < n; i++) {
      const m = ch.space.steps[i];
      if (ch.open[m] && f[m] < (next < 0 ? f[c] : f[next])) next = m;
    }
    if (next < 0) break;
    c = next;
  }
  return cellCenter(c);
}
