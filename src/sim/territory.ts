import { TERRITORY, SHIP } from './tuning.ts';
import {
  CELLS,
  PLANET_QUANTA,
  areaQuanta,
  cellOf,
  cosTo,
  neighbor,
  trace,
  type ReadCells,
  SIDES,
} from '../planet/cells.ts';
import {
  R,
  add,
  dot,
  length,
  normalize,
  type Vec3,
  SOLID_ANGLE,
} from '../math/sphere.ts';
import { enclose, fenceOf, type Fence } from './enclose.ts';
import type { Cap } from './storm.ts';
import { FNV_OFFSET, fnv, hashText } from '../math/random.ts';

const VANISHING = 1e-12;

type Change =
  | {
      seq: number;
      time: number;
      kind: 'paint';
      ship: number;
      cells: Int32Array;
    }
  | {
      seq: number;
      time: number;
      kind: 'claim';
      ship: number;
      cells: Int32Array;
      loop: number;
    }
  | {
      seq: number;
      time: number;
      kind: 'home';
      ship: number;
      cells: Int32Array;
      at: Vec3;
    }
  | {
      seq: number;
      time: number;
      kind: 'drain';
      ship: number | null;
      cells: Int32Array;
    };

export interface Move {
  id: number;
  from: Vec3;
  to: Vec3;
}

export interface Outcome {
  claimed: { id: number; meters: number }[];
}

type Logged = Change extends infer C
  ? C extends Change
    ? Omit<C, 'seq'>
    : never
  : never;

export interface Territory {
  readonly owner: ReadCells;
  readonly ships: number;
  readonly sides: number;
  readonly teams: readonly number[] | undefined;
  readonly cells: Uint8Array;
  readonly when: Int32Array;
  readonly area: Float64Array;
  readonly walked: Int32Array;
  readonly runs: number[][];
  readonly under: Int32Array;
  readonly way: Vec3[];
  readonly stamp: Int32Array;
  readonly reached: number[];
  readonly log: Change[];
  readonly fence: Fence;
  readonly cosHome: number;
  readonly cosBrush: number;
  readonly lead: number;
  handed: readonly Change[] | null;
  seq: number;
  steps: number;
  stamps: number;
}

export function territoryOf(
  count: number,
  teams?: readonly number[]
): Territory {
  const cells = new Uint8Array(CELLS);
  return {
    owner: cells,
    ships: count,
    sides: teams ? Math.max(-1, ...teams) + 1 : count,
    teams,
    cells,
    when: new Int32Array(CELLS),
    area: new Float64Array(count),
    walked: new Int32Array(count).fill(TERRITORY.grace + 1),
    runs: Array.from({ length: count }, () => []),
    under: new Int32Array(count).fill(-1),
    way: Array.from({ length: count }, () => [0, 0, 0]),
    stamp: new Int32Array(CELLS),
    reached: [],
    log: [],
    fence: fenceOf(),
    cosHome: Math.cos(TERRITORY.home / R),
    cosBrush: Math.cos(TERRITORY.brush / R),
    lead: (SHIP.length / 2 + TERRITORY.ahead - TERRITORY.brush) / R,
    handed: null,
    seq: 0,
    steps: 0,
    stamps: 0,
  };
}

function brushAt(t: Territory, id: number, from: Vec3, to: Vec3): Vec3 {
  const d = add(to, from, -1),
    along = add(d, to, -dot(d, to)),
    l = length(along);
  if (l > VANISHING) t.way[id] = [along[0] / l, along[1] / l, along[2] / l];
  return normalize(add(to, t.way[id], t.lead));
}

function logged(t: Territory, c: Logged) {
  const { log } = t;
  let gone = 0;
  while (gone < log.length && log[gone].time <= c.time - TERRITORY.kept) gone++;
  if (gone) log.splice(0, gone);
  log.push({ ...c, seq: ++t.seq });
  t.handed = null;
}

function set(t: Territory, c: number, to: number) {
  const from = t.cells[c],
    a = areaQuanta(c);
  if (from) t.area[from - 1] -= a;
  if (to) t.area[to - 1] += a;
  t.cells[c] = to;
}

function round(t: Territory, at: Vec3, cos: number) {
  const { reached, stamp } = t;
  const first = cellOf(at),
    s = ++t.stamps;
  reached.length = 0;
  reached.push(first);
  stamp[first] = s;
  for (let k = 0; k < reached.length; k++)
    for (let d = 0; d < SIDES; d++) {
      const n = neighbor(reached[k], d);
      if (stamp[n] === s || cosTo(n, at) < cos) continue;
      stamp[n] = s;
      reached.push(n);
    }
}

function home(t: Territory, id: number, at: Vec3, time: number) {
  const u = normalize(at);
  round(t, u, t.cosHome);
  const cells = t.reached.filter(
    (c) => t.cells[c] === 0 || t.cells[c] === id + 1
  );
  for (const c of cells) {
    set(t, c, id + 1);
    t.when[c] = 0;
  }
  logged(t, {
    kind: 'home',
    time,
    ship: id,
    cells: Int32Array.from(cells),
    at: u,
  });
}

const mate = (t: Territory, id: number, o: number) =>
  !!t.teams && o !== 0 && o !== id + 1 && t.teams[o - 1] === t.teams[id];

