import { stopwatch } from '../stopwatch.ts';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { lines, writeJson } from '../out.ts';
import { R, normalize, type Vec3 } from '../../src/math/sphere.ts';
import { cellOf } from '../../src/planet/cells.ts';
import type { Cover } from '../../src/planet/land/planet.ts';
import {
  BANDS,
  duneHeight,
  terrainPlanet,
} from '../../src/planet/land/planet-terrain.ts';
import { clamp, lerp as mix } from '../../src/math/scalar.ts';
import {
  TERRAIN,
  createTerrain,
  type Terrain,
} from '../../src/planet/land/terrain.ts';
import { linearToSrgb } from '../../src/math/color.ts';
import {
  ROCK,
  SAND,
  SAND_DRY,
  SAND_DUNE,
  SAND_LOAM,
  SAND_SHORE,
  SEABED_SAND,
  SEA_DEEP,
  SEA_MIDDLE,
  SEA_SHALLOW,
  type Rgb,
  type Tones,
} from '../../src/render/palette.ts';
import { png } from './png.ts';

export interface TerrainScenario {
  kind: 'terrain';
  seeds: number[];
  shares: number[];
  size?: number;
}

const MAP = {
  loamClump: 0.25,
  duneRagged: 6,
  rockMottle: 0.3,
  shallow: 3,
  middle: 12,
  deep: 30,
  shallowFloor: 0.35,
  rim: 2,
  tiltDegrees: 25,
  space: 18,
  light: 0.75,
  slope: 1.5,
  limbDark: 0.6,
  marked: 0.75,
  dug: [0.8, 0.02, 0.02],
  filled: [0.3, 0.05, 0.65],
} as const;
const DUG = 1;
const FILLED = 2;
const RGB = 3;
const BYTE = 255;
const HALF_TURN_DEGREES = 180;
const PERCENT = 100;
const GLOBE = 512;
const SEED_COLUMN = 4;

const lerp = (a: Rgb, b: Rgb, t: number): Rgb => {
  const k = clamp(t);
  return [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
};
const step = (v: number, at: number) => (v >= at ? 1 : 0);
const srgb = (v: number) => Math.round(BYTE * linearToSrgb(Math.min(v, 1)));

function land(h: number, c: Cover, dune: number): Tones {
  const mottle = c.mottle - 0.5,
    level = h + mottle * BANDS.ragged;
  const layers: [Tones, number][] = [
    [SAND, step(level, BANDS.beach)],
    [SAND_DRY, step(level, BANDS.dry)],
    [
      SAND_LOAM,
      step(c.grass + (c.clump - 0.5) * MAP.loamClump, BANDS.loam) *
        step(level, BANDS.dry),
    ],
    [SAND_DUNE, step(level + mottle * BANDS.ragged * MAP.duneRagged, dune)],
    [
      ROCK,
      step(c.rubble + mottle * MAP.rockMottle, BANDS.rubble) *
        step(level, BANDS.dry),
    ],
  ];
  return layers.reduce<Tones>(
    (under, [t, share]) => ({
      lit: lerp(under.lit, t.lit, share),
      shadow: lerp(under.shadow, t.shadow, share),
    }),
    SAND_SHORE
  );
}
const sea = (d: number): Rgb =>
  d < MAP.shallow
    ? lerp(
        SEABED_SAND.lit,
        SEA_SHALLOW,
        MAP.shallowFloor + (1 - MAP.shallowFloor) * (d / MAP.shallow)
      )
    : d < MAP.middle
      ? lerp(
          SEA_SHALLOW,
          SEA_MIDDLE,
          (d - MAP.shallow) / (MAP.middle - MAP.shallow)
        )
      : lerp(SEA_MIDDLE, SEA_DEEP, (d - MAP.middle) / (MAP.deep - MAP.middle));

interface Globes {
  readonly W: number;
  readonly H: number;
  readonly hs: Float32Array;
}

const heightAt = ({ W, hs }: Globes, k: number, a: number, b: number) =>
  Number.isNaN(hs[b * W + a]) ? hs[k] : hs[b * W + a];

function globes(
  t: Terrain,
  seed: number,
  size: number,
  marks: boolean
): Uint8Array {
  const W = size * 2,
    H = size,
    r = size / 2 - MAP.rim,
    tilt = (MAP.tiltDegrees * Math.PI) / HALF_TURN_DEGREES;
  const hs = new Float32Array(W * H).fill(NaN),
    cs = new Int32Array(W * H).fill(-1),
    zs = new Float32Array(W * H);
  const planet = terrainPlanet(t, seed),
    cover: Cover = { grass: 0, rubble: 0, mottle: 0, clump: 0 },
    tones: Tones[] = [];
  for (let g = 0; g < 2; g++) {
    for (let j = 0; j < H; j++)
      for (let i = 0; i < size; i++) {
        const x = (i - size / 2) / r,
          y = (size / 2 - j) / r,
          d = x * x + y * y;
        if (d > 1) continue;
        const z = Math.sqrt(1 - d);
        const y1 = y * Math.cos(tilt) + z * Math.sin(tilt),
          z1 = -y * Math.sin(tilt) + z * Math.cos(tilt);
        const p: Vec3 = g === 0 ? [x, y1, z1] : [-x, y1, -z1];
        const u = normalize(p),
          k = j * W + g * size + i;
        hs[k] = planet.sample(u, cover);
        cs[k] = cellOf(u);
        zs[k] = z;
        tones[k] = land(hs[k], cover, duneHeight(t.stats.summit));
      }
  }
  const rgb = new Uint8Array(W * H * RGB).fill(MAP.space),
    mpp = R / r,
    gl: Globes = { W, H, hs };
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const k = j * W + i;
      if (Number.isNaN(hs[k])) continue;
      const dx =
        (heightAt(gl, k, Math.min(i + 1, W - 1), j) -
          heightAt(gl, k, Math.max(i - 1, 0), j)) /
        (2 * mpp);
      const dz =
        (heightAt(gl, k, i, Math.min(j + 1, H - 1)) -
          heightAt(gl, k, i, Math.max(j - 1, 0))) /
        (2 * mpp);
      const light = clamp(MAP.light + (-dx + dz) * MAP.slope),
        limb = MAP.limbDark + (1 - MAP.limbDark) * zs[k];
      let c =
        hs[k] > 0 ? lerp(tones[k].shadow, tones[k].lit, light) : sea(-hs[k]);
      if (marks && t.changed[cs[k]] === DUG) c = lerp(c, MAP.dug, MAP.marked);
      if (marks && t.changed[cs[k]] === FILLED)
        c = lerp(c, MAP.filled, MAP.marked);
      for (let ch = 0; ch < RGB; ch++) rgb[k * RGB + ch] = srgb(c[ch] * limb);
    }
  return rgb;
}

