import {
  CELLS,
  N,
  PLANET_QUANTA,
  areaQuanta,
  centerOf,
  columnOf,
  faceOf,
  neighbor,
  rowOf,
  SIDES,
  LAST_SIDE,
} from '../cells.ts';
import { smoothstep, CATMULL_ROM } from '../../math/scalar.ts';
import { R, faceUV, type Vec3, CUBE_FACES, XYZ } from '../../math/sphere.ts';

const FIRST_KEYS = 4096;
const MOST_TAPS = 32;
const GRID_TAPS = 16;
const TAP_SPAN = 4;
const FOLD_WORDS = 5;
const CORNER_GAIN = 4;
const CORNER_TAPS = 3;

const AREA_M2 = (4 * Math.PI * R * R) / PLANET_QUANTA;
export const areaOf = (c: number) => areaQuanta(c) * AREA_M2;
export const CELL = (R * Math.PI) / 2 / N;

export function centersOf(): Float64Array {
  const table = new Float64Array(XYZ * CELLS);
  for (let c = 0; c < CELLS; c++) table.set(centerOf(c), XYZ * c);
  return table;
}

function arc(p: Float64Array, a: number, b: number): number {
  const dx = p[3 * a] - p[3 * b],
    dy = p[3 * a + 1] - p[3 * b + 1],
    dz = p[3 * a + 2] - p[3 * b + 2];
  return (
    2 * R * Math.asin(Math.min(1, Math.sqrt(dx * dx + dy * dy + dz * dz) / 2))
  );
}

interface Heap {
  key: Float64Array;
  val: Int32Array;
  n: number;
  top: number;
}

export const heap = (): Heap => ({
  key: new Float64Array(FIRST_KEYS),
  val: new Int32Array(FIRST_KEYS),
  n: 0,
  top: 0,
});

export function heapPush(h: Heap, k: number, v: number): void {
  if (h.n === h.key.length) {
    const k2 = new Float64Array(h.n * 2),
      v2 = new Int32Array(h.n * 2);
    k2.set(h.key);
    v2.set(h.val);
    h.key = k2;
    h.val = v2;
  }
  const { key, val } = h;
  let i = h.n++;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (key[p] <= k) break;
    key[i] = key[p];
    val[i] = val[p];
    i = p;
  }
  key[i] = k;
  val[i] = v;
}

export function heapPop(h: Heap): number {
  const { key, val } = h;
  const v = val[0];
  h.top = key[0];
  const n = --h.n,
    k = key[n],
    x = val[n];
  let i = 0;
  for (;;) {
    let c = 2 * i + 1;
    if (c >= n) break;
    if (c + 1 < n && key[c + 1] < key[c]) c++;
    if (key[c] >= k) break;
    key[i] = key[c];
    val[i] = val[c];
    i = c;
  }
  key[i] = k;
  val[i] = x;
  return v;
}

export function seaLevel(field: Float32Array, share: number): number {
  const order = Int32Array.from({ length: CELLS }, (_, c) => c).sort(
    (a, b) => field[a] - field[b]
  );
  const wet = (1 - share) * PLANET_QUANTA;
  let sum = 0;
  for (const c of order) {
    sum += areaQuanta(c);
    if (sum >= wet) return field[c];
  }
  return field[order[CELLS - 1]];
}

