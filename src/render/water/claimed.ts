import type { Sea } from '../snapshot.ts';
import {
  CELLS,
  N,
  cellOf,
  columnOf,
  faceOf,
  rowOf,
  wrapped,
  type ReadCells,
} from '../../planet/cells.ts';
import { cursorOf, readSea, type Cursor } from './cursor.ts';
import {
  around,
  count,
  edged,
  kept,
  sharesOf,
  spread,
  whole,
  windowOf,
  type Shares,
} from './shares.ts';
import { CUBE_FACES } from '../../math/sphere.ts';
import { RGBA, UNORM8 } from '../../math/scalar.ts';

const LONG_AGO = 1e6;
const WHOLE_EACH = 4;
const EPOCH_STEPS = 3;
const WINDOWS_EACH = 16;
const COUNTS_EACH = 32;
const NEAR_EACH = 8;
const ODD_RING_STEPS = 4;
const EVEN_RING_STEPS = 8;
const OWNED_LONGEST = 3.2;
const OWNED_SHORTEST = 0.7;
const OWNED_PER_RING = 0.022;
const DRAINED_LONGEST = 2.8;
const DRAINED_SHORTEST = 1.6;
const DRAINED_PER_RING = 0.015;
const DRAINED_LAG = 0.3;

export const HOLD = 8;
export const SIDE = N + 2;
const TILE = SIDE * SIDE;
export const WORDS = 6 * TILE;

const slotOf = (c: number) =>
  faceOf(c) * TILE + (rowOf(c) + 1) * SIDE + columnOf(c) + 1;
function apron(): ReadonlyMap<number, readonly number[]> {
  const shared = new Map<number, number[]>();
  for (let f = 0; f < CUBE_FACES; f++) {
    for (let k = -1; k <= N; k++) {
      for (const [i, j] of [
        [k, -1],
        [k, N],
        [-1, k],
        [N, k],
      ] as const) {
        const c = wrapped(f, i, j),
          list = shared.get(c) ?? [];
        const slot = f * TILE + (j + 1) * SIDE + i + 1;
        if (!list.includes(slot)) list.push(slot);
        shared.set(c, list);
      }
    }
  }
  return shared;
}
const APRON = apron();

interface Shift {
  cells: ReadCells;
  owner: number | Uint8Array;
  time: number;
  from: ReadCells | null;
}

const SLICE = 1 << 11;
export const SLICES = 30;

interface Settling {
  until: number;
  cells: Int32Array;
}

export interface Claimed {
  readonly slices: number;
  readonly unclaimed: Uint8Array;
  readonly cells: Uint8Array;
  readonly words: Uint32Array;
  readonly reveal: Float32Array;
  readonly gpuCells: Uint32Array;
  readonly gpuReveal: Float32Array;
  readonly shares: Shares;
  readonly mark: Int32Array;
  readonly seen: Int32Array;
  readonly list: Int32Array;
  readonly queue: Int32Array;
  readonly dirty: Int32Array;
  readonly isDirty: Uint8Array;
  dirtyCount: number;
  epoch: number;
  readonly settling: Settling[];
  settled: number;
  readonly pending: Shift[];
  job: Generator<void, void, void> | null;
  now: number;
  used: number;
  spent: number;
  whole: boolean;
  readonly lo: number[];
  readonly hi: number[];
  readonly ranges: [number, number][];
  left: number;
  readonly painted: number[];
  readonly painters: number[];
  paintedAt: number;
  readonly cursor: Cursor;
}

