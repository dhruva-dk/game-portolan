import { ROUTE } from './tuning.ts';
import type { Vec3 } from '../math/sphere.ts';
import {
  HEAP,
  cellOf,
  gap,
  nearestOpen,
  stepsOf,
  type NavGrid,
  type Space,
} from './nav-grid.ts';

const WORK_CAP = 4;

const less = (s: Space, i: number, j: number) =>
  s.key[i] < s.key[j] || (s.key[i] === s.key[j] && s.heap[i] < s.heap[j]);

function swap(s: Space, i: number, j: number) {
  const { heap, key } = s,
    c = heap[i],
    k = key[i];
  heap[i] = heap[j];
  heap[j] = c;
  key[i] = key[j];
  key[j] = k;
}

function push(s: Space, cell: number, k: number) {
  let i = s.size++;
  s.heap[i] = cell;
  s.key[i] = k;
  for (
    let up = (i - 1) >> 1;
    i > 0 && less(s, i, up);
    i = up, up = (i - 1) >> 1
  )
    swap(s, i, up);
}

function pop(s: Space): number {
  const top = s.heap[0],
    n = --s.size;
  s.heap[0] = s.heap[n];
  s.key[0] = s.key[n];
  for (let i = 0; ; ) {
    const l = 2 * i + 1,
      r = l + 1;
    let m = i;
    if (l < n && less(s, l, m)) m = l;
    if (r < n && less(s, r, m)) m = r;
    if (m === i) break;
    swap(s, i, m);
    i = m;
  }
  return top;
}

export function findPath(
  ch: NavGrid,
  p: Vec3,
  q: Vec3,
  work: number = ROUTE.work
): { cells: number[]; found: boolean } {
  const s = ch.space,
    { g, from: FROM, seen } = s,
    to = cellOf(q),
    budget = Math.min(work, ROUTE.work * WORK_CAP);
  const start = nearestOpen(ch, s, p, ROUTE.wade);
  if (start < 0) return { cells: [], found: false };
  const stamp = ++s.stamp;
  s.size = 0;
  g[start] = 0;
  FROM[start] = -1;
  seen[start] = stamp;
  push(s, start, gap(s, start, to));
  let best = start,
    bestH = gap(s, start, to),
    found = false,
    left = budget;
  while (s.size > 0 && left-- > 0) {
    const c = pop(s),
      gc = g[c];
    if (c === to) {
      best = c;
      found = true;
      break;
    }
    const h = gap(s, c, to);
    if (h < bestH) {
      bestH = h;
      best = c;
    }
    const n = stepsOf(ch, c, ch.space.steps);
    for (let i = 0; i < n; i++) {
      const m = ch.space.steps[i];
      if (!ch.open[m] && m !== to) continue;
      const gm =
        gc + gap(s, c, m) * (ch.clear[m] >= ROUTE.offshore ? 1 : ROUTE.hug);
      if (seen[m] === stamp && gm >= g[m]) continue;
      seen[m] = stamp;
      g[m] = gm;
      FROM[m] = c;
      if (s.size < HEAP) push(s, m, gm + ROUTE.greed * gap(s, m, to));
    }
  }
  const cells: number[] = [];
  for (let k = best; k >= 0; k = FROM[k]) cells.push(k);
  return { cells: cells.reverse(), found };
}
