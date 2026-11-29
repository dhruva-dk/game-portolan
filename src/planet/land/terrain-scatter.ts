import { N } from '../cells.ts';
import { createNoise3, type Noise3 } from '../../math/noise3.ts';
import type { Cover, Planet } from './planet.ts';
import { STRIDE, hash, random } from '../../math/random.ts';
import { clamp, smoothstep } from '../../math/scalar.ts';
import {
  R,
  add,
  distance,
  dot,
  faceDir,
  fromChart,
  normalize,
  toChart,
  type Chart,
  type Vec3,
  CUBE_FACES,
} from '../../math/sphere.ts';
import { CELL, between, locate, taps, type Taps } from './terrain-grid.ts';
import { heightBounds, type Terrain } from './terrain.ts';
import {
  LOWEST,
  BEACH_TOP,
  PALM_RATE,
  SPACING,
  INLAND,
  PALM_UP,
  HEDGE,
  SHRUB_RATE,
  BARE,
  TOP,
  TOP_OUTCROP,
  TOP_OUTCROPS,
  COAST_OUTCROP,
  BIG,
  BIG_COUNT,
  HEAPED,
  BOULDER,
  BOULDERS,
  SUNK,
  FOOT,
  PALM_HEIGHT,
  PALM_LEAN,
  SHRUB_SIZE,
} from './tuning.ts';

const ROCK_ROOM = 1.05;
const AHEAD_STEP = 1e-3;
const SLACK = 0.75;
const ROCKS_APART = 0.85;
const SEAT_PROBES = 6;
const SEAT_REACH = 0.7;
const MASS_TRIES = 40;
const FIRST_MASS_LEAST = 0.6;
const FIRST_MASS_SPREAD = 0.4;
const MASS_CURVE = 0.8;
const MASS_GAP = 0.02;
const MASS_GAP_SPREAD = 0.15;
const BOULDER_TRIES = 20;
const BOULDER_CURVE = 2.5;
const BOULDER_OUT = 0.9;
const BOULDER_SCATTER = 4;
const COAST_MASS = 0.8;
const GROVE_FREQ = 16;
const GROVE_FINE_FREQ = 8;
const GROVE_FINE_OFFSET = 9.1;
const GROVE_FLOOR = 0.1;
const GROVE_SPAN = 0.3;
const INLAND_PALMS = 0.12;
const COASTAL_PALMS = 0.88;
const PALM_SINK = 0.2;
const PALM_TURN = 0.7;
const HEDGE_FREQ = 14;
const HEDGE_OFFSET = 3.3;
const HEDGE_LIFT = 0.2;
const HEDGE_SPAN = 0.3;
const CLUMP_FREQ = 10;
const CLUMP_OFFSET = 5.5;
const CLUMP_FLOOR = 0.05;
const CLUMP_SPAN = 0.25;
const CLUMP_SHARE = 0.6;
const SHRUB_LOWEST = 0.6;
const OFF_HEDGE_LEAST = 0.2;
const OFF_HEDGE_GRASS = 0.8;
const SHRUBS_APART = 0.35;
const SHRUB_ON_ROCK = 0.3;
const PALM_ROOM = 0.6;

const BLOCK = 16;

export const WADE = 7;

export interface Rock {
  x: number;
  y: number;
  z: number;
  size: number;
  yaw: number;
  big: boolean;
  shape: number;
}

export interface Palm {
  x: number;
  y: number;
  z: number;
  height: number;
  lean: number;
  heading: number;
}

export interface Shrub {
  x: number;
  y: number;
  z: number;
  size: number;
  yaw: number;
  shape: number;
  tint: number;
}

export const onRock = (rocks: Rock[], x: number, z: number, margin: number) =>
  rocks.some((r) => Math.hypot(r.x - x, r.z - z) < r.size * ROCK_ROOM + margin);

export interface Tile {
  chart: Chart;
  reach: number;
  top: number;
  palms: Palm[];
  shrubs: Shrub[];
  rocks: Rock[];
}

interface Shapes {
  shrubs: number;
  big: number;
  boulders: number;
}