export function claimedOf(slices = SLICES): Claimed {
  const unclaimed = new Uint8Array(CELLS);
  const cells = new Uint8Array(CELLS * RGBA);
  const words = new Uint32Array(cells.buffer);
  const reveal = new Float32Array(CELLS).fill(-LONG_AGO);
  const gpuCells = new Uint32Array(WORDS),
    gpuReveal = new Float32Array(WORDS).fill(-LONG_AGO);
  const shares = sharesOf(cells);
  const mark = new Int32Array(CELLS),
    seen = new Int32Array(CELLS),
    list = new Int32Array(CELLS),
    queue = new Int32Array(CELLS);
  const dirty = new Int32Array(CELLS),
    isDirty = new Uint8Array(CELLS);
  return {
    slices,
    unclaimed,
    cells,
    words,
    reveal,
    gpuCells,
    gpuReveal,
    shares,
    mark,
    seen,
    list,
    queue,
    dirty,
    isDirty,
    dirtyCount: 0,
    epoch: 0,
    settling: [],
    settled: 0,
    pending: [],
    job: null,
    now: 0,
    used: 0,
    spent: 0,
    whole: false,
    lo: new Array<number>(CUBE_FACES),
    hi: new Array<number>(CUBE_FACES),
    ranges: Array.from({ length: CUBE_FACES }, (): [number, number] => [0, 0]),
    left: 0,
    painted: [],
    painters: [],
    paintedAt: 0,
    cursor: cursorOf(),
  };
}

function touch(k: Claimed, c: number): void {
  if (k.isDirty[c]) return;
  k.isDirty[c] = 1;
  k.dirty[k.dirtyCount++] = c;
}

function listWindow(
  k: Claimed,
  c: number,
  e: number,
  n: number,
  out: Int32Array
): number {
  const mark = k.mark;
  for (const x of windowOf(k.shares, c)) {
    if (mark[x] === e) mark[x] = e + 1;
    else if (mark[x] !== e + 1 && mark[x] !== e + 2) mark[x] = e + 2;
    else continue;
    out[n++] = x;
  }
  return n;
}

function boundary(k: Claimed, c: number, e: number): boolean {
  for (const x of around(k.shares, c))
    if (k.mark[x] !== e && k.mark[x] !== e + 1) return true;
  return false;
}

function tick(k: Claimed, n: number): boolean {
  if ((k.spent += n) < SLICE) return false;
  k.spent = 0;
  return true;
}

function* loading(k: Claimed, owner: ReadCells): Generator<void, void, void> {
  const { cells, shares, reveal, list, queue, gpuCells, words } = k;
  let n = 0;
  for (let c = 0; c < CELLS; c++) {
    cells[c * 4] = cells[c * 4 + 1] = owner[c];
    cells[c * 4 + 2] = cells[c * 4 + 3] = UNORM8;
    whole(shares, c);
    reveal[c] = -LONG_AGO;
    if (owner[c]) list[n++] = c;
    if (tick(k, 1 / WHOLE_EACH)) yield;
  }
  const e = ++k.epoch * EPOCH_STEPS;
  let m = 0;
  for (let j = 0; j < n; j++) {
    m = listWindow(k, list[j], e, m, queue);
    if (tick(k, WINDOWS_EACH)) yield;
  }
  for (let j = 0; j < m; j++) {
    cells[queue[j] * 4 + 2] = cells[queue[j] * 4 + 3] = count(shares, queue[j]);
    if (tick(k, COUNTS_EACH)) yield;
  }
  k.gpuReveal.fill(-LONG_AGO);
  for (let c = 0; c < CELLS; c++) {
    gpuCells[slotOf(c)] = words[c];
    if (tick(k, 1 / WHOLE_EACH)) yield;
  }
  for (const [c, slots] of APRON) for (const s of slots) gpuCells[s] = words[c];
  k.whole = true;
}

function load(k: Claimed, owner: ReadCells): void {
  [k.settling.length, k.settled, k.pending.length] = [0, 0, 0];
  for (let j = 0; j < k.dirtyCount; j++) k.isDirty[k.dirty[j]] = 0;
  k.dirtyCount = 0;
  k.job = loading(k, owner);
}

