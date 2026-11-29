import { FREQUENCY, band, weighInto, type Anchor } from '../lattice.ts';
import {
  R,
  chartAt,
  length,
  type Vec3,
  XYZ,
  CHART_WORDS,
} from '../../math/sphere.ts';
import {
  BANDS,
  BREAKER,
  CASCADES,
  FETCH,
  LONG,
  PERIOD,
  SIZE,
} from './cascades.ts';
import { G, initialSpectrum, seaState } from './spectrum.ts';
import {
  STRIDE,
  createSums,
  sumsAt,
  sumsFour,
  sumsOne,
  sumsPlace,
  type Sums,
} from './sum.ts';
import { RGBA } from '../../math/scalar.ts';

const NEAREST = 3;
const CORNER_XYZ = 12;
const CORNERS = 4;
const CORNER_CHARTS = 12;

const MODES = 1500;
const MOVE_MODES = 256;

export type Surface = (p: Vec3, time: number) => number;

interface Under {
  bow: number;
  stern: number;
  port: number;
  starboard: number;
}

export type Hull = (
  at: Vec3,
  heading: Vec3,
  reach: number,
  rail: number,
  time: number
) => Under;

export interface Swell {
  at: Surface;
  hull: Hull;
}

const LEVEL: Under = Object.freeze({ bow: 0, stern: 0, port: 0, starboard: 0 });
export const flat: Hull = () => LEVEL;

export function longModes(wind: number, count = MODES): Float64Array {
  const sea = { wind, fetch: FETCH };
  const all: number[][] = [];
  for (let c = 0; c < LONG; c++) {
    const L = CASCADES[c],
      dk = (2 * Math.PI) / L,
      half = L / (2 * SIZE);
    const h0 = initialSpectrum(SIZE, L, sea, c + 1, BANDS[c]);
    const step = (2 * Math.PI) / PERIOD;
    for (let y = SIZE / 2; y < SIZE; y++)
      for (let x = 0; x < SIZE; x++) {
        const jx = x - SIZE / 2,
          jy = y - SIZE / 2;
        if (jy === 0 && jx <= 0) continue;
        const i = (y * SIZE + x) * RGBA;
        const [ar, ai, br, bi] = [h0[i], h0[i + 1], h0[i + 2], h0[i + 3]];
        const energy = ar * ar + ai * ai + br * br + bi * bi;
        if (energy === 0) continue;
        const w =
          Math.floor(Math.sqrt(G * dk * Math.hypot(jx, jy)) / step) * step;
        const t = -(jx + jy) * dk * half,
          c0 = Math.cos(t),
          s0 = Math.sin(t);
        all.push([
          energy,
          c,
          jx,
          jy,
          w,
          ar * c0 - ai * s0,
          ar * s0 + ai * c0,
          br * c0 - bi * s0,
          br * s0 + bi * c0,
        ]);
      }
  }
  all.sort((a, b) => b[0] - a[0]);
  return Float64Array.from(all.slice(0, count).flatMap((m) => m.slice(1)));
}

interface SwellOptions {
  shortest?: number;
  count?: number;
}

const EVERY = 0,
  MOVE = 1,
  FELT = 2;

interface Sea {
  anchors: readonly Anchor[];
  ground: (p: Vec3) => number;
  width: number;
  sums: Sums;
  hs: number;
  place: Float64Array;
  index: Int32Array;
  weight: Float64Array;
  shift: Float64Array;
  under: Under;
  rest: Float64Array;
  cuts: Float64Array;
  felt: Float64Array;
  charts: Int32Array;
  weights: Float64Array;
}

function cutAt({ ground, hs }: Sea, x: number, y: number, z: number): number {
  const depth = Math.max(-ground([x, y, z]), 0);
  return Math.min(Math.max(Math.min(hs, depth * BREAKER) / hs, 0), 1);
}

function moveAt(sea: Sea, x: number, y: number, z: number): void {
  const { anchors, width, sums, place, index, weight, shift } = sea;
  shift.fill(0);
  const k = weighInto(anchors, x, y, z, width, index, weight);
  for (let j = 0; j < k; j++) {
    const chart = anchors[index[j]];
    chartAt(chart, x, y, z, place, true);
    sumsPlace(
      sums,
      0,
      place[0] + chart.offset[0],
      place[1] + chart.offset[1],
      MOVE
    );
    sumsOne(sums, MOVE, true);
    const [mx, mz] = sums.moved;
    for (let i = 0; i < XYZ; i++)
      shift[i] += (place[2 + i] * mx + place[5 + i] * mz) * weight[j];
  }
}

