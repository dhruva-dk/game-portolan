import { N, beyond, columnOf, faceOf, rowOf } from '../../planet/cells.ts';
import { MIN_SHARE, SIGMA, FLAT, WIN } from './tuning.ts';

const WHOLE_SHARE = 255;
const MOST_SHARE = 254;
const BYTE = 255;
const RGBA = 4;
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
    ? WHOLE_SHARE
    : Math.min(MOST_SHARE, Math.round(Math.max(s, MIN_SHARE) * BYTE));
const NBI = [1, -1, 0, 0, 1, -1, 1, -1];
const NBJ = [0, 0, 1, -1, 1, 1, -1, -1];

function offset(c: number, di: number, dj: number): number {
  const i = columnOf(c) + di,
    j = rowOf(c) + dj;
  return i >= 0 && i < N && j >= 0 && j < N
    ? c + dj * N + di
    : beyond(faceOf(c), i, j);
}

const edged = (c: number) => {
  const i = columnOf(c),
    j = rowOf(c);
  return i < FLAT || j < FLAT || i >= N - FLAT || j >= N - FLAT;
};

export function createShares(cells: Uint8Array) {
  const sums = new Float64Array(cells.length / RGBA).fill(1);
  const win = new Int32Array(WIN * WIN),
    nb = new Int32Array(NEIGHBOURS);

  const windowOf = (c: number) => {
    const inner = !edged(c);
    for (let dj = -FLAT, k = 0; dj <= FLAT; dj++) {
      for (let di = -FLAT; di <= FLAT; di++, k++)
        win[k] = inner ? c + dj * N + di : offset(c, di, dj);
    }
    return win;
  };

  return {
    windowOf,
    edged,
    around(c: number) {
      const i = columnOf(c),
        j = rowOf(c);
      if (i > 0 && j > 0 && i < N - 1 && j < N - 1)
        for (let s = 0; s < NEIGHBOURS; s++) nb[s] = c + NBJ[s] * N + NBI[s];
      else
        for (let s = 0; s < NEIGHBOURS; s++) nb[s] = offset(c, NBI[s], NBJ[s]);
      return nb;
    },
    count(c: number) {
      const o = cells[c * 4],
        w = windowOf(c);
      let s = 0;
      for (let k = 0; k < w.length; k++)
        if (cells[w[k] * 4] === o) s += SMOOTH[k];
      sums[c] = s;
      return shareOf(s);
    },
    whole(c: number) {
      sums[c] = 1;
    },
    kept: (c: number) => shareOf(sums[c]),
    spread(c: number, was: number, to: number, moving: (x: number) => boolean) {
      const w = windowOf(c);
      for (let k = 0; k < w.length; k++) {
        const x = w[k];
        if (edged(x) || moving(x)) continue;
        const o = cells[x * 4];
        if (o === was) sums[x] -= SMOOTH[k];
        else if (o === to) sums[x] += SMOOTH[k];
      }
    },
  };
}