export function shoreOf(
  p: Float64Array,
  field: ArrayLike<number>,
  level: number
): Float32Array {
  const dist = new Float64Array(CELLS).fill(Infinity),
    src = new Float64Array(XYZ * CELLS),
    h = heap();
  const from = (c: number, x: number, y: number, z: number) => {
    const dx = p[3 * c] - x,
      dy = p[3 * c + 1] - y,
      dz = p[3 * c + 2] - z;
    return (
      2 * R * Math.asin(Math.min(1, Math.sqrt(dx * dx + dy * dy + dz * dz) / 2))
    );
  };
  const take = (c: number, x: number, y: number, z: number, d: number) => {
    dist[c] = d;
    src[3 * c] = x;
    src[3 * c + 1] = y;
    src[3 * c + 2] = z;
    heapPush(h, d, c);
  };
  for (let c = 0; c < CELLS; c++) {
    const wet = field[c] < level;
    for (let k = 0; k < SIDES; k++) {
      const n = neighbor(c, k);
      if (field[n] < level === wet) continue;
      const t = (level - field[c]) / (field[n] - field[c]);
      let x = p[3 * c] + t * (p[3 * n] - p[3 * c]),
        y = p[3 * c + 1] + t * (p[3 * n + 1] - p[3 * c + 1]);
      let z = p[3 * c + 2] + t * (p[3 * n + 2] - p[3 * c + 2]);
      const l = Math.hypot(x, y, z);
      x /= l;
      y /= l;
      z /= l;
      const d = from(c, x, y, z);
      if (d < dist[c]) take(c, x, y, z, d);
    }
  }
  while (h.n) {
    const c = heapPop(h);
    if (h.top > dist[c]) continue;
    const x = src[3 * c],
      y = src[3 * c + 1],
      z = src[3 * c + 2];
    for (let k = 0; k < SIDES; k++) {
      const n = neighbor(c, k),
        d = from(n, x, y, z);
      if (d < dist[n]) take(n, x, y, z, d);
    }
  }
  return Float32Array.from({ length: CELLS }, (_, c) =>
    field[c] < level ? dist[c] : -dist[c]
  );
}

export function components(mask: Uint8Array): {
  part: Int32Array;
  area: number[];
} {
  const part = new Int32Array(CELLS).fill(-1),
    area: number[] = [],
    stack: number[] = [];
  for (let s = 0; s < CELLS; s++) {
    if (!mask[s] || part[s] >= 0) continue;
    const id = area.length;
    let a = 0;
    part[s] = id;
    stack.push(s);
    while (stack.length) {
      const c = stack.pop()!;
      a += areaOf(c);
      for (let k = 0; k < SIDES; k++) {
        const n = neighbor(c, k);
        if (mask[n] && part[n] < 0) {
          part[n] = id;
          stack.push(n);
        }
      }
    }
    area.push(a);
  }
  return { part, area };
}

export function disc(
  p: Float64Array,
  c: number,
  radius: number,
  seen: Int32Array,
  mark: number,
  visit: (n: number) => void
) {
  const stack = [c];
  seen[c] = mark;
  while (stack.length) {
    const x = stack.pop()!;
    visit(x);
    for (let k = 0; k < SIDES; k++) {
      const n = neighbor(x, k);
      if (seen[n] !== mark && arc(p, n, c) <= radius) {
        seen[n] = mark;
        stack.push(n);
      }
    }
  }
}

export interface Taps {
  cell: Int32Array;
  weight: Float64Array;
  n: number;
  readonly wu: Float64Array;
  readonly wv: Float64Array;
}
export const taps = (): Taps => ({
  cell: new Int32Array(MOST_TAPS),
  weight: new Float64Array(MOST_TAPS),
  n: GRID_TAPS,
  wu: new Float64Array(TAP_SPAN),
  wv: new Float64Array(TAP_SPAN),
});

function catmullRom(t: number, w: Float64Array) {
  const t2 = t * t,
    t3 = t2 * t;
  w[0] = 0.5 * (-t3 + 2 * t2 - t);
  w[1] =
    0.5 * (CATMULL_ROM[1][0] * t3 + CATMULL_ROM[1][1] * t2 + CATMULL_ROM[1][3]);
  w[2] =
    0.5 *
    (CATMULL_ROM[2][0] * t3 + CATMULL_ROM[2][1] * t2 + CATMULL_ROM[2][2] * t);
  w[3] = 0.5 * (t3 - t2);
}

function edgeOf(f: number, s: number, k: number): number {
  const rim = s === 0 || s === 2 ? 0 : N - 1;
  return f * N * N + (s < 2 ? k * N + rim : rim * N + k);
}

function foldTable(): Int32Array {
  const fold = new Int32Array(CUBE_FACES * SIDES * FOLD_WORDS);
  for (let f = 0; f < CUBE_FACES; f++)
    for (let s = 0; s < SIDES; s++) {
      const a = neighbor(edgeOf(f, s, 0), s),
        b = neighbor(edgeOf(f, s, 1), s),
        o = FOLD_WORDS * (SIDES * f + s),
        rows = +(columnOf(a) === columnOf(b));
      fold.set(
        [
          faceOf(a),
          rows,
          rows ? rowOf(b) - rowOf(a) : columnOf(b) - columnOf(a),
          rows ? rowOf(a) : columnOf(a),
          rows ? columnOf(a) : rowOf(a),
        ],
        o
      );
    }
  return fold;
}

