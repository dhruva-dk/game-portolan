import { N, beyond, columnOf, faceOf, rowOf } from '../../planet/cells.ts';
import { MIN_SHARE, SIGMA, FLAT, WIN } from './tuning.ts';
import { RGBA, UNORM8 } from '../../math/scalar.ts';

const MOST_SHARE = 254;
const NEIGHBOURS = 8;

function smoothing(): Float64Array {
  const weights = new Float64Array(WIN * WIN);
  let sum = 0;
  for (let k = 0; k < WIN * WIN; k++) {
    const i = (k % WIN) - FLAT,
      j = Math.floor(k / WIN) - FLAT;
    sum += weights[k] = Math.exp(-(i * i + j * j) / (2 * SIGMA * SIGMA));
  }
  for (let k = 0; k < WIN * WIN; k++) weights[k] /= sum;
  return weights;
}

const SMOOTH = smoothing();
const FLAT_SUM = 1 - SMOOTH[0] / 2;
const shareOf = (s: number) =>
  s > FLAT_SUM
    ? UNORM8
    : Math.min(MOST_SHARE, Math.round(Math.max(s, MIN_SHARE) * UNORM8));
const NBI = [1, -1, 0, 0, 1, -1, 1, -1];
const NBJ = [0, 0, 1, -1, 1, 1, -1, -1];

function offset(c: number, di: number, dj: number): number {
  const i = columnOf(c) + di,
    j = rowOf(c) + dj;
  return i >= 0 && i < N && j >= 0 && j < N
    ? c + dj * N + di
    : beyond(faceOf(c), i, j);
}

export const edged = (c: number): boolean => {
  const i = columnOf(c),
    j = rowOf(c);
  return i < FLAT || j < FLAT || i >= N - FLAT || j >= N - FLAT;
};

export interface Shares {
  readonly cells: Uint8Array;
  readonly sums: Float64Array;
  readonly win: Int32Array;
  readonly nb: Int32Array;
}

export const sharesOf = (cells: Uint8Array): Shares => ({
  cells,
  sums: new Float64Array(cells.length / RGBA).fill(1),
  win: new Int32Array(WIN * WIN),
  nb: new Int32Array(NEIGHBOURS),
});

export function windowOf(sh: Shares, c: number): Int32Array {
  const inner = !edged(c),
    win = sh.win;
  for (let dj = -FLAT, k = 0; dj <= FLAT; dj++) {
    for (let di = -FLAT; di <= FLAT; di++, k++)
      win[k] = inner ? c + dj * N + di : offset(c, di, dj);
  }
  return win;
}

export function around(sh: Shares, c: number): Int32Array {
  const i = columnOf(c),
    j = rowOf(c),
    nb = sh.nb;
  if (i > 0 && j > 0 && i < N - 1 && j < N - 1)
    for (let s = 0; s < NEIGHBOURS; s++) nb[s] = c + NBJ[s] * N + NBI[s];
  else for (let s = 0; s < NEIGHBOURS; s++) nb[s] = offset(c, NBI[s], NBJ[s]);
  return nb;
}

export function count(sh: Shares, c: number): number {
  const cells = sh.cells;
  const o = cells[c * 4],
    w = windowOf(sh, c);
  let s = 0;
  for (let k = 0; k < w.length; k++) if (cells[w[k] * 4] === o) s += SMOOTH[k];
  sh.sums[c] = s;
  return shareOf(s);
}

export function whole(sh: Shares, c: number): void {
  sh.sums[c] = 1;
}

export const kept = (sh: Shares, c: number): number => shareOf(sh.sums[c]);

export function spread(
  sh: Shares,
  c: number,
  was: number,
  to: number,
  moving: (x: number) => boolean
): void {
  const w = windowOf(sh, c);
  for (let k = 0; k < w.length; k++) {
    const x = w[k];
    if (edged(x) || moving(x)) continue;
    const o = sh.cells[x * 4];
    if (o === was) sh.sums[x] -= SMOOTH[k];
    else if (o === to) sh.sums[x] += SMOOTH[k];
  }
}