interface Scatter {
  t: Terrain;
  planet: Planet;
  shapes: Shapes;
  summit: number;
  noise: Noise3;
  at: Taps;
  cover: Cover;
  slack: number;
}

interface Block {
  face: number;
  bi: number;
  bj: number;
  rand: () => number;
  chart: Chart;
  rocks: Rock[];
  palms: Palm[];
  shrubs: Shrub[];
}

const uv = (i: number) => -1 + (2 * i) / N;

const read = ({ noise }: Scatter, p: Vec3, size: number, shift: number) =>
  noise.value((p[0] * R) / size + shift, (p[1] * R) / size, (p[2] * R) / size);

function shoreAt({ t, at }: Scatter, p: Vec3): number {
  locate(p, at);
  return between(t.shore, at);
}

const groundAt = (sc: Scatter, b: Block, x: number, z: number) =>
  sc.planet.height(fromChart(b.chart, x, z));

const within = ({ face, bi, bj, rand }: Block, i: number, j: number): Vec3 =>
  faceDir(face, uv(bi * BLOCK + i + rand()), uv(bj * BLOCK + j + rand()));

function* cells({ face, bi, bj }: Block): Generator<[number, number, number]> {
  for (let j = 0; j < BLOCK; j++)
    for (let i = 0; i < BLOCK; i++)
      yield [face * N * N + (bj * BLOCK + j) * N + bi * BLOCK + i, i, j];
}

const clear = (b: Block, x: number, z: number, size: number, big: boolean) =>
  b.rocks.every(
    (r) =>
      Math.hypot(r.x - x, r.z - z) >
      (r.size + size) * (r.big && big ? HEAPED : ROCKS_APART)
  );

function seat(
  sc: Scatter,
  b: Block,
  x: number,
  z: number,
  size: number,
  sunk: number
): number {
  let low = groundAt(sc, b, x, z);
  for (let a = 0; a < SEAT_PROBES; a++)
    low = Math.min(
      low,
      groundAt(
        sc,
        b,
        x + Math.cos(a) * size * SEAT_REACH,
        z + Math.sin(a) * size * SEAT_REACH
      )
    );
  return low - sunk * size;
}

function outcrop(sc: Scatter, b: Block, p: Vec3, most: number): void {
  const { chart, rand, rocks } = b,
    { shapes } = sc;
  const [cx, cz] = toChart(chart, p),
    masses: Rock[] = [];
  const count =
    BIG_COUNT[0] + Math.floor(rand() * (BIG_COUNT[1] - BIG_COUNT[0] + 1));
  for (let n = 0, tries = 0; n < count && tries < MASS_TRIES; tries++) {
    const size =
      BIG[0] +
      (most - BIG[0]) *
        (n === 0
          ? FIRST_MASS_LEAST + FIRST_MASS_SPREAD * rand()
          : rand() ** MASS_CURVE);
    let x = cx,
      z = cz;
    if (n > 0) {
      const m = masses[Math.floor(rand() * masses.length)],
        a = rand() * 2 * Math.PI;
      const out =
        (m.size + size) * (HEAPED + MASS_GAP + MASS_GAP_SPREAD * rand());
      x = m.x + Math.cos(a) * out;
      z = m.z + Math.sin(a) * out;
    }
    if (
      shoreAt(sc, fromChart(chart, x, z)) + FOOT * size > WADE - 1 ||
      !clear(b, x, z, size, true)
    )
      continue;
    const r: Rock = {
      x,
      z,
      y: seat(sc, b, x, z, size, SUNK.big),
      size,
      yaw: rand() * 2 * Math.PI,
      big: true,
      shape: Math.floor(rand() * shapes.big),
    };
    rocks.push(r);
    masses.push(r);
    n++;
  }
  const boulders =
    BOULDERS[0] + Math.floor(rand() * (BOULDERS[1] - BOULDERS[0] + 1));
  for (
    let n = 0, tries = 0;
    n < boulders && masses.length && tries < boulders * BOULDER_TRIES;
    tries++
  ) {
    const m = masses[Math.floor(rand() * masses.length)],
      size = BOULDER[0] + (BOULDER[1] - BOULDER[0]) * rand() ** BOULDER_CURVE;
    const a = rand() * 2 * Math.PI,
      out =
        m.size * (BOULDER_OUT + 0.5 * rand()) + size + rand() * BOULDER_SCATTER;
    const x = m.x + Math.cos(a) * out,
      z = m.z + Math.sin(a) * out;
    if (
      !clear(b, x, z, size, false) ||
      shoreAt(sc, fromChart(chart, x, z)) + FOOT * size > WADE - 1
    )
      continue;
    rocks.push({
      x,
      z,
      y: seat(sc, b, x, z, size, SUNK.boulder),
      size,
      yaw: rand() * 2 * Math.PI,
      big: false,
      shape: Math.floor(rand() * shapes.boulders),
    });
    n++;
  }
}