function* changing(
  k: Claimed,
  { cells: changed, owner, time, from }: Shift
): Generator<void, void, void> {
  if (!changed.length) return;
  const { cells, shares, reveal, mark, seen, list, queue } = k;
  const e = ++k.epoch * EPOCH_STEPS;
  for (let j = 0; j < changed.length; j++) mark[changed[j]] = e;
  let nbCount = 0,
    nl = 0;
  for (let j = 0; j < changed.length; j++) {
    const c = changed[j];
    if (boundary(k, c, e)) {
      queue[nbCount++] = c;
      nl = listWindow(k, c, e, nl, list);
    }
    if (tick(k, 1)) yield;
  }
  const inside = (x: number) => mark[x] === e || mark[x] === e + 1;
  for (let j = 0; j < changed.length; j++) {
    const c = changed[j],
      was = cells[c * 4],
      to = typeof owner === 'number' ? owner : owner[j];
    cells[c * 4 + 1] = was;
    cells[c * 4 + 3] = cells[c * 4 + 2];
    const near = mark[c] === e + 1 && was !== to;
    if (near) spread(shares, c, was, to, inside);
    cells[c * 4] = to;
    cells[c * 4 + 2] = UNORM8;
    whole(shares, c);
    touch(k, c);
    if (tick(k, near ? NEAR_EACH : 1)) yield;
  }
  for (let j = 0; j < nl; j++) {
    const c = list[j];
    if (mark[c] !== e + 2) continue;
    cells[c * 4 + 1] = cells[c * 4];
    cells[c * 4 + 3] = cells[c * 4 + 2];
    touch(k, c);
  }
  for (let j = 0; j < nl; j++) {
    const x = list[j],
      again = inside(x) || edged(x);
    cells[x * 4 + 2] = again ? count(shares, x) : kept(shares, x);
    if (tick(k, again ? NEAR_EACH : 1)) yield;
  }

  let head = 0,
    tail = 0;
  if (from) {
    for (let j = 0; j < from.length; j++) {
      const c = from[j];
      if (!inside(c) || seen[c] === e) continue;
      seen[c] = e;
      reveal[c] = 0;
      queue[tail++] = c;
    }
  }
  if (tail === 0) {
    for (let j = 0; j < nbCount; j++) {
      seen[queue[j]] = e;
      reveal[queue[j]] = 0;
    }
    tail = nbCount;
  }
  let layer = 0;
  while (head < tail) {
    const stop = tail,
      steps = ++layer & 1 ? ODD_RING_STEPS : EVEN_RING_STEPS;
    for (; head < stop; head++) {
      const n = around(shares, queue[head]);
      for (let s = 0; s < steps; s++) {
        const x = n[s];
        if (!inside(x) || seen[x] === e) continue;
        seen[x] = e;
        reveal[x] = layer;
        queue[tail++] = x;
      }
      if (tick(k, 2)) yield;
    }
  }
  for (let pass = 0; pass < 2; pass++) {
    for (let j = 0; j < tail; j++) {
      const c = queue[j];
      let sum = reveal[c],
        n = 1;
      for (const x of around(shares, c)) {
        if (seen[x] !== e) continue;
        sum += reveal[x];
        n++;
      }
      reveal[c] = sum / n;
      if (tick(k, 1)) yield;
    }
  }
  let t0 = Math.max(time, k.now);
  const far = Math.max(1, layer - 1);
  const span = owner
    ? Math.min(OWNED_LONGEST, OWNED_SHORTEST + far * OWNED_PER_RING)
    : Math.min(DRAINED_LONGEST, DRAINED_SHORTEST + far * DRAINED_PER_RING);
  if (!owner) t0 += DRAINED_LAG;
  for (let j = 0; j < nl; j++)
    if (mark[list[j]] === e + 2)
      reveal[list[j]] = Math.max(reveal[list[j]], t0);
  for (let j = 0; j < changed.length; j++) {
    const c = changed[j];
    reveal[c] = t0 + (span * (seen[c] === e ? reveal[c] : far)) / far;
    if (tick(k, 1)) yield;
  }
  const all = new Int32Array(changed.length + nl);
  all.set(changed);
  all.set(list.subarray(0, nl), changed.length);
  k.settling.push({ until: t0 + span + HOLD, cells: all });
}

function settle(k: Claimed, most: number): number {
  const { settling, reveal, cells } = k;
  let n = 0;
  while (settling.length && settling[0].until <= k.now && n < most) {
    const s = settling[0].cells;
    for (; k.settled < s.length && n < most; k.settled++, n++) {
      const c = s[k.settled];
      if (reveal[c] > k.now - HOLD) continue;
      cells[c * 4 + 1] = cells[c * 4];
      cells[c * 4 + 3] = cells[c * 4 + 2];
      touch(k, c);
    }
    if (k.settled < s.length) break;
    settling.shift();
    k.settled = 0;
  }
  return n;
}

