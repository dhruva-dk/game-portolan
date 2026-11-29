import {
  Matrix4,
  NearestFilter,
  StorageTexture,
  Vector3,
  type ComputeNode,
  type TextureNode,
  type UniformNode,
} from 'three/webgpu';
import {
  Fn,
  If,
  abs,
  clamp,
  float,
  floor,
  fract,
  instanceIndex,
  int,
  interleavedGradientNoise,
  ivec2,
  max,
  min,
  mix,
  normalize,
  select,
  smoothstep,
  texture,
  textureLoad,
  textureStore,
  uniform,
  uvec2,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { storageTable, type Compute, WORKGROUP } from '../gpu.ts';
import type { View } from '../view/view.ts';
import { createCloudNoise, type CloudNoise } from './cloud-noise.ts';
import {
  BASE,
  DIFFUSION,
  SIGMA,
  TOP,
  createCloudField,
  type CloudField,
} from './cloud-field.ts';
import type { Tables } from './tables.ts';
import {
  clampInts,
  loop,
  type FloatNode,
  type Vec2Node,
  type Vec3Node,
  type Vec4Node,
  FARTHEST,
} from '../tsl.ts';
import {
  MAX_STEPS,
  BLEND,
  SHADOW_EXTENT,
  SHADOW_N,
  SHADOW_STEPS,
} from './tuning.ts';
import { CATMULL_ROM } from '../../math/scalar.ts';
import { METERS_PER_KILOMETER } from './atmosphere.ts';

const JITTER_FRAMES = 4;
const JITTER_PERIOD = 4096;
const PLASTIC_X = 0.7548777;
const PLASTIC_Y = 0.5698403;
const GOLDEN = 0.618034;
const MARGIN = 0.1;
const LOWEST_SUN = 0.05;
const SHADOW_DEPTH = 0.4;
const DRIFT_RISE = 0.002;
const SHADOW_EVERY = 4;

const LATTICE = [
  [0, 0],
  [1, 1],
  [1, 0],
  [0, 1],
];

function catmullRom(
  tex: StorageTexture,
  uv: Vec2Node,
  size: Vec2Node
): Vec4Node {
  const s = uv.mul(size);
  const t1 = floor(s.sub(0.5)).add(0.5);
  const f = s.sub(t1);
  const w0 = f.mul(f.mul(f.mul(-0.5).add(1)).sub(0.5));
  const w1 = f
    .mul(f)
    .mul(f.mul(CATMULL_ROM[1][0] / 2).sub(-CATMULL_ROM[1][1] / 2))
    .add(1);
  const w2 = f.mul(
    f.mul(f.mul(CATMULL_ROM[2][0] / 2).add(CATMULL_ROM[2][1] / 2)).add(0.5)
  );
  const w3 = f.mul(f).mul(f.mul(0.5).sub(0.5));
  const w12 = w1.add(w2);
  const t0 = t1.sub(1).div(size),
    t3 = t1.add(2).div(size),
    t12 = t1.add(w2.div(w12)).div(size);
  const at = (x: FloatNode, y: FloatNode) =>
    texture(tex).sample(vec2(x, y)).level(float(0));
  const sum = at(t12.x, t0.y)
    .mul(w12.x.mul(w0.y))
    .add(at(t0.x, t12.y).mul(w0.x.mul(w12.y)))
    .add(at(t12.x, t12.y).mul(w12.x.mul(w12.y)))
    .add(at(t3.x, t12.y).mul(w3.x.mul(w12.y)))
    .add(at(t12.x, t3.y).mul(w12.x.mul(w3.y)));
  const weight = w12.x
    .mul(w0.y)
    .add(w0.x.mul(w12.y))
    .add(w12.x.mul(w12.y))
    .add(w3.x.mul(w12.y))
    .add(w12.x.mul(w3.y));
  return sum.div(weight);
}

interface CameraInputs {
  projectionInverse: UniformNode<'mat4', Matrix4>;
  cameraWorld: UniformNode<'mat4', Matrix4>;
  previousViewProjection: UniformNode<'mat4', Matrix4>;
  previousFrame: {
    east: UniformNode<'vec3', Vector3>;
    up: UniformNode<'vec3', Vector3>;
    south: UniformNode<'vec3', Vector3>;
    dip: UniformNode<'float', number>;
  };
  shift: UniformNode<'vec3', Vector3>;
  frameIndex: UniformNode<'uint', number>;
}

function cameraInputs(): CameraInputs {
  return {
    projectionInverse: uniform(new Matrix4()),
    cameraWorld: uniform(new Matrix4()),
    previousViewProjection: uniform(new Matrix4()),
    previousFrame: {
      east: uniform(new Vector3(1, 0, 0)),
      up: uniform(new Vector3(0, 1, 0)),
      south: uniform(new Vector3(0, 0, 1)),
      dip: uniform(0),
    },
    shift: uniform(new Vector3()),
    frameIndex: uniform(0, 'uint'),
  };
}

interface Passes {
  readonly history: StorageTexture[];
  readonly historyDistance: StorageTexture[];
  readonly cell: UniformNode<'vec3', Vector3>;
  readonly marchKernel: ComputeNode;
  readonly resolveKernels: ComputeNode[];
  dispose(): void;
}

function createPasses(
  width: number,
  height: number,
  view: View,
  field: CloudField,
  cam: CameraInputs
): Passes {
  const rayAt = (uv: Vec2Node): Vec3Node => {
    const ndc = vec4(uv.x.mul(2).sub(1), float(1).sub(uv.y.mul(2)), 1, 1);
    const camera = cam.projectionInverse.mul(ndc);
    return view.toSky(
      cam.cameraWorld.mul(vec4(camera.xyz.div(camera.w), 0)).xyz
    );
  };

  const HW = Math.max(1, Math.ceil(width / 2)),
    HH = Math.max(1, Math.ceil(height / 2));
  const MW = Math.ceil(HW / 2),
    MH = Math.ceil(HH / 2);
  const nearest = { filter: NearestFilter };
  const marched = storageTable(MW, MH, nearest);
  const marchedDistance = storageTable(MW, MH, nearest);
  const history = [storageTable(HW, HH), storageTable(HW, HH)];
  const historyDistance = [
    storageTable(HW, HH, nearest),
    storageTable(HW, HH, nearest),
  ];
  const cell = uniform(new Vector3());

  const marchKernel = Fn(() => {
    const x = instanceIndex.mod(MW),
      y = instanceIndex.div(MW);
    const px = vec2(x, y).mul(2).add(cell.xy);
    const f = float(cam.frameIndex.div(JITTER_FRAMES).mod(JITTER_PERIOD));
    const d = rayAt(
      px
        .add(fract(vec2(f.mul(PLASTIC_X), f.mul(PLASTIC_Y)).add(0.5)))
        .div(vec2(HW, HH))
    );
    const distance = float(0).toVar();
    const start = fract(
      interleavedGradientNoise(px).add(float(cam.frameIndex).mul(GOLDEN))
    );
    const result = field.march(d, MAX_STEPS, start, distance, true);
    textureStore(marched, uvec2(x, y), result);
    textureStore(marchedDistance, uvec2(x, y), vec4(distance, 0, 0, 1));
  })().compute(MW * MH, [WORKGROUP]);

  const spread = (p: Vec2Node): Vec4Node => {
    const q = p.sub(cell.xy).mul(0.5),
      base = floor(q),
      t = q.sub(base),
      b = ivec2(base);
    const at = (i: number, j: number) =>
      textureLoad(
        marched,
        clampInts(b.add(ivec2(i, j)), ivec2(0, 0), ivec2(MW - 1, MH - 1))
      );
    return mix(mix(at(0, 0), at(1, 0), t.x), mix(at(0, 1), at(1, 1), t.x), t.y);
  };

  const resolveKernels = [0, 1].map((write) => {
    const read = 1 - write;
    return Fn(() => {
      const x = instanceIndex.mod(HW),
        y = instanceIndex.div(HW);
      const m = ivec2(int(x).div(2), int(y).div(2));
      const fresh = int(x)
        .mod(2)
        .equal(int(cell.x))
        .and(int(y).mod(2).equal(int(cell.y)));
      const current = textureLoad(marched, m).toVar();
      const out = spread(vec2(x, y)).toVar();
      const outDistance = textureLoad(marchedDistance, m).x.toVar();
      const uv = vec2(x, y).add(0.5).div(vec2(HW, HH));
      const then = rayAt(uv).mul(outDistance).add(cam.shift);
      const clip = cam.previousViewProjection.mul(
        vec4(view.fromSky(normalize(then), cam.previousFrame), 0)
      );
      const prev = vec2(
        clip.x.div(clip.w).mul(0.5).add(0.5),
        float(0.5).sub(clip.y.div(clip.w).mul(0.5))
      );
      const onScreen = prev.x
        .greaterThanEqual(0)
        .and(prev.x.lessThanEqual(1))
        .and(prev.y.greaterThanEqual(0))
        .and(prev.y.lessThanEqual(1))
        .and(clip.w.greaterThan(0));
      If(onScreen, () => {
        const old = catmullRom(history[read], prev, vec2(HW, HH));
        const lo = vec4(FARTHEST).toVar(),
          hi = vec4(-FARTHEST).toVar();
        for (let j = -1; j <= 1; j++)
          for (let i = -1; i <= 1; i++) {
            const s = textureLoad(
              marched,
              clampInts(m.add(ivec2(i, j)), ivec2(0, 0), ivec2(MW - 1, MH - 1))
            );
            lo.assign(min(lo, s));
            hi.assign(max(hi, s));
          }
        const margin = hi.sub(lo).mul(MARGIN);
        const held = clamp(old, lo.sub(margin), hi.add(margin));
        out.assign(select(fresh, mix(held, current, BLEND), held));
      });
      textureStore(history[write], uvec2(x, y), out);
      textureStore(
        historyDistance[write],
        uvec2(x, y),
        vec4(outDistance, 0, 0, 1)
      );
    })().compute(HW * HH, [WORKGROUP]);
  });

  return {
    history,
    historyDistance,
    cell,
    marchKernel,
    resolveKernels,
    dispose() {
      for (const t of [
        marched,
        marchedDistance,
        ...history,
        ...historyDistance,
      ])
        t.dispose();
      for (const k of [marchKernel, ...resolveKernels]) k.dispose();
    },
  };
}

interface CloudShadow {
  readonly kernel: ComputeNode;
  readonly center: UniformNode<'vec3', Vector3>;
  readonly at: (p: Vec3Node) => FloatNode;
}

function createShadow(view: View, field: CloudField): CloudShadow {
  const { eye, sunDir } = field.inputs;
  const map = storageTable(SHADOW_N, SHADOW_N);
  const center = uniform(new Vector3());

  const kernel = Fn(() => {
    const x = instanceIndex.mod(SHADOW_N),
      y = instanceIndex.div(SHADOW_N);
    const ground = vec2(x, y)
      .add(0.5)
      .div(SHADOW_N)
      .sub(0.5)
      .mul(SHADOW_EXTENT);
    const sea = vec3(
      ground.x.add(center.x).sub(eye.x),
      eye.y.negate(),
      ground.y.add(center.z).sub(eye.z)
    );
    const up = max(sunDir.y, LOWEST_SUN);
    const t0 = float(BASE).div(up),
      t1 = float(TOP).div(up);
    const dt = t1.sub(t0).div(SHADOW_STEPS);
    const tau = float(0).toVar();
    loop('ss', SHADOW_STEPS, (i) => {
      tau.addAssign(
        field
          .density(sea.add(sunDir.mul(t0.add(float(i).add(0.5).mul(dt)))))
          .mul(SIGMA)
          .mul(dt)
      );
    });
    textureStore(
      map,
      uvec2(x, y),
      vec4(float(1).div(tau.mul(DIFFUSION).add(1)), 0, 0, 1)
    );
  })().compute(SHADOW_N * SHADOW_N, [WORKGROUP]);

  return {
    kernel,
    center,
    at: (p: Vec3Node): FloatNode => {
      const uv = view
        .local(p)
        .mul(1 / METERS_PER_KILOMETER)
        .add(eye.xz)
        .sub(center.xz)
        .div(SHADOW_EXTENT)
        .add(0.5);
      const edge = smoothstep(
        0.5,
        SHADOW_DEPTH,
        max(abs(uv.x.sub(0.5)), abs(uv.y.sub(0.5)))
      );
      return mix(float(1), texture(map).sample(uv).level(float(0)).r, edge);
    },
  };
}

export interface CloudInputs {
  coverage: number;
  wind: { x: number; y: number };
  sunDirection: Vector3;
}

interface Sized {
  readonly wide: number;
  readonly high: number;
  readonly passes: Passes;
}

function resized(
  s: Sized,
  width: number,
  height: number,
  make: (width: number, height: number) => Passes
): Sized {
  if (width === s.wide && height === s.high) return s;
  s.passes.dispose();
  return { wide: width, high: height, passes: make(width, height) };
}

interface Seen {
  readonly viewProjection: Matrix4;
  readonly east: Vector3;
  readonly up: Vector3;
  readonly south: Vector3;
  dip: number;
}

export interface Clouds {
  readonly at: (uv: Vec2Node) => { color: Vec4Node; meters: FloatNode };
  readonly shadow: (p: Vec3Node) => FloatNode;
  readonly along: CloudField['along'];
  readonly bake: CloudNoise['bake'];
  readonly shape: CloudNoise['shape'];
  readonly view: View;
  readonly field: CloudField;
  readonly cam: CameraInputs;
  readonly shadowPass: CloudShadow;
  readonly historyTexture: TextureNode;
  readonly historyDistanceTexture: TextureNode;
  readonly seen: Seen;
  readonly due: Compute[];
  sized: Sized;
  frame: number;
  last: readonly number[] | null;
}

export function createClouds(view: View, tables: Tables): Clouds {
  const noise = createCloudNoise();
  const field = createCloudField(tables, noise);
  const cam = cameraInputs();
  const shadow = createShadow(view, field);

  const passes = createPasses(1, 1, view, field, cam);
  const seen: Seen = {
    viewProjection: new Matrix4(),
    east: new Vector3(1, 0, 0),
    up: new Vector3(0, 1, 0),
    south: new Vector3(0, 0, 1),
    dip: 0,
  };
  const historyTexture = texture(passes.history[0]);
  const historyDistanceTexture = texture(passes.historyDistance[0]);

  return {
    at(uv: Vec2Node): { color: Vec4Node; meters: FloatNode } {
      return {
        color: historyTexture.sample(uv),
        meters: historyDistanceTexture.sample(uv).x.mul(METERS_PER_KILOMETER),
      };
    },
    shadow: shadow.at,
    along: field.along,
    bake: noise.bake,
    shape: noise.shape,
    view,
    field,
    cam,
    shadowPass: shadow,
    historyTexture,
    historyDistanceTexture,
    seen,
    due: [],
    sized: { wide: 0, high: 0, passes },
    frame: 0,
    last: null,
  };
}

export function cloudsDue(
  c: Clouds,
  inputs: CloudInputs,
  dt: number,
  width: number,
  height: number
): readonly Compute[] {
  const { view, field, cam, seen, due } = c;
  const { coverage, drift, sunDir, eye } = field.inputs;
  const sized = resized(c.sized, width, height, (w, h) =>
    createPasses(w, h, view, field, cam)
  );
  if (sized !== c.sized) {
    c.sized = sized;
    c.frame = 0;
  }
  const passes = sized.passes,
    frame = c.frame;
  coverage.set(inputs.coverage);
  const carryX = (inputs.wind.x * dt) / METERS_PER_KILOMETER,
    carryZ = (inputs.wind.y * dt) / METERS_PER_KILOMETER;
  drift.value.x += carryX;
  drift.value.z += carryZ;
  drift.value.y += dt * DRIFT_RISE;
  sunDir.value.copy(inputs.sunDirection);
  const { position, frame: f, height: h } = view.eye;
  const last = c.last;
  let stepX = 0,
    stepZ = 0;
  if (last) {
    const sx = position[0] - last[0],
      sy = position[1] - last[1],
      sz = position[2] - last[2];
    stepX =
      (sx * f.east[0] + sy * f.east[1] + sz * f.east[2]) / METERS_PER_KILOMETER;
    stepZ =
      -(sx * f.north[0] + sy * f.north[1] + sz * f.north[2]) /
      METERS_PER_KILOMETER;
  }
  eye.value.x += stepX;
  eye.value.z += stepZ;
  const climb = h / METERS_PER_KILOMETER - eye.value.y;
  eye.value.y = h / METERS_PER_KILOMETER;
  c.last = position;
  cam.shift.value.set(stepX - carryX, climb, stepZ - carryZ);
  cam.projectionInverse.value.copy(view.eye.projectionInverse);
  cam.cameraWorld.value.copy(view.eye.world);
  cam.frameIndex.value = frame;
  const then = cam.previousFrame;
  cam.previousViewProjection.value.copy(seen.viewProjection);
  then.east.value.copy(seen.east);
  then.up.value.copy(seen.up);
  then.south.value.copy(seen.south);
  then.dip.value = seen.dip;
  seen.viewProjection.copy(view.eye.viewProjection);
  seen.east.set(f.east[0], f.east[1], f.east[2]);
  seen.up.set(f.up[0], f.up[1], f.up[2]);
  seen.south.set(-f.north[0], -f.north[1], -f.north[2]);
  seen.dip = view.eye.dip;

  const [cx, cy] = LATTICE[frame % 4];
  passes.cell.value.set(cx, cy, 0);
  const write = frame % 2;
  due.length = 0;
  due.push(passes.marchKernel, passes.resolveKernels[write]);
  c.historyTexture.value = passes.history[write];
  c.historyDistanceTexture.value = passes.historyDistance[write];

  if (frame % SHADOW_EVERY === 0) {
    c.shadowPass.center.value.set(
      Math.round(eye.value.x),
      0,
      Math.round(eye.value.z)
    );
    due.push(c.shadowPass.kernel);
  }
  c.frame++;
  return due;
}