function outcrops(sc: Scatter, b: Block): void {
  const { t, summit } = sc,
    { rand } = b;
  let crowned = 0;
  const shoulders: [number, number][] = [];
  for (const [c, i, j] of cells(b)) {
    if (
      t.height[c] > TOP * summit &&
      crowned < TOP_OUTCROPS &&
      rand() < TOP_OUTCROP
    ) {
      outcrop(sc, b, within(b, i, j), BIG[1]);
      crowned++;
    }
    if (t.shore[c] > HEDGE[0] && t.shore[c] < HEDGE[1]) shoulders.push([i, j]);
  }
  if (shoulders.length > 0 && rand() < COAST_OUTCROP) {
    const [i, j] = shoulders[Math.floor(rand() * shoulders.length)];
    outcrop(sc, b, within(b, i, j), BIG[1] * COAST_MASS);
  }
}

function palm(sc: Scatter, b: Block, c: number, i: number, j: number): void {
  const { t, planet, summit, slack } = sc,
    { chart, rand, rocks, palms } = b;
  if (t.shore[c] - slack > BEACH_TOP) return;
  const p = within(b, i, j),
    s = shoreAt(sc, p);
  if (s > BEACH_TOP) return;
  const grove =
    clamp(
      (read(sc, p, GROVE_FREQ, 0.5) +
        0.5 * read(sc, p, GROVE_FINE_FREQ, GROVE_FINE_OFFSET) -
        GROVE_FLOOR) /
        GROVE_SPAN
    ) ** 2;
  const coastal = Math.exp((s - BEACH_TOP) / INLAND),
    up = clamp(t.height[c] / summit);
  if (
    rand() >
    PALM_RATE *
      grove *
      (INLAND_PALMS + COASTAL_PALMS * coastal) *
      (1 - smoothstep(PALM_UP[0], PALM_UP[1], up))
  )
    return;
  const [x, z] = toChart(chart, p),
    y = planet.height(p);
  if (
    y < LOWEST ||
    palms.some((q) => Math.hypot(q.x - x, q.z - z) < SPACING) ||
    onRock(rocks, x, z, 1)
  )
    return;
  const gx = shoreAt(sc, fromChart(chart, x + 1, z)) - s,
    gz = shoreAt(sc, fromChart(chart, x, z + 1)) - s;
  palms.push({
    x,
    z,
    y: y - PALM_SINK,
    height: PALM_HEIGHT.least + rand() * PALM_HEIGHT.spread,
    lean:
      PALM_LEAN.least +
      (PALM_LEAN.still + PALM_LEAN.coastal * coastal) * rand(),
    heading: Math.atan2(gz, gx) + (rand() * 2 - 1) * PALM_TURN,
  });
}