function surfaceAt(sea: Sea, p: Vec3, time: number): number {
  const { anchors, width, sums, place, index, weight, shift } = sea;
  sumsAt(sums, time);
  const l = 1 / length(p),
    ux = p[0] * l,
    uy = p[1] * l,
    uz = p[2] * l;
  const cut = cutAt(sea, ux, uy, uz);
  moveAt(sea, ux, uy, uz);
  const rx = ux * R - shift[0] * cut,
    ry = uy * R - shift[1] * cut,
    rz = uz * R - shift[2] * cut;
  let h = 0;
  const k = weighInto(anchors, rx, ry, rz, width, index, weight);
  for (let j = 0; j < k; j++) {
    const chart = anchors[index[j]];
    chartAt(chart, rx, ry, rz, place);
    sumsPlace(
      sums,
      0,
      place[0] + chart.offset[0],
      place[1] + chart.offset[1],
      EVERY
    );
    h += sumsOne(sums, EVERY, false) * weight[j];
  }
  return h * cut;
}

function hullAt(
  sea: Sea,
  center: Vec3,
  heading: Vec3,
  reach: number,
  rail: number,
  time: number
): Under {
  const { anchors, width, sums, place, index, weight, shift } = sea,
    { under, rest, cuts, felt, charts, weights } = sea;
  sumsAt(sums, time);
  const [ax, ay, az] = center,
    [hx, hy, hz] = heading;
  const px = ay * hz - az * hy,
    py = az * hx - ax * hz,
    pz = ax * hy - ay * hx;
  moveAt(sea, ax, ay, az);
  let found = 0;
  for (let i = 0; i < CORNERS; i++) {
    const meters = i === 0 ? reach : i === 1 ? -reach : i === 2 ? rail : -rail,
      ahead = i < 2;
    const a = meters / R,
      c = Math.cos(a),
      s = Math.sin(a);
    const x = ax * c + (ahead ? hx : px) * s,
      y = ay * c + (ahead ? hy : py) * s,
      z = az * c + (ahead ? hz : pz) * s;
    const l = 1 / Math.sqrt(x * x + y * y + z * z),
      cut = (cuts[i] = cutAt(sea, x * l, y * l, z * l));
    const rx = x * l * R - shift[0] * cut,
      ry = y * l * R - shift[1] * cut,
      rz = z * l * R - shift[2] * cut;
    rest[i * 3] = rx;
    rest[i * 3 + 1] = ry;
    rest[i * 3 + 2] = rz;
    const k = weighInto(anchors, rx, ry, rz, width, index, weight);
    for (let j = 0; j < k; j++) {
      let f = 0;
      while (f < found && charts[f] !== index[j]) f++;
      if (f === found) {
        charts[found++] = index[j];
        for (let q = 0; q < CORNERS; q++) weights[f * 4 + q] = 0;
      }
      weights[f * 4 + i] = weight[j];
    }
  }
  felt.fill(0);
  for (let f = 0; f < found; f++) {
    const chart = anchors[charts[f]];
    for (let i = 0; i < CORNERS; i++) {
      chartAt(chart, rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2], place);
      sumsPlace(
        sums,
        i,
        place[0] + chart.offset[0],
        place[1] + chart.offset[1],
        FELT
      );
    }
    sumsFour(sums, FELT);
    for (let i = 0; i < CORNERS; i++)
      felt[i] += sums.heights[i] * weights[f * 4 + i];
  }
  under.bow = felt[0] * cuts[0];
  under.stern = felt[1] * cuts[1];
  under.port = felt[2] * cuts[2];
  under.starboard = felt[3] * cuts[3];
  return under;
}

export function createSwell(
  anchors: readonly Anchor[],
  ground: (p: Vec3) => number,
  wind: number,
  { shortest = 0, count = MODES }: SwellOptions = {}
): Swell {
  const table = longModes(wind, count);
  const all = Array.from({ length: table.length / STRIDE }, (_, m) => m);
  const wavelength = (m: number) =>
    CASCADES[table[m * STRIDE]] /
    Math.hypot(table[m * STRIDE + 1], table[m * STRIDE + 2]);
  const sea: Sea = {
    anchors,
    ground,
    width: band(FREQUENCY),
    sums: createSums(table, [
      all,
      all.slice(0, MOVE_MODES),
      all.filter((m) => wavelength(m) >= shortest),
    ]),
    hs: seaState(wind, FETCH).hs,
    place: new Float64Array(CHART_WORDS),
    index: new Int32Array(NEAREST),
    weight: new Float64Array(NEAREST),
    shift: new Float64Array(XYZ),
    under: { bow: 0, stern: 0, port: 0, starboard: 0 },
    rest: new Float64Array(CORNER_XYZ),
    cuts: new Float64Array(CORNERS),
    felt: new Float64Array(CORNERS),
    charts: new Int32Array(CORNER_CHARTS),
    weights: new Float64Array(CORNER_CHARTS * CORNERS),
  };
  return {
    at: (p, time) => surfaceAt(sea, p, time),
    hull: (center, heading, reach, rail, time) =>
      hullAt(sea, center, heading, reach, rail, time),
  };
}
