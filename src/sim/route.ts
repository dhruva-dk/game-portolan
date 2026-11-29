import { ROUTE, SHIP } from './tuning.ts';
import { cubeCells, SIDES } from '../planet/cells.ts';
import {
  add,
  distance,
  frameAt,
  normalize,
  scale,
  R,
  type Out3,
  type Vec3,
  XYZ,
} from '../math/sphere.ts';
import type { Depth } from './grounding.ts';

const CLEAR_ROUNDS = 4;
const LINE_STEP = 4;
const STEPS = 8;
const WORK_CAP = 4;
const SPREAD_MIDDLE = 2.5;

export interface NavGrid {
  readonly open: Uint8Array;
  readonly clear: Uint8Array;
  readonly space: Space;
}

interface Space {
  readonly g: Float64Array;
  readonly from: Int32Array;
  readonly seen: Int32Array;
  readonly marks: Int32Array;
  readonly center: Float64Array;
  readonly heap: Int32Array;
  readonly key: Float64Array;
  stamp: number;
  size: number;
  readonly queue: number[];
  readonly looked: Out3;
  readonly spot: Out3;
  readonly steps: Int32Array;
}

const N = ROUTE.n,
  CELLS = 6 * N * N;

const GRID = cubeCells(N),
  cellOf = GRID.cellOf,
  neighbor = GRID.neighbor;
export const cellCenter = GRID.center;

const PROBES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [-1, 1],
  [1, -1],
  [-1, -1],
] as const;

export const navGridOf = (depth: Depth): NavGrid =>
  navGridFrom(measureDepths(depth));

interface MeasuredDepths {
  readonly open: Uint8Array;
  readonly clear: Uint8Array;
}

export function measureDepths(depth: Depth): MeasuredDepths {
  const open = new Uint8Array(CELLS),
    clear = new Uint8Array(CELLS),
    deep = SHIP.draft + ROUTE.open,
    s = ROUTE.probe / R;
  for (let c = 0; c < CELLS; c++) {
    const p = cellCenter(c);
    let ok = depth(p) >= deep;
    if (ok) {
      const { east, north } = frameAt(p);
      for (const [a, b] of PROBES)
        if (
          !(ok =
            depth(normalize(add(add(p, east, a * s), north, b * s))) >= deep)
        )
          break;
    }
    open[c] = ok ? 1 : 0;
  }
  for (let c = 0; c < CELLS; c++) clear[c] = open[c] ? CLEAR_ROUNDS : 0;
  for (let round = 0; round < CLEAR_ROUNDS; round++) {
    for (let c = 0; c < CELLS; c++) {
      if (clear[c] <= round) continue;
      for (let k = 0; k < SIDES; k++)
        if (clear[neighbor(c, k)] === round) {
          clear[c] = round + 1;
          break;
        }
    }
  }
  return { open, clear };
}

export const navGridFrom = (s: MeasuredDepths): NavGrid => ({
  open: s.open,
  clear: s.clear,
  space: space(),
});

export const openAt = (ch: NavGrid, p: Vec3): boolean =>
  ch.open[cellOf(p)] === 1;
export const clearAt = (ch: NavGrid, p: Vec3): number => ch.clear[cellOf(p)];

function clearLine(ch: NavGrid, a: Vec3, b: Vec3, step = LINE_STEP): boolean {
  const looked = ch.space.looked,
    k = Math.max(1, Math.ceil(distance(a, b) / step)),
    need = Math.max(1, Math.min(ROUTE.wide, clearAt(ch, a), clearAt(ch, b)));
  for (let s = 1; s <= k; s++)
    if (
      ch.clear[
        cellOf(
          normalize(add(scale(a, 1 - s / k, looked), b, s / k, looked), looked)
        )
      ] < need
    )
      return false;
  return true;
}

const HEAP = 8 * ROUTE.work * 4 + 1;
const STRIDE = 12;

function space(): Space {
  const center = new Float64Array(CELLS * XYZ);
  for (let c = 0; c < CELLS; c++) center.set(cellCenter(c), XYZ * c);
  return {
    g: new Float64Array(CELLS),
    from: new Int32Array(CELLS),
    seen: new Int32Array(CELLS),
    marks: new Int32Array(CELLS),
    center,
    heap: new Int32Array(HEAP),
    key: new Float64Array(HEAP),
    stamp: 0,
    size: 0,
    queue: [],
    looked: [0, 0, 0],
    spot: [0, 0, 0],
    steps: new Int32Array(STEPS),
  };
}