function shrub(sc: Scatter, b: Block, c: number, i: number, j: number): void {
  const { t, planet, summit, slack, cover, shapes } = sc,
    { chart, rand, rocks, palms, shrubs } = b;
  if (t.shore[c] - slack > HEDGE[1]) return;
  for (let n = 0; n < 2; n++) {
    const p = within(b, i, j),
      s = shoreAt(sc, p);
    if (s > HEDGE[1]) continue;
    const hedge =
      s > HEDGE[0]
        ? clamp(
            (read(sc, p, HEDGE_FREQ, HEDGE_OFFSET) + HEDGE_LIFT) / HEDGE_SPAN
          )
        : 0;
    const clump =
      clamp(
        (read(sc, p, CLUMP_FREQ, CLUMP_OFFSET) - CLUMP_FLOOR) / CLUMP_SPAN
      ) * CLUMP_SHARE;
    if (rand() > SHRUB_RATE * Math.max(hedge, clump)) continue;
    const y = planet.sample(p, cover);
    if (
      y < SHRUB_LOWEST ||
      cover.rubble > BARE ||
      (hedge < clump &&
        rand() > OFF_HEDGE_LEAST + OFF_HEDGE_GRASS * cover.grass)
    )
      continue;
    const up = clamp(y / summit),
      size =
        (SHRUB_SIZE.least + SHRUB_SIZE.spread * rand() ** 2) *
        (1 - SHRUB_SIZE.high * up);
    const [x, z] = toChart(chart, p);
    if (
      shrubs.some(
        (q) => Math.hypot(q.x - x, q.z - z) < (q.size + size) * SHRUBS_APART
      ) ||
      onRock(rocks, x, z, size * SHRUB_ON_ROCK)
    )
      continue;
    if (
      palms.some(
        (q) => Math.hypot(q.x - x, q.z - z) < PALM_ROOM + size * SHRUB_ON_ROCK
      )
    )
      continue;
    shrubs.push({
      x,
      z,
      y,
      size,
      yaw: rand() * 2 * Math.PI,
      shape: Math.floor(rand() * shapes.shrubs),
      tint: rand(),
    });
  }
}

function tileOf(
  sc: Scatter,
  face: number,
  bi: number,
  bj: number,
  top: number,
  rand: () => number
): Tile | null {
  const [u0, v0, u1, v1] = [
    uv(bi * BLOCK),
    uv(bj * BLOCK),
    uv((bi + 1) * BLOCK),
    uv((bj + 1) * BLOCK),
  ];
  const middle = faceDir(face, (u0 + u1) / 2, (v0 + v1) / 2),
    ahead = faceDir(face, (u0 + u1) / 2 + AHEAD_STEP, (v0 + v1) / 2);
  const chart: Chart = {
    at: middle,
    axis: normalize(add(ahead, middle, -dot(ahead, middle))),
  };
  const reach = Math.max(
    ...[
      [u0, v0],
      [u1, v0],
      [u0, v1],
      [u1, v1],
    ].map(([u, v]) => distance(middle, faceDir(face, u, v)))
  );
  const b: Block = {
    face,
    bi,
    bj,
    rand,
    chart,
    rocks: [],
    palms: [],
    shrubs: [],
  };
  outcrops(sc, b);
  for (const [c, i, j] of cells(b)) palm(sc, b, c, i, j);
  for (const [c, i, j] of cells(b)) shrub(sc, b, c, i, j);
  const { palms, shrubs, rocks } = b;
  return palms.length + shrubs.length + rocks.length > 0
    ? { chart, reach, top, palms, shrubs, rocks }
    : null;
}

export function scatterTerrain(
  t: Terrain,
  planet: Planet,
  seed: number,
  shapes: Shapes
): Tile[] {
  const blocks = N / BLOCK,
    tops = heightBounds(t, blocks).hi;
  const sc: Scatter = {
    t,
    planet,
    shapes,
    summit: t.options.summit,
    noise: createNoise3(seed + STRIDE),
    at: taps(),
    cover: { grass: 0, rubble: 0, mottle: 0, clump: 0 },
    slack: CELL * SLACK,
  };
  const tiles: Tile[] = [];
  for (let face = 0; face < CUBE_FACES; face++)
    for (let bj = 0; bj < blocks; bj++)
      for (let bi = 0; bi < blocks; bi++) {
        const k = (face * blocks + bj) * blocks + bi,
          top = tops[k];
        if (top < LOWEST) continue;
        const tile = tileOf(sc, face, bi, bj, top, random(hash(seed, k + 1)));
        if (tile) tiles.push(tile);
      }
  return tiles;
}