const FOLD = foldTable();

function unfold(f: number, i: number, j: number, s: number): number {
  const o = FOLD_WORDS * (SIDES * f + s),
    depth = s === 0 ? -1 - i : s === 1 ? i - N : s === 2 ? -1 - j : j - N;
  const along = FOLD[o + 3] + FOLD[o + 2] * (s < 2 ? j : i),
    across = FOLD[o + 4] === 0 ? depth : N - 1 - depth;
  return FOLD[o + 1]
    ? past(FOLD[o], across, along)
    : past(FOLD[o], along, across);
}

function past(f: number, i: number, j: number): number {
  if (i >= 0 && i < N && j >= 0 && j < N) return f * N * N + j * N + i;
  return unfold(f, i, j, i < 0 ? 0 : i >= N ? 1 : j < 0 ? 2 : LAST_SIDE);
}

export function locate(p: Vec3, at: Taps): void {
  const { face, u, v } = faceUV(p);
  const x = (u + 1) * 0.5 * N - 0.5,
    y = (v + 1) * 0.5 * N - 0.5;
  const i = Math.floor(x),
    j = Math.floor(y);
  const { wu, wv } = at;
  catmullRom(x - i, wu);
  catmullRom(y - j, wv);
  at.n = GRID_TAPS;
  if (i >= 1 && i < N - 2 && j >= 1 && j < N - 2) {
    for (let b = 0; b < TAP_SPAN; b++)
      for (let a = 0; a < TAP_SPAN; a++) {
        const k = TAP_SPAN * b + a;
        at.cell[k] = face * N * N + (j + b - 1) * N + i + a - 1;
        at.weight[k] = wu[a] * wv[b];
      }
    return;
  }
  const du = Math.min(x + 0.5, N - 0.5 - x),
    dv = Math.min(y + 0.5, N - 0.5 - y);
  const first = du + dv > 0 ? dv / (du + dv) : 0.5;
  for (let b = 0; b < TAP_SPAN; b++)
    for (let a = 0; a < TAP_SPAN; a++) {
      const k = TAP_SPAN * b + a,
        ci = i + a - 1,
        cj = j + b - 1,
        w = wu[a] * wv[b];
      if ((ci >= 0 && ci < N) || (cj >= 0 && cj < N)) {
        at.cell[k] = past(face, ci, cj);
        at.weight[k] = w;
        continue;
      }
      at.cell[k] = unfold(face, ci, cj, ci < 0 ? 0 : 1);
      at.weight[k] = w * first;
      at.cell[at.n] = unfold(face, ci, cj, cj < 0 ? 2 : LAST_SIDE);
      at.weight[at.n++] = w * (1 - first);
    }
  const corner = 1 - smoothstep(0, 0.5, Math.hypot(du, dv));
  if (corner > 0) cornerTaps(face, x < N / 2, y < N / 2, corner, at);
}

const MID = [9 / 16, -1 / 16] as const;
function cornerTaps(
  f: number,
  lowU: boolean,
  lowV: boolean,
  share: number,
  at: Taps
) {
  for (let k = 0; k < at.n; k++) at.weight[k] *= 1 - share;
  for (let b = 0; b < 2; b++)
    for (let a = 0; a < 2; a++) {
      const own = lowU ? a : N - 1 - a,
        row = lowV ? b : N - 1 - b,
        w = (share * CORNER_GAIN * MID[a] * MID[b]) / CORNER_TAPS;
      const out = lowU ? -1 - a : N + a,
        outRow = lowV ? -1 - b : N + b;
      at.cell[at.n] = past(f, own, row);
      at.cell[at.n + 1] = past(f, out, row);
      at.cell[at.n + 2] = past(f, own, outRow);
      for (let k = 0; k < CORNER_TAPS; k++) at.weight[at.n++] = w;
    }
}

export function between(values: ArrayLike<number>, at: Taps): number {
  let v = 0;
  for (let k = 0; k < at.n; k++) v += values[at.cell[k]] * at.weight[k];
  return v;
}