function nearestOpen(ch: NavGrid, s: Space, p: Vec3, reach: number): number {
  const start = cellOf(p),
    mark = ++s.stamp,
    queue = s.queue;
  if (ch.open[start]) return start;
  queue.length = 0;
  queue.push(start);
  s.marks[start] = mark;
  let best = -1,
    near = Infinity,
    depth = 0,
    end = 1;
  for (let q = 0; q < queue.length; q++) {
    if (q === end) {
      if (best >= 0 || ++depth > reach) break;
      end = queue.length;
    }
    const c = queue[q];
    if (ch.open[c]) {
      const d = gapTo(s, c, p);
      if (d < near) {
        near = d;
        best = c;
      }
      continue;
    }
    for (let k = 0; k < SIDES; k++) {
      const m = neighbor(c, k);
      if (s.marks[m] !== mark) {
        s.marks[m] = mark;
        queue.push(m);
      }
    }
  }
  return best;
}

function gap(s: Space, a: number, b: number): number {
  const C = s.center;
  return (
    R *
    Math.hypot(
      C[3 * a] - C[3 * b],
      C[3 * a + 1] - C[3 * b + 1],
      C[3 * a + 2] - C[3 * b + 2]
    )
  );
}

function gapTo(s: Space, a: number, p: Vec3): number {
  const C = s.center;
  return (
    R * Math.hypot(C[3 * a] - p[0], C[3 * a + 1] - p[1], C[3 * a + 2] - p[2])
  );
}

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

function stepsOf(ch: NavGrid, c: number, out: Int32Array): number {
  let n = 0;
  for (let k = 0; k < SIDES; k++) out[n++] = neighbor(c, k);
  for (let k = SIDES; k < STEPS; k++) {
    const x = neighbor(c, k & 1),
      y = neighbor(c, 2 + ((k >> 1) & 1));
    if (!ch.open[x] || !ch.open[y]) continue;
    const m = neighbor(x, 2 + ((k >> 1) & 1));
    if (gap(ch.space, c, m) > STRIDE) continue;
    out[n++] = m;
  }
  return n;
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

export interface Route {
  readonly cells: readonly number[];
  readonly to: Vec3;
  readonly leg: number;
  readonly repath: number;
  readonly found: boolean;
}

export function course(
  ch: NavGrid,
  at: Vec3,
  want: Vec3,
  route: Route | null,
  dt: number
): { to: Vec3 | null; route: Route | null } {
  const inShallows = !openAt(ch, at);
  if (
    distance(at, want) <= ROUTE.far ||
    (!inShallows && clearLine(ch, at, want, ROUTE.step))
  )
    return { to: null, route: null };
  let r = route && { ...route, repath: route.repath - dt };
  const wait = r || inShallows ? 0 : cellOf(at) % ROUTE.spread;
  if (wait > 0)
    return {
      to: null,
      route: {
        cells: [],
        to: want,
        leg: 0,
        repath: (wait - 0.5) * dt,
        found: false,
      },
    };
  if (!r || r.repath <= 0 || distance(r.to, want) > ROUTE.moved) {
    const { cells, found } = findPath(ch, at, want);
    r = {
      cells,
      to: want,
      leg: Math.min(1, cells.length - 1),
      repath: ROUTE.repath + ((cellOf(at) % ROUTE.spread) - SPREAD_MIDDLE) * dt,
      found,
    };
  }
  const { cells } = r;
  if (cells.length === 0) return { to: null, route: r };
  let leg = r.leg;
  while (
    leg < cells.length - 1 &&
    distance(at, cellCenter(cells[leg], ch.space.spot)) < ROUTE.reached
  )
    leg++;
  let k = leg;
  while (
    !inShallows &&
    k + 1 < cells.length &&
    k < leg + ROUTE.ahead &&
    clearLine(ch, at, cellCenter(cells[k + 1], ch.space.spot), ROUTE.step)
  ) {
    k++;
  }
  return { to: cellCenter(cells[k]), route: { ...r, leg } };
}