const pct = (x: number) => `${(PERCENT * x).toFixed(1)}%`;
const CELL = 200;

export function runTerrain(sc: TerrainScenario, dir: string): boolean {
  const { seeds, shares } = sc,
    size = sc.size ?? TERRAIN.size;
  const sheetW = shares.length * CELL * 2,
    sheet = new Uint8Array(sheetW * seeds.length * CELL * RGB),
    stats = lines(join(dir, 'stats.jsonl')),
    bad: string[] = [];
  console.log(
    'seed land  | before→after land | sailable before→after | water bodies | channels dug (m²) | ponds filled (m²)' +
      ' | landmasses, largest | summit | ms'
  );
  for (const [row, seed] of seeds.entries()) {
    for (const [col, land] of shares.entries()) {
      const t0 = stopwatch();
      const t = createTerrain(seed, { ...TERRAIN, land, size });
      const ms = t0.took(),
        s = t.stats;
      if (s.sailableAfter !== 1)
        bad.push(
          `seed ${seed} land ${land}: ${s.sailableAfter} sailable bodies`
        );
      stats.write({ seed, land, size, ms: Math.round(ms), ...s });
      console.log(
        `${String(seed).padStart(SEED_COLUMN)} ${land.toFixed(2)} | ${pct(s.landBefore)}→${pct(s.landAfter)}` +
          ` | ${s.sailableBefore}→${s.sailableAfter} | ${s.waterBodies} | ${s.channels} (${s.dugArea.toFixed(0)})` +
          ` | ${s.filled} (${s.filledArea.toFixed(0)}) | ${s.landmasses}, ${pct(s.largestLand)} | ${s.summit.toFixed(1)} m` +
          ` | ${ms.toFixed(0)}`
      );
      const name = join(dir, `s${seed}-l${land}`);
      writeFileSync(
        `${name}.png`,
        png(GLOBE * 2, GLOBE, globes(t, seed, GLOBE, false))
      );
      writeFileSync(
        `${name}-marks.png`,
        png(GLOBE * 2, GLOBE, globes(t, seed, GLOBE, true))
      );
      const small = globes(t, seed, CELL, true);
      for (let j = 0; j < CELL; j++)
        sheet.set(
          small.subarray(j * CELL * 2 * RGB, (j + 1) * CELL * 2 * RGB),
          ((row * CELL + j) * sheetW + col * CELL * 2) * RGB
        );
    }
  }
  stats.close();
  writeFileSync(
    join(dir, 'sheet.png'),
    png(sheetW, seeds.length * CELL, sheet)
  );
  writeJson(join(dir, 'summary.json'), {
    scenario: sc,
    maps: seeds.length * shares.length,
    bad,
  });
  for (const b of bad) console.log(`MORE THAN ONE SAILABLE BODY: ${b}`);
  console.log(
    `→ ${dir}  (summary.json; stats.jsonl; s<seed>-l<share>.png and -marks.png; sheet.png)`
  );
  return bad.length === 0;
}
