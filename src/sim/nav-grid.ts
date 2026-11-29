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
export const STEPS = 8;

export interface NavGrid {
  readonly open: Uint8Array;
  readonly clear: Uint8Array;
  readonly space: Space;
}

export interface Space {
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

const N = ROUTE.n;
export const CELLS = 6 * N * N;

const GRID = cubeCells(N);
export const cellOf = GRID.cellOf;
const neighbor = GRID.neighbor;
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

export function clearLine(
  ch: NavGrid,
  a: Vec3,
  b: Vec3,
  step = LINE_STEP
): boolean {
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

export const HEAP = 8 * ROUTE.work * 4 + 1;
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

export function nearestOpen(
  ch: NavGrid,
  s: Space,
  p: Vec3,
  reach: number
): number {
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

export function gap(s: Space, a: number, b: number): number {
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

export function stepsOf(ch: NavGrid, c: number, out: Int32Array): number {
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
