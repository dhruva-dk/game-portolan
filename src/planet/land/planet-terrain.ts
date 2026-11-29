import { CELLS, N, centerOf } from '../cells.ts';
import { createNoise3, type Noise3 } from '../../math/noise3.ts';
import { START, type Cover, type Planet, type Rise } from './planet.ts';
import { clamp, smoothstep } from '../../math/scalar.ts';
import {
  R,
  add,
  distance,
  dot,
  frameAt,
  normalize,
  type Vec3,
  CUBE_FACES,
} from '../../math/sphere.ts';
import { CELL, between, locate, taps, type Taps } from './terrain-grid.ts';
import { heightBounds, profile, type Terrain } from './terrain.ts';

const COVER_SALT = 104729;
const PATCH_FREQ = 9;
const PATCH_OFFSET = 11.3;
const PATCH_FINE_FREQ = 40;
const PATCH_FINE_OFFSET = 23.9;
const GRASS_EDGE = 0.15;
const GRASS_FALL = 0.6;
const RUBBLE_FROM = 0.55;
const RUBBLE_TO = 0.8;
const RUBBLE_NOISE = 0.35;
const RUBBLE_FREQ = 25;
const RUBBLE_OFFSET = 37.1;
const WEED_SHALLOW_FROM = 1.5;
const WEED_SHALLOW_TO = 3;
const WEED_DEEP_FROM = 14;
const WEED_DEEP_TO = 22;
const WEED_FROM = 0.1;
const WEED_TO = 0.35;
const WEED_FREQ = 9;
const WEED_OFFSET = 51.7;
const WEED_FINE_FREQ = 60;
const WEED_FINE_OFFSET = 67.3;
const FOOT_RUBBLE_FROM = 0.45;
const FOOT_RUBBLE_TO = 0.65;
const FOOT_RUBBLE_FREQ = 30;
const FOOT_RUBBLE_OFFSET = 79.9;
const SCREE_FROM = 0.1;
const SCREE_TO = 0.25;
const SCREE_FREQ = 7;
const SCREE_OFFSET = 91.1;
const MOTTLE_GAIN = 1.1;
const MOTTLE_FREQ = 12;
const MOTTLE_OFFSET = 103.7;
const CLUMP_GAIN = 0.9;
const CLUMP_FREQ = 2.6;
const CLUMP_OFFSET = 117.5;

const GRASS_IN = [20, 45] as const,
  FOOT = [2, 5, 15, 35] as const;
export const BANDS = {
  shore: -0.15,
  beach: 0.45,
  dry: 2.6,
  dunes: 0.5,
  loam: 0.5,
  rubble: 0.7,
  ragged: 0.5,
} as const;
export const duneHeight = (summit: number) => BANDS.dunes * summit;
const BLOCK = 16;

const corner = (face: number, i: number, j: number): Vec3 =>
  centerOf(face * N * N + j * N + i);

function riseOf(face: number, bi: number, bj: number, top: number): Rise {
  const lo = bi * BLOCK,
    hi = lo + BLOCK - 1,
    low = bj * BLOCK,
    high = low + BLOCK - 1;
  const at = normalize(
    [lo, hi]
      .flatMap((i) => [low, high].map((j) => corner(face, i, j)))
      .reduce<Vec3>((a, b) => add(a, b), [0, 0, 0])
  );
  const reach =
    Math.max(
      ...[
        [lo, low],
        [hi, low],
        [lo, high],
        [hi, high],
      ].map(([i, j]) => distance(at, corner(face, i, j)))
    ) +
    2 * CELL;
  return { at, reach, top };
}

function risesOf(t: Terrain): Rise[] {
  const rises: Rise[] = [],
    blocks = N / BLOCK,
    tops = heightBounds(t, blocks).hi;
  for (let face = 0; face < CUBE_FACES; face++)
    for (let bj = 0; bj < blocks; bj++)
      for (let bi = 0; bi < blocks; bi++) {
        const top = tops[(face * blocks + bj) * blocks + bi];
        if (top < 0) continue;
        rises.push(riseOf(face, bi, bj, top));
      }
  return rises;
}