function paint(t: Territory, id: number, at: Vec3, painted: number[]): boolean {
  const { cells, when } = t;
  const me = id + 1,
    now = t.walked[id],
    old = now - TERRITORY.grace;
  let met = false;
  round(t, at, t.cosBrush);
  for (const c of t.reached) {
    if (cells[c] === me) {
      met ||= when[c] < old;
      continue;
    }
    if (mate(t, id, cells[c])) {
      met = true;
      continue;
    }
    set(t, c, me);
    when[c] = now;
    t.runs[id].push(c);
    painted.push(c);
    for (let d = 0; d < SIDES && !met; d++) {
      const n = neighbor(c, d);
      met = (cells[n] === me && when[n] < old) || mate(t, id, cells[n]);
    }
  }
  return met;
}

function claim(t: Territory, id: number, time: number): number {
  const me = id + 1,
    before = t.area[id];
  const run = t.runs[id].filter((c) => t.cells[c] === me);
  t.runs[id] = [];
  if (!run.length) return 0;
  const { cells, loop } = enclose(
    t.fence,
    t.cells,
    me,
    run,
    t.teams && ((o) => mate(t, id, o))
  );
  if (cells.length === loop) return 0;
  for (let k = loop; k < cells.length; k++) {
    set(t, cells[k], me);
    t.when[cells[k]] = 0;
  }
  logged(t, { kind: 'claim', time, ship: id, cells, loop });
  return ((t.area[id] - before) / PLANET_QUANTA) * SOLID_ANGLE * R * R;
}

function sweep(t: Territory, cap: Cap, time: number) {
  if (cap.radius >= Math.PI) return;
  const cos = Math.cos(cap.radius),
    lost: number[] = [];
  for (let c = 0; c < CELLS; c++) {
    if (t.cells[c] && cosTo(c, cap.center) < cos) {
      lost.push(c);
      set(t, c, 0);
    }
  }
  if (lost.length)
    logged(t, {
      kind: 'drain',
      time,
      ship: null,
      cells: Int32Array.from(lost),
    });
}

export function beginTerritory(
  t: Territory,
  starts: readonly (Vec3 | null)[],
  time: number
) {
  starts.forEach((at, id) => {
    if (!at) return;
    home(t, id, at, time);
    t.under[id] = cellOf(at);
  });
}

export function stepTerritory(
  t: Territory,
  moves: readonly Move[],
  time: number,
  cap: Cap
): Outcome {
  const outcome: Outcome = { claimed: [] },
    walk: number[] = [];
  for (const { id, from, to } of [...moves].sort((a, b) => a.id - b.id)) {
    const c0 = t.under[id] < 0 ? cellOf(from) : t.under[id],
      c1 = cellOf(to);
    walk.length = 0;
    walk.push(c0);
    trace(normalize(from), c0, normalize(to), c1, walk);
    t.under[id] = c1;
    t.walked[id] += walk.length - 1;
    const painted: number[] = [];
    const met = paint(
      t,
      id,
      brushAt(t, id, normalize(from), normalize(to)),
      painted
    );
    if (painted.length)
      logged(t, {
        kind: 'paint',
        time,
        ship: id,
        cells: Int32Array.from(painted),
      });
    if (!met) continue;
    const meters = claim(t, id, time);
    if (meters > 0) outcome.claimed.push({ id, meters });
  }
  if (++t.steps % TERRITORY.sweep === 0) sweep(t, cap, time);
  return outcome;
}

export function sinkTerritory(t: Territory, id: number, time: number) {
  const me = id + 1,
    cells: number[] = [];
  t.runs[id] = [];
  for (let c = t.cells.indexOf(me); c >= 0; c = t.cells.indexOf(me, c + 1)) {
    cells.push(c);
    set(t, c, 0);
  }
  t.under[id] = -1;
  t.way[id] = [0, 0, 0];
  logged(t, { kind: 'drain', time, ship: id, cells: Int32Array.from(cells) });
}

export const ownerAt = (t: Territory, p: Vec3) => t.cells[cellOf(p)] - 1;

export function teamAt(t: Territory, p: Vec3) {
  const o = t.cells[cellOf(p)] - 1;
  return o < 0 ? -1 : (t.teams?.[o] ?? o);
}

export const shareOf = (t: Territory, id: number) => t.area[id] / PLANET_QUANTA;

export function teamShare(t: Territory, id: number) {
  const { teams, area } = t;
  if (!teams) return area[id] / PLANET_QUANTA;
  let all = 0;
  for (let k = 0; k < t.ships; k++) if (teams[k] === teams[id]) all += area[k];
  return all / PLANET_QUANTA;
}

export const holds = (t: Territory, id: number) => t.area[id] > 0;

export function inside(t: Territory, cap: Cap): number[] {
  const kept = new Array<number>(t.sides).fill(0),
    whole = cap.radius >= Math.PI,
    cos = Math.cos(cap.radius);
  let all = 0;
  for (let c = 0; c < CELLS; c++) {
    if (!whole && cosTo(c, cap.center) < cos) continue;
    const a = areaQuanta(c),
      o = t.cells[c] - 1;
    all += a;
    if (o >= 0) kept[t.teams?.[o] ?? o] += a;
  }
  const shares: number[] = [];
  for (const k of kept) shares.push(all > 0 ? k / all : 0);
  return shares;
}

export const changesOf = (t: Territory): readonly Change[] =>
  (t.handed ??= t.log.slice());

export const lastChange = (t: Territory) => t.seq;

export function territoryHash(t: Territory): string {
  let h = FNV_OFFSET;
  for (let c = 0; c < CELLS; c++) h = fnv(fnv(h, t.cells[c]), t.when[c]);
  return hashText(h);
}
