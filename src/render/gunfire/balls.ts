import {
  DoubleSide,
  DynamicDrawUsage,
  IcosahedronGeometry,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  Mesh,
  MeshBasicNodeMaterial,
} from 'three/webgpu';
import {
  abs,
  attribute,
  cameraPosition,
  cross,
  float,
  max,
  mix,
  normalize,
  pow,
  select,
  smoothstep,
  varying,
  vec3,
} from 'three/tsl';
import { type GunKind, gunOrder, KINDS } from '../../sim/gun-kinds.ts';
import { BALL_IRON, BALL_SPARK, TRACER } from '../palette.ts';
import type { BallDraw } from '../snapshot.ts';
import { additive, quad, XYZW } from '../gpu.ts';
import type { FloatNode } from '../tsl.ts';
import { BALLS, STREAK, RIM, TRACER_WIDE, TRACER_PIXELS } from './tuning.ts';
import { XYZ } from '../../math/sphere.ts';

const STRIDE = 8;
const SLOWEST = 1e-3;
const IRON_EDGE = 0.12;
const TAPER = 0.75;
const TRACER_CORE = 0.4;
const TRACER_ORDER = 3;

interface Shot {
  size: number;
  pixels: number;
  long: number;
  hot: number;
  tracer: number;
  glow: number;
  trail: number;
  puff: number;
}
export const SHOT: Record<GunKind, Shot> = {
  cannon: {
    size: 0.16,
    pixels: 6,
    long: 0,
    hot: 1,
    tracer: 0.09,
    glow: 1,
    trail: 3,
    puff: 0.3,
  },
  scatter: {
    size: 0.07,
    pixels: 3,
    long: 0,
    hot: 1.3,
    tracer: 0.035,
    glow: 0.8,
    trail: 0,
    puff: 0,
  },
  repeater: {
    size: 0.07,
    pixels: 3,
    long: 0,
    hot: 1.5,
    tracer: 0.2,
    glow: 1.8,
    trail: 0,
    puff: 0,
  },
  harpoon: {
    size: 0.05,
    pixels: 3,
    long: 0.8,
    hot: 0,
    tracer: 0,
    glow: 0,
    trail: 0,
    puff: 0,
  },
  mortar: {
    size: 0.26,
    pixels: 8,
    long: 0,
    hot: 0.7,
    tracer: 0.06,
    glow: 0.7,
    trail: 2,
    puff: 0.55,
  },
};

const byKind = (k: FloatNode, f: (s: Shot) => number): FloatNode =>
  KINDS.slice(0, -1).reduceRight<FloatNode>(
    (rest, kind, i) => select(k.lessThan(i + 0.5), float(f(SHOT[kind])), rest),
    float(f(SHOT[KINDS[KINDS.length - 1]]))
  );

export function createBalls(pixel: FloatNode) {
  const ico = new IcosahedronGeometry(1, 1);
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', ico.getAttribute('position'));
  const data = new Float32Array(BALLS * STRIDE);
  const buffer = new InstancedInterleavedBuffer(data, STRIDE).setUsage(
    DynamicDrawUsage
  );
  g.setAttribute('ballAt', new InterleavedBufferAttribute(buffer, XYZW, 0));
  g.setAttribute('ballWay', new InterleavedBufferAttribute(buffer, XYZW, XYZW));
  g.instanceCount = 0;
  const m = new MeshBasicNodeMaterial();
  const ballAt = attribute('ballAt', 'vec4'),
    at = ballAt.xyz,
    kind = ballAt.w;
  const way = attribute('ballWay', 'vec4').xyz,
    local = attribute('position', 'vec3');
  const far = cameraPosition.sub(at).length();
  const radius = max(
    byKind(kind, (s) => s.size),
    far.mul(pixel).mul(byKind(kind, (s) => s.pixels / 2))
  );
  const speed = way.length().max(SLOWEST),
    along = way.div(speed);
  const stretch = max(
    max(radius, speed.mul(STREAK / 2)),
    byKind(kind, (s) => s.long)
  ).div(radius);
  m.positionNode = at.add(
    local.add(along.mul(local.dot(along).mul(stretch.sub(1)))).mul(radius)
  );
  const facing = varying(
      abs(normalize(local).dot(normalize(cameraPosition.sub(at))))
    ),
    hot = varying(byKind(kind, (s) => s.hot));
  const iron = smoothstep(RIM - IRON_EDGE, RIM + IRON_EDGE, facing).max(
    float(1).sub(hot.min(1))
  );
  m.colorNode = mix(vec3(...BALL_SPARK).mul(hot), vec3(...BALL_IRON), iron);
  const mesh = new Mesh(g, m);
  mesh.frustumCulled = false;

  const t = quad(new InstancedBufferGeometry(), 0);
  t.setAttribute('ballAt', new InterleavedBufferAttribute(buffer, XYZW, 0));
  t.setAttribute('ballWay', new InterleavedBufferAttribute(buffer, XYZW, XYZW));
  t.instanceCount = 0;
  const tm = additive(
    new MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
    })
  );
  const wide = max(float(TRACER_WIDE), far.mul(pixel).mul(TRACER_PIXELS)).mul(
    0.5
  );
  const across = normalize(cross(along, cameraPosition.sub(at)));
  const back = local.y,
    taper = float(1).sub(back.mul(TAPER)),
    trails = byKind(kind, (s) => s.tracer);
  const tail = at
    .sub(along.mul(back.mul(speed).mul(trails)))
    .add(across.mul(local.x.mul(wide).mul(taper)));
  tm.positionNode = tail.mul(select(trails.greaterThan(0), float(1), float(0)));
  const y = varying(back),
    x = varying(local.x),
    glow = varying(byKind(kind, (s) => s.glow));
  tm.colorNode = vec3(...TRACER)
    .mul(glow)
    .mul(pow(float(1).sub(y), 2))
    .mul(smoothstep(1, TRACER_CORE, abs(x)));
  const tracer = new Mesh(t, tm);
  tracer.frustumCulled = false;
  tracer.renderOrder = TRACER_ORDER;

  return {
    meshes: [mesh, tracer],
    draw(flying: readonly BallDraw[]): number {
      const n = Math.min(flying.length, BALLS);
      for (let i = 0; i < n; i++) {
        const { at, way, gun } = flying[i],
          o = i * STRIDE;
        for (let j = 0; j < XYZ; j++) {
          data[o + j] = at[j];
          data[o + 4 + j] = way[j];
        }
        data[o + 3] = gunOrder(gun);
        data[o + 7] = 0;
      }
      buffer.needsUpdate = n > 0;
      g.instanceCount = t.instanceCount = n;
      return n;
    },
  };
}
