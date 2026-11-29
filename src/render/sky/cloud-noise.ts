import {
  LinearFilter,
  RepeatWrapping,
  Storage3DTexture,
  type StorageTexture,
} from 'three/webgpu';
import {
  Fn,
  clamp,
  dot,
  float,
  floor,
  fract,
  instanceIndex,
  length,
  max,
  min,
  mix,
  mod,
  normalize,
  select,
  smoothstep,
  textureStore,
  uvec2,
  uvec3,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { storageTable, type Compute, WORKGROUP } from '../gpu.ts';
import {
  hash3,
  ramp,
  type FloatNode,
  type Vec2Node,
  type Vec3Node,
} from '../tsl.ts';
import {
  SHAPE_N,
  DETAIL_N,
  WEATHER_N,
  CELL_SIZES,
  WARP,
  WARP_PERIODS,
  RAGGED,
  RAGGED_PERIODS,
} from './tuning.ts';
import { SMOOTHER_TERMS } from '../../math/scalar.ts';
import { XYZ } from '../../math/sphere.ts';

const FARTHEST_CELL = 4;
const HEIGHT_GAIN = 0.9;
const HEIGHT_FLOOR = 0.1;
const SHAPE_PERIODS = 4;
const SHAPE_OCTAVES = 3;
const SHAPE_PERLIN_GAIN = 1.1;
const COARSE_CELLS = 4;
const MIDDLE_CELLS = 8;
const FINE_CELLS = 16;
const COARSE_SHARE = 0.625;
const MIDDLE_SHARE = 0.25;
const FINE_SHARE = 0.125;
const WARP_X_SLICE = 0.1;
const WARP_OCTAVES = 3;
const WARP_Y_SLICE = 0.7;
const RAGGED_SLICE = 0.3;
const RAGGED_OCTAVES = 3;
const FIELD_EDGE = 0.35;
const FIELD_PERIODS = 3;
const FIELD_OCTAVES = 3;

function volume(n: number): Storage3DTexture {
  const t = new Storage3DTexture(n, n, n);
  t.wrapS = t.wrapT = t.wrapR = RepeatWrapping;
  t.minFilter = t.magFilter = LinearFilter;
  t.generateMipmaps = false;
  return t;
}

const worley = Fn(([p, period]: [Vec3Node, FloatNode]) => {
  const cell = floor(p),
    f = fract(p);
  let near: FloatNode = float(FARTHEST_CELL);
  for (let z = -1; z <= 1; z++)
    for (let y = -1; y <= 1; y++)
      for (let x = -1; x <= 1; x++) {
        const o = vec3(x, y, z);
        near = min(near, length(o.add(hash3(mod(cell.add(o), period))).sub(f)));
      }
  return clamp(float(1).sub(near), 0, 1);
}).setLayout({
  name: 'worley',
  type: 'float',
  inputs: [
    { name: 'p', type: 'vec3' },
    { name: 'period', type: 'float' },
  ],
});

const perlin = Fn(([p, period]: [Vec3Node, FloatNode]) => {
  const i = floor(p),
    f = fract(p);
  const u = f
    .mul(f)
    .mul(f)
    .mul(
      f
        .mul(f.mul(SMOOTHER_TERMS[0]).sub(SMOOTHER_TERMS[1]))
        .add(SMOOTHER_TERMS[2])
    );
  const g = (x: number, y: number, z: number): FloatNode => {
    const o = vec3(x, y, z);
    return dot(
      normalize(
        hash3(mod(i.add(o), period))
          .mul(2)
          .sub(1)
      ),
      f.sub(o)
    );
  };
  const a = mix(
    mix(g(0, 0, 0), g(1, 0, 0), u.x),
    mix(g(0, 1, 0), g(1, 1, 0), u.x),
    u.y
  );
  const b = mix(
    mix(g(0, 0, 1), g(1, 0, 1), u.x),
    mix(g(0, 1, 1), g(1, 1, 1), u.x),
    u.y
  );
  return mix(a, b, u.z);
}).setLayout({
  name: 'perlin',
  type: 'float',
  inputs: [
    { name: 'p', type: 'vec3' },
    { name: 'period', type: 'float' },
  ],
});

const cells = Fn(([p, period]: [Vec2Node, FloatNode]) => {
  const cell = floor(p),
    f = fract(p);
  const best = vec2(0, 0).toVar();
  for (let y = -1; y <= 1; y++)
    for (let x = -1; x <= 1; x++) {
      const o = vec2(x, y);
      const h = hash3(vec3(mod(cell.add(o), period), period));
      const v = h.z.mul(h.z).mul(HEIGHT_GAIN).add(HEIGHT_FLOOR);
      const c = v.sub(length(o.add(h.xy).sub(f)));
      best.assign(select(c.greaterThan(best.x), vec2(c, v), best));
    }
  return best;
}).setLayout({
  name: 'cells',
  type: 'vec2',
  inputs: [
    { name: 'p', type: 'vec2' },
    { name: 'period', type: 'float' },
  ],
});

const perlinFbm = (p: Vec3Node, f: number, octaves: number): FloatNode => {
  let sum: FloatNode = float(0);
  let amp = 0.5;
  for (let o = 0; o < octaves; o++, f *= 2, amp *= 0.5)
    sum = sum.add(perlin(p.mul(f), float(f)).mul(amp));
  return sum;
};

function texel3(n: number) {
  const x = instanceIndex.mod(n),
    y = instanceIndex.div(n).mod(n),
    z = instanceIndex.div(n * n);
  return { at: uvec3(x, y, z), uvw: vec3(x, y, z).add(0.5).div(n) };
}

const shapeKernel = (shapeVolume: Storage3DTexture) =>
  Fn(() => {
    const { at, uvw } = texel3(SHAPE_N);
    const pn = clamp(
      perlinFbm(uvw, SHAPE_PERIODS, SHAPE_OCTAVES)
        .mul(SHAPE_PERLIN_GAIN)
        .add(0.5),
      0,
      1
    );
    const w4 = worley(uvw.mul(COARSE_CELLS), float(COARSE_CELLS)),
      w8 = worley(uvw.mul(MIDDLE_CELLS), float(MIDDLE_CELLS)),
      w16 = worley(uvw.mul(FINE_CELLS), float(FINE_CELLS));
    const wf = w4
      .mul(COARSE_SHARE)
      .add(w8.mul(MIDDLE_SHARE))
      .add(w16.mul(FINE_SHARE));
    const pw = ramp(pn, wf.sub(1), 1);
    textureStore(shapeVolume, at, vec4(pw, w4, w8, w16));
  })().compute(SHAPE_N ** XYZ, [WORKGROUP]);

const detailKernel = (detailVolume: Storage3DTexture) =>
  Fn(() => {
    const { at, uvw } = texel3(DETAIL_N);
    textureStore(
      detailVolume,
      at,
      vec4(
        worley(uvw.mul(COARSE_CELLS), float(COARSE_CELLS)),
        worley(uvw.mul(MIDDLE_CELLS), float(MIDDLE_CELLS)),
        worley(uvw.mul(FINE_CELLS), float(FINE_CELLS)),
        1
      )
    );
  })().compute(DETAIL_N ** XYZ, [WORKGROUP]);

export const WEATHER_TILE = 40;
export const POTENTIAL_DECILES = [
  0, 0, 0.0187, 0.0773, 0.1297, 0.1812, 0.2356, 0.2972, 0.3745, 0.495, 0.8682,
] as const;

const weatherKernel = (weatherMap: StorageTexture) =>
  Fn(() => {
    const x = instanceIndex.mod(WEATHER_N),
      y = instanceIndex.div(WEATHER_N);
    const uv0 = vec2(x, y).add(0.5).div(WEATHER_N);
    const warp = vec2(
      perlinFbm(vec3(uv0, WARP_X_SLICE), WARP_PERIODS, WARP_OCTAVES),
      perlinFbm(vec3(uv0, WARP_Y_SLICE), WARP_PERIODS, WARP_OCTAVES)
    );
    const uv = uv0.add(warp.mul(WARP / WEATHER_TILE));
    const potential = float(0).toVar();
    for (const size of CELL_SIZES) {
      const n = WEATHER_TILE / size;
      potential.assign(max(potential, cells(uv.mul(n), float(n)).x.mul(size)));
    }
    const ragged = perlinFbm(
      vec3(uv0, RAGGED_SLICE),
      RAGGED_PERIODS,
      RAGGED_OCTAVES
    ).mul(RAGGED);
    const field = smoothstep(
      -FIELD_EDGE,
      FIELD_EDGE,
      perlinFbm(vec3(uv0, 0.5), FIELD_PERIODS, FIELD_OCTAVES)
    );
    textureStore(
      weatherMap,
      uvec2(x, y),
      vec4(max(potential.add(ragged), 0), field, 0, 1)
    );
  })().compute(WEATHER_N * WEATHER_N, [WORKGROUP]);

export interface CloudNoise {
  shape: Storage3DTexture;
  detail: Storage3DTexture;
  weather: StorageTexture;
  bake: Compute[];
}

export function createCloudNoise(): CloudNoise {
  const shape = volume(SHAPE_N);
  const detail = volume(DETAIL_N);
  const weather = storageTable(WEATHER_N, WEATHER_N, { wrap: RepeatWrapping });
  const bake: Compute[] = [
    shapeKernel(shape),
    detailKernel(detail),
    weatherKernel(weather),
  ];
  return { shape, detail, weather, bake };
}