function startOf(t: Terrain): { at: Vec3; bearing: number } {
  let summit = 0;
  for (let c = 0; c < CELLS; c++)
    if (t.height[c] > t.height[summit]) summit = c;
  const top = centerOf(summit);
  let best = -1,
    near = Infinity;
  for (let c = 0; c < CELLS; c++) {
    if (!t.water[c] || Math.abs(t.shore[c] - START) > CELL) continue;
    const d = distance(centerOf(c), top);
    if (d < near) [best, near] = [c, d];
  }
  const at = centerOf(best),
    f = frameAt(at),
    toward = add(top, at, -dot(top, at));
  return { at, bearing: Math.atan2(dot(toward, f.east), dot(toward, f.north)) };
}

function heartOf(t: Terrain, from: Vec3): Vec3 {
  let best = -1;
  for (let c = 0; c < CELLS; c++) {
    if (
      t.water[c] ||
      (best >= 0 && t.shore[c] >= t.shore[best]) ||
      dot(centerOf(c), from) > 0
    )
      continue;
    best = c;
  }
  if (best < 0)
    throw new Error('no land on the far side of the planet from the start');
  return centerOf(best);
}

interface Ground {
  t: Terrain;
  noise: Noise3;
  at: Taps;
  qx: number;
  qy: number;
  qz: number;
}

const read = ({ noise, qx, qy, qz }: Ground, size: number, shift: number) =>
  noise.value(qx / size + shift, qy / size, qz / size);

function ground(g: Ground, p: Vec3, cover: Cover | null): number {
  const { t, at } = g,
    o = t.options;
  locate(p, at);
  const s = between(t.shore, at),
    h = profile(t, between(t.relief, at), s);
  if (!cover) return h;
  const k = R / Math.hypot(p[0], p[1], p[2]);
  g.qx = p[0] * k;
  g.qy = p[1] * k;
  g.qz = p[2] * k;
  if (s < 0) {
    const up = clamp(h / o.summit);
    const patch =
      read(g, PATCH_FREQ, PATCH_OFFSET) +
      0.5 * read(g, PATCH_FINE_FREQ, PATCH_FINE_OFFSET);
    cover.grass =
      smoothstep(GRASS_IN[0], GRASS_IN[1], -s) *
      smoothstep(-GRASS_EDGE, GRASS_EDGE, patch + GRASS_EDGE - GRASS_FALL * up);
    cover.rubble = smoothstep(
      RUBBLE_FROM,
      RUBBLE_TO,
      up + RUBBLE_NOISE * read(g, RUBBLE_FREQ, RUBBLE_OFFSET)
    );
  } else {
    const depth = -h;
    const where =
      smoothstep(WEED_SHALLOW_FROM, WEED_SHALLOW_TO, depth) *
      (1 - smoothstep(WEED_DEEP_FROM, WEED_DEEP_TO, depth));
    cover.grass =
      where > 0
        ? where *
          smoothstep(
            WEED_FROM,
            WEED_TO,
            read(g, WEED_FREQ, WEED_OFFSET) +
              0.5 * read(g, WEED_FINE_FREQ, WEED_FINE_OFFSET)
          )
        : 0;
    const foot =
      smoothstep(FOOT[0], FOOT[1], s) * (1 - smoothstep(FOOT[2], FOOT[3], s));
    const rubble =
      Math.max(
        foot,
        smoothstep(
          FOOT_RUBBLE_FROM,
          FOOT_RUBBLE_TO,
          read(g, FOOT_RUBBLE_FREQ, FOOT_RUBBLE_OFFSET)
        )
      ) * smoothstep(0, 0.5, depth);
    cover.rubble =
      rubble > 0
        ? rubble *
          smoothstep(-SCREE_FROM, SCREE_TO, read(g, SCREE_FREQ, SCREE_OFFSET))
        : 0;
  }
  cover.mottle = clamp(0.5 + MOTTLE_GAIN * read(g, MOTTLE_FREQ, MOTTLE_OFFSET));
  cover.clump = clamp(0.5 + CLUMP_GAIN * read(g, CLUMP_FREQ, CLUMP_OFFSET));
  return h;
}

export function terrainPlanet(t: Terrain, seed: number): Planet {
  const g: Ground = {
    t,
    noise: createNoise3(seed + COVER_SALT),
    at: taps(),
    qx: 0,
    qy: 0,
    qz: 0,
  };
  const start = startOf(t);
  return {
    rises: risesOf(t),
    start,
    heart: heartOf(t, start.at),
    height: (p) => ground(g, p, null),
    cover: (p) => {
      const c: Cover = { grass: 0, rubble: 0, mottle: 0, clump: 0 };
      ground(g, p, c);
      return c;
    },
    sample: (p, cover) => ground(g, p, cover),
  };
}