function spend(k: Claimed, slice: (k: Claimed, most: number) => number): void {
  for (let n = SLICE; n === SLICE && k.left > 0; )
    if ((n = slice(k, SLICE)) > 0) k.left--;
}

function put(k: Claimed, s: number, c: number): void {
  k.gpuCells[s] = k.words[c];
  k.gpuReveal[s] = k.reveal[c];
  const f = Math.floor(s / TILE);
  k.lo[f] = Math.min(k.lo[f], s);
  k.hi[f] = Math.max(k.hi[f], s);
}

function flush(k: Claimed, most: number): number {
  let n = 0;
  for (; k.dirtyCount > 0 && n < most; n++) {
    const c = k.dirty[--k.dirtyCount];
    k.isDirty[c] = 0;
    put(k, slotOf(c), c);
    const i = columnOf(c),
      j = rowOf(c);
    if (i === 0 || j === 0 || i === N - 1 || j === N - 1)
      for (const s of APRON.get(c) ?? []) put(k, s, c);
  }
  return n;
}

function paint(k: Claimed): void {
  if (!k.painted.length) return;
  const cells = Int32Array.from(k.painted);
  k.pending.push({
    cells,
    owner: Uint8Array.from(k.painters),
    time: k.paintedAt,
    from: cells,
  });
  k.painted.length = k.painters.length = 0;
}

export function follow(k: Claimed, sea: Sea | undefined): boolean {
  const { fresh, missed, from } = readSea(k.cursor, sea);
  if (fresh || missed) {
    load(k, sea?.owner ?? k.unclaimed);
    return true;
  }
  if (!sea) return false;
  for (let i = from; i < sea.changes.length; i++) {
    const change = sea.changes[i];
    if (change.kind === 'paint') {
      for (let j = 0; j < change.cells.length; j++) {
        k.painted.push(change.cells[j]);
        k.painters.push(change.ship + 1);
      }
      k.paintedAt = change.time;
      continue;
    }
    paint(k);
    if (change.kind === 'claim') {
      const loop = change.cells;
      const from = Int32Array.from({ length: change.loop }, (_, j) => loop[j]);
      k.pending.push({
        cells: change.cells,
        owner: change.ship + 1,
        time: change.time,
        from,
      });
    } else if (change.kind === 'home') {
      k.pending.push({
        cells: change.cells,
        owner: change.ship + 1,
        time: change.time,
        from: Int32Array.of(cellOf(change.at)),
      });
    } else if (change.kind === 'drain') {
      k.pending.push({
        cells: change.cells,
        owner: 0,
        time: change.time,
        from: null,
      });
    }
  }
  paint(k);
  return false;
}

export function work(
  k: Claimed,
  clock: number
): readonly (readonly [start: number, end: number])[] {
  k.now = clock;
  k.lo.fill(WORDS);
  k.hi.fill(-1);
  k.left = k.slices;
  for (;;) {
    if (!k.job) spend(k, flush);
    if (k.left <= 0 || (!k.job && !k.pending.length)) break;
    const job = (k.job ??= changing(k, k.pending.shift()!));
    let done = false;
    while (!done && k.left > 0) {
      k.left--;
      done = !!job.next().done;
    }
    if (done) k.job = null;
  }
  if (!k.job) {
    spend(k, settle);
    spend(k, flush);
  }
  k.used = k.slices - k.left;
  for (let f = 0; f < CUBE_FACES; f++) {
    k.ranges[f][0] = k.whole ? f * TILE : k.hi[f] < 0 ? 0 : k.lo[f];
    k.ranges[f][1] = k.whole ? (f + 1) * TILE : k.hi[f] < 0 ? 0 : k.hi[f] + 1;
  }
  k.whole = false;
  return k.ranges;
}

export const idle = (k: Claimed): boolean =>
  !k.job && !k.pending.length && k.dirtyCount === 0;

export const ownerOf = (k: Claimed, c: number): number => k.cells[c * 4];

export const shareAt = (k: Claimed, c: number): number => k.cells[c * 4 + 2];
