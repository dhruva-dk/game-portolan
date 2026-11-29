import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  DynamicDrawUsage,
  HalfFloatType,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  LinearFilter,
  MaxEquation,
  Mesh,
  MeshBasicNodeMaterial,
  OrthographicCamera,
  RGBAFormat,
  RenderTarget,
  Scene,
  type UniformNode,
} from 'three/webgpu';
import {
  Fn,
  abs,
  attribute,
  cos,
  cross,
  dot,
  exp,
  float,
  length,
  max,
  min,
  mix,
  mx_noise_float,
  normalize,
  saturate,
  select,
  sin,
  smoothstep,
  step,
  texture,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import type { Environment } from '../../planet/world.ts';
import {
  additive,
  type Draw,
  XYZW,
  TRIANGLE_CORNERS,
  QUAD_CORNERS,
  QUAD_TRIANGLES,
} from '../gpu.ts';
import { PIVOT_Z, type ShipMesh } from '../ship/build.ts';
import { THROUGH } from '../ship/materials.ts';
import { WATERLINE } from '../ship/waterline.ts';
import { lay, type WakePoint } from './wake-points.ts';
import { WAKE } from './tuning.ts';
import type { Sky } from '../sky/sky.ts';
import type { View } from '../view/view.ts';
import type { ShipPose } from '../../sim/pose.ts';
import { clamp, UNORM8 } from '../../math/scalar.ts';
import * as sphere from '../../math/sphere.ts';
import type { FloatNode, Vec2Node, Vec3Node, Vec4Node } from '../tsl.ts';
import { outside } from './hulls.ts';
import {
  ARM_LIFE,
  ARM_WIDTH,
  CHURN,
  KELVIN,
  SPREAD,
  WIDEN,
  createRibbon,
  type Route,
} from './ribbon.ts';
import {
  SIZE,
  REACH,
  TEXEL,
  FULL,
  TONGUE,
  TONGUE_SLANT,
  TONGUE_CREST,
  TONGUE_LANE,
  ARM,
  ARM_FADE,
  ROUGH,
  BOW_LIFE,
  BOW_FOAM,
  STREAK,
  STREAK_WIDEST,
  BOW_REACH,
  AIR_REACH,
  RIM_SHARE,
  CURL_REACH,
  FEATHER,
  CURL,
  ROUGHEST,
  LAPPING,
  LAPPING_OUT,
  AIR_OUT,
  LAPPING_AIR,
  BOW,
  LAP_SCALLOP,
  LAP_WAVE,
  PATCH,
  LOW_SUN,
  SOFT,
  AIR_FADE,
  ARM_WAVE,
  CHURN_FOAM,
} from './tuning.ts';
import { XYZ } from '../../math/sphere.ts';

const QUAD_INDEXES = 6;
const CHURN_PATCH = 5;
const CHURN_PATCH_DEPTH = 0.3;
const CHURN_TAIL = 3;
const CHURN_ROUGH = 0.2;
const CHURN_WORN_FROM = 0.45;
const CHURN_WORN_TO = 0.1;
const CHURN_EDGE_PATCH = 3;
const CHURN_EDGE_RATE = 1.5;
const CHURN_FINE_RATE = 4.5;
const CHURN_FINE_DEPTH = 1.5;
const TONGUE_EDGE = 0.25;
const SPREAD_FLOOR = 0.82;
const SPREAD_ALONG = 0.57;
const GROUP_LENGTH = 14;
const GROUP_SLICE = 0.3;
const GROUP_DEPTH = 0.35;
const GROUP_FLOOR = 0.8;
const WAVE_SPREAD = 0.06;
const BOW_LEVEL = 0.9;
const STREAK_LEAST = 0.6;
const STREAK_ROUGH = 0.2;
const STREAK_GONE_FROM = 0.55;
const STREAK_GONE_TO = 0.15;
const STREAK_PATCH = 4;
const STREAK_PATCH_RATE = 2.5;
const STREAK_PATCH_SHARE = 0.7;
const STREAK_FINE = 1.5;
const STREAK_FINE_RATE = 3.5;
const STREAK_FINE_SHARE = 0.3;
const STREAK_FADE = 1.2;
const FORE_FROM = 0.35;
const FORE_TO = 0.95;
const SCALLOP_PHASE = 1.7;
const LAP_REACH = 1.4;
const LAP_EDGE = 0.8;
const BOIL_BACK = 1.5;
const BOIL_LENGTH = 2.5;
const BOIL_WIDTH = 1.8;
const BOIL_FORE = 0.9;
const BOIL_LEAST = 0.35;
const RISE_WIDTH = 1.8;
const RING_GAIN = 0.7;
const POSE_WORDS = 12;
const PIVOTED = 1.5;
const FADE_FROM = 0.8;
const ROUGH_FROM = 4;
const ROUGH_SPAN = 0.75;
const SAILED_WRAP = 4096;
const FAR_REACH = 1.5;
const FAR_WAKES = 3;
const SAME_SPOT = 0.05;

const LENGTH = WATERLINE.stem - WATERLINE.stern;

const vertices = WAKE.most + 1;

const sq = (x: FloatNode): FloatNode => x.mul(x);

export interface Afloat {
  pose: ShipPose;
  velocity: sphere.Vec3;
  look: { brace: number };
}

function marker(at: Vec2Node, mark: Vec4Node): MeshBasicNodeMaterial {
  const m = additive(
    new MeshBasicNodeMaterial({
      side: DoubleSide,
      depthTest: false,
      depthWrite: false,
    })
  );
  m.vertexNode = vec4(at.x.div(REACH), at.y.div(REACH), 0.5, 1);
  m.fragmentNode = mark;
  return m;
}

interface Dynamic {
  readonly data: Float32Array;
  readonly attribute: BufferAttribute;
}

const dynamic = (n: number, size: number): Dynamic => {
  const data = new Float32Array(n * size);
  return {
    data,
    attribute: new BufferAttribute(data, size).setUsage(DynamicDrawUsage),
  };
};

function sent(a: BufferAttribute | InstancedInterleavedBuffer, items: number) {
  const size = a instanceof BufferAttribute ? a.itemSize : a.stride;
  if (items <= 0) return;
  a.addUpdateRange(0, items * size);
  a.needsUpdate = true;
}

export interface Wake {
  read(p: Vec3Node): { marks: Vec3Node; slope: Vec3Node };
  shade(p: Vec3Node): FloatNode;
  height(p: Vec3Node): FloatNode;
  readonly draw: Draw;
  readonly view: View;
  readonly live: UniformNode<'float', number>;
  readonly rough: UniformNode<'float', number>;
  readonly trails: Mesh;
  readonly patches: Mesh;
  readonly trailGeometry: BufferGeometry;
  readonly patchGeometry: BufferGeometry;
  readonly shadowGeometry: InstancedBufferGeometry;
  readonly trailAt: Dynamic;
  readonly trailMark: Dynamic;
  readonly trailLaid: Dynamic;
  readonly trailIndex: Uint16Array;
  readonly trailIndexAttribute: BufferAttribute;
  readonly patchAt: Dynamic;
  readonly patchMark: Dynamic;
  readonly shadowPoses: Float32Array;
  readonly poses: InstancedInterleavedBuffer;
  readonly wakes: WakePoint[][];
  readonly spare: WakePoint[];
  readonly sailed: Float64Array;
  readonly stems: (sphere.Out3 | undefined)[];
  readonly bow: sphere.Out3;
  readonly head: WakePoint;
  readonly chart: sphere.Chart;
  readonly onChart: Float64Array;
  readonly route: Route;
  readonly ribbon: (
    chart: sphere.Chart,
    route: Route,
    now: number,
    gone: number,
    v0: number
  ) => number;
}

export function createWake(
  view: View,
  sky: Sky,
  capacity: number,
  caster: ShipMesh
): Wake {
  const target = new RenderTarget(SIZE, SIZE, {
    type: HalfFloatType,
    format: RGBAFormat,
    depthBuffer: false,
  });
  target.texture.minFilter = target.texture.magFilter = LinearFilter;
  target.texture.generateMipmaps = false;
  const scene = new Scene();
  const camera = new OrthographicCamera();
  const draw: Draw = { scene, camera, target, clear: { color: 0, alpha: 0 } };
  const live = uniform(0);
  const rough = uniform(0);

  const trailGeometry = new BufferGeometry();
  const trailAt = dynamic(capacity * vertices * 2, 2),
    trailMark = dynamic(capacity * vertices * 2, XYZW);
  const trailLaid = dynamic(capacity * vertices * 2, 1);
  trailGeometry.setAttribute('at', trailAt.attribute);
  trailGeometry.setAttribute('mark', trailMark.attribute);
  trailGeometry.setAttribute('laid', trailLaid.attribute);
  const trailIndex = new Uint16Array(capacity * (vertices - 1) * QUAD_INDEXES);
  const trailIndexAttribute = new BufferAttribute(trailIndex, 1).setUsage(
    DynamicDrawUsage
  );
  trailGeometry.setIndex(trailIndexAttribute);
  const trails = new Mesh(
    trailGeometry,
    marker(
      attribute('at', 'vec2'),
      Fn(() => {
        const m = attribute('mark', 'vec4'),
          across = m.x,
          age = m.y,
          v = m.z,
          run = m.w,
          laid = attribute('laid', 'float');
        const pace = saturate(v.div(FULL)),
          calm = float(1).sub(rough.mul(ROUGH));
        const patchy = (size: number, salt: number): FloatNode =>
          mx_noise_float(vec3(laid.div(size), across.div(size), salt));
        const spread = age
          .mul(SPREAD)
          .add(CHURN)
          .mul(patchy(CHURN_PATCH, 0.5).mul(CHURN_PATCH_DEPTH).add(1));
        const churned = exp(sq(across.div(spread)).negate())
          .mul(smoothstep(LENGTH - 1, LENGTH + CHURN_TAIL, run))
          .mul(pace);
        const worn = age.div(CHURN_FOAM.worn).add(rough.mul(CHURN_ROUGH));
        const churnLeft = smoothstep(
          worn.sub(CHURN_WORN_FROM),
          worn.sub(CHURN_WORN_TO),
          patchy(CHURN_EDGE_PATCH, CHURN_EDGE_RATE)
        );
        const tongue = cos(
          laid
            .add(abs(across).mul(TONGUE_SLANT))
            .add(patchy(2, CHURN_FINE_RATE).mul(CHURN_FINE_DEPTH))
            .mul((2 * Math.PI) / TONGUE)
        );
        const tongues = mix(
          float(TONGUE_LANE),
          float(TONGUE_CREST),
          smoothstep(-TONGUE_EDGE, TONGUE_EDGE, tongue)
        );
        const foam = churned
          .mul(
            exp(age.div(-CHURN_FOAM.quick))
              .mul(CHURN_FOAM.quickShare)
              .add(
                exp(age.div(-CHURN_FOAM.slow))
                  .mul(CHURN_FOAM.slowShare)
                  .mul(churnLeft)
              )
          )
          .mul(tongues)
          .toVar();
        const behind = max(run.sub(LENGTH), 0);
        const air = churned
          .mul(exp(age.div(-AIR_FADE)))
          .mul(exp(behind.div(-AIR_REACH * LENGTH)));
        const trailing = exp(behind.div(-BOW_REACH * LENGTH));
        const off = abs(across).sub(v.mul(age).mul(KELVIN));
        const width = v.mul(age).mul(WIDEN).add(ARM_WIDTH);
        const life = exp(age.div(calm.mul(-ARM_FADE)))
          .mul(smoothstep(calm.mul(ARM_LIFE), calm.mul(ARM_LIFE * 0.5), age))
          .mul(pace);
        const wavelength = v.mul(ARM_WAVE.perSpeed).add(ARM_WAVE.least);
        const slant = (along: FloatNode): FloatNode =>
          cos(
            off
              .mul(SPREAD_FLOOR)
              .add(along.mul(SPREAD_ALONG))
              .mul(2 * Math.PI)
              .div(wavelength)
          );
        const band = exp(
          sq(
            off.div(width.mul(select(off.greaterThan(0), float(1), float(2))))
          ).negate()
        );
        const groups = mx_noise_float(vec2(run.div(GROUP_LENGTH), GROUP_SLICE))
          .mul(GROUP_DEPTH)
          .add(GROUP_FLOOR);
        const height = band
          .mul(slant(run))
          .mul(groups)
          .mul(life)
          .mul(ARM)
          .div(v.mul(age).mul(WAVE_SPREAD).add(1).sqrt());
        const feathers = smoothstep(FEATHER[0], FEATHER[1], slant(laid));
        const rim = exp(sq(off.div(BOW_FOAM * RIM_SHARE)).negate());
        const curls = exp(sq(off.div(BOW_FOAM * CURL_REACH)).negate())
          .mul(step(off, 0))
          .mul(feathers);
        foam.addAssign(
          max(rim, curls.mul(CURL))
            .mul(pace)
            .mul(exp(age.div(-BOW_LIFE)).mul(BOW_LEVEL))
            .mul(trailing)
        );
        const streak = min(width.mul(0.5).add(STREAK_LEAST), STREAK_WIDEST),
          gone = age.div(calm.mul(ARM_LIFE)).add(rough.mul(STREAK_ROUGH));
        const left = smoothstep(
          gone.sub(STREAK_GONE_FROM),
          gone.sub(STREAK_GONE_TO),
          patchy(STREAK_PATCH, STREAK_PATCH_RATE)
            .mul(STREAK_PATCH_SHARE)
            .add(patchy(STREAK_FINE, STREAK_FINE_RATE).mul(STREAK_FINE_SHARE))
        );
        const streaks = exp(sq(off.div(streak)).negate()).mul(
          float(STREAK_FADE).div(streak).sqrt()
        );
        foam.addAssign(
          streaks.mul(life).mul(feathers).mul(left).mul(STREAK).mul(trailing)
        );
        return vec4(foam, height, air, 0);
      })()
    )
  );

  const patchGeometry = new BufferGeometry();
  const patchAt = dynamic(capacity * QUAD_CORNERS, 2),
    patchMark = dynamic(capacity * QUAD_CORNERS, XYZW);
  patchGeometry.setAttribute('at', patchAt.attribute);
  patchGeometry.setAttribute('mark', patchMark.attribute);
  const patchIndex = new Uint16Array(capacity * QUAD_INDEXES);
  for (let i = 0; i < capacity; i++)
    for (const [n, k] of QUAD_TRIANGLES.entries())
      patchIndex[i * QUAD_INDEXES + n] = k + QUAD_CORNERS * i;
  patchGeometry.setIndex(new BufferAttribute(patchIndex, 1));
  const patches = new Mesh(
    patchGeometry,
    marker(
      attribute('at', 'vec2'),
      Fn(() => {
        const m = attribute('mark', 'vec4'),
          across = m.x,
          ahead = m.y,
          pace = m.z;
        const d = outside(across, ahead);
        const fore = smoothstep(
          FORE_FROM,
          FORE_TO,
          ahead.sub(WATERLINE.stern).div(LENGTH)
        );
        const scallop = sin(
          ahead.mul(LAP_WAVE).add(step(0, across).mul(SCALLOP_PHASE))
        )
          .mul(LAP_SCALLOP)
          .add(1 - LAP_SCALLOP);
        const ring = exp(
          sq(
            max(d, 0).div(
              pace.mul(fore).mul(LAP_REACH).add(scallop.mul(LAPPING_OUT))
            )
          ).negate()
        ).mul(smoothstep(-LAP_EDGE, 0, d));
        const back = float(WATERLINE.stern).sub(ahead);
        const boil = exp(sq(back.sub(BOIL_BACK).div(BOIL_LENGTH)).negate())
          .mul(exp(sq(across.div(BOIL_WIDTH)).negate()))
          .mul(pace);
        const foam = ring
          .mul(pace.mul(fore.mul(BOIL_FORE).add(BOIL_LEAST)).add(LAPPING))
          .add(boil.mul(0.5));
        const height = exp(sq(max(d, 0).div(RISE_WIDTH)).negate())
          .mul(fore.mul(fore))
          .mul(pace.mul(pace))
          .mul(BOW);
        const stirred = exp(sq(max(d, 0).div(AIR_OUT)).negate())
          .mul(smoothstep(-LAP_EDGE, 0, d))
          .mul(LAPPING_AIR);
        return vec4(
          foam,
          height,
          max(ring.mul(pace).mul(RING_GAIN).add(boil), stirred),
          0
        );
      })()
    )
  );

  const shadowGeometry = new InstancedBufferGeometry();
  {
    const parts = [
      { p: caster.body, dark: 1 },
      { p: caster.cloth, dark: 1 - THROUGH },
    ];
    const position = new Float32Array(
      parts.reduce((n, { p }) => n + p.position.length, 0)
    );
    const part = new Uint8Array(
      parts.reduce((n, { p }) => n + p.part.length, 0)
    );
    const dark = new Float32Array(
      parts.reduce((n, { p }) => n + p.vertices, 0)
    );
    const index: number[] = [];
    let base = 0;
    for (const { p, dark: d } of parts) {
      position.set(p.position, base * XYZ);
      part.set(p.part, base * XYZW);
      dark.fill(d, base, base + p.vertices);
      for (const i of p.index) index.push(i + base);
      base += p.vertices;
    }
    shadowGeometry.setAttribute('position', new BufferAttribute(position, XYZ));
    shadowGeometry.setAttribute('part', new BufferAttribute(part, XYZW, true));
    shadowGeometry.setAttribute('dark', new BufferAttribute(dark, 1));
    shadowGeometry.setIndex(index);
  }
  const shadowPoses = new Float32Array(capacity * POSE_WORDS);
  const poses = new InstancedInterleavedBuffer(
    shadowPoses,
    POSE_WORDS
  ).setUsage(DynamicDrawUsage);
  ['shadowAt', 'shadowFwd', 'shadowUp'].forEach((name, i) => {
    shadowGeometry.setAttribute(
      name,
      new InterleavedBufferAttribute(poses, XYZW, i * XYZW)
    );
  });
  shadowGeometry.instanceCount = 0;
  const shadowOn = Fn(() => {
    const at = attribute('shadowAt', 'vec4'),
      fwd = attribute('shadowFwd', 'vec4').xyz,
      up = attribute('shadowUp', 'vec4').xyz;
    const local = attribute('position', 'vec3'),
      part = attribute('part', 'vec4');
    const pivot = part.y.mul(UNORM8).round();
    const angle = at.w
      .mul(part.z)
      .mul(select(pivot.greaterThan(0.5), float(1), float(0)));
    const pz = select(
      pivot.greaterThan(PIVOTED),
      float(PIVOT_Z[2]),
      float(PIVOT_Z[1])
    );
    const z = local.z.sub(pz),
      c = cos(angle),
      s = sin(angle);
    const braced = vec3(
      local.x.mul(c).add(z.mul(s)),
      local.y,
      local.x.negate().mul(s).add(z.mul(c)).add(pz)
    );
    const p = at.xyz
      .add(cross(up, fwd).mul(braced.x))
      .add(up.mul(braced.y))
      .add(fwd.mul(braced.z));
    const n = normalize(at.xyz),
      sun = sky.sun(at.xyz);
    const drop = dot(p.sub(n.mul(sphere.R)), n).div(max(dot(sun, n), LOW_SUN));
    return view.local(p.sub(sun.mul(drop)));
  })();
  const shadowMarker = marker(
    shadowOn,
    vec4(0, 0, 0, attribute('dark', 'float'))
  );
  shadowMarker.blendEquationAlpha = MaxEquation;
  const shadows = new Mesh(shadowGeometry, shadowMarker);

  for (const mesh of [trails, patches, shadows]) {
    mesh.frustumCulled = false;
    scene.add(mesh);
  }
  trails.count = patches.count = 0;

  const place = (p: Vec3Node) => {
    const c = view.onEye(p);
    return {
      uv: vec2(c.q.x.div(2 * REACH).add(0.5), c.q.y.div(-2 * REACH).add(0.5)),
      fade: smoothstep(
        REACH,
        REACH * FADE_FROM,
        max(abs(c.q.x), abs(c.q.y))
      ).mul(live),
      e1: c.e1,
      e2: c.e2,
    };
  };

  const head: WakePoint = { at: [0, 1, 0], time: 0, speed: 0 };

  return {
    read(p: Vec3Node): { marks: Vec3Node; slope: Vec3Node } {
      const { uv, fade, e1, e2 } = place(p);
      const look = (o: Vec2Node) => texture(target.texture, o).mul(fade);
      const here = look(uv),
        east = look(uv.add(vec2(1 / SIZE, 0))),
        south = look(uv.sub(vec2(0, 1 / SIZE)));
      return {
        marks: here.xyz,
        slope: e1
          .mul(east.y.sub(here.y))
          .add(e2.mul(south.y.sub(here.y)))
          .div(TEXEL),
      };
    },
    shade(p: Vec3Node): FloatNode {
      const up = normalize(p),
        sun = sky.sun(p);
      const { uv, fade } = place(
        p.sub(
          sun.mul(
            length(p)
              .sub(sphere.R)
              .div(max(dot(sun, up), LOW_SUN))
          )
        )
      );
      let sum: FloatNode = float(0);
      for (let i = 0; i < SOFT; i++)
        for (let j = 0; j < SOFT; j++) {
          sum = sum.add(
            texture(
              target.texture,
              uv.add(vec2(i - (SOFT - 1) / 2, j - (SOFT - 1) / 2).div(SIZE))
            ).w
          );
        }
      return sum.mul(fade).div(SOFT * SOFT);
    },
    height: (p: Vec3Node): FloatNode => {
      const { uv, fade } = place(p);
      return texture(target.texture, uv).level(float(0)).y.mul(fade);
    },
    draw,
    view,
    live,
    rough,
    trails,
    patches,
    trailGeometry,
    patchGeometry,
    shadowGeometry,
    trailAt,
    trailMark,
    trailLaid,
    trailIndex,
    trailIndexAttribute,
    patchAt,
    patchMark,
    shadowPoses,
    poses,
    wakes: [],
    spare: [],
    sailed: new Float64Array(capacity),
    stems: [],
    bow: [0, 1, 0],
    head,
    chart: { at: [0, 1, 0], axis: [1, 0, 0] },
    onChart: new Float64Array(2),
    route: { head, kept: [], skip: 0 },
    ribbon: createRibbon(trailAt.data, trailMark.data, trailLaid.data),
  };
}

export function wakeDrawn(
  w: Wake,
  env: Environment,
  ships: readonly Afloat[]
): Draw | null {
  const { wakes, spare, sailed, stems, bow, head, chart, onChart, route } = w,
    { trailIndex, shadowPoses, ribbon, rough, live } = w,
    patch = w.patchAt.data,
    patchM = w.patchMark.data;
  const eye = w.view.eye,
    now = env.clock;
  chart.at = eye.frame.up;
  chart.axis = eye.frame.east;
  rough.value = clamp(
    (env.windSpeed - ROUGHEST / ROUGH_FROM) / (ROUGHEST * ROUGH_SPAN)
  );
  let vertex = 0,
    triangle = 0,
    near = 0;
  for (let i = 0; i < ships.length; i++) {
    const { pose, velocity, look } = ships[i],
      pos = pose.position,
      fwd = pose.forward,
      up = pose.up;
    const speed = sphere.length(velocity);
    const bx = pos[0] + fwd[0] * WATERLINE.stem,
      by = pos[1] + fwd[1] * WATERLINE.stem,
      bz = pos[2] + fwd[2] * WATERLINE.stem;
    const bl = 1 / Math.hypot(bx, by, bz),
      stem = bow;
    sphere.put(stem, bx * bl, by * bl, bz * bl);
    const last = stems[i],
      wake = (wakes[i] ??= []),
      on = lay(wake, spare, stem, now, speed);
    sailed[i] =
      on && last ? (sailed[i] + sphere.distance(last, stem)) % SAILED_WRAP : 0;
    if (last) sphere.put(last, stem[0], stem[1], stem[2]);
    else stems[i] = [stem[0], stem[1], stem[2]];
    if (
      sphere.distance(stem, eye.frame.up) >
      REACH * FAR_REACH + WAKE.most * FAR_WAKES
    )
      continue;
    head.at = stem;
    head.time = now;
    head.speed = speed;
    route.kept = wakes[i];
    route.skip =
      route.kept.length > 0 &&
      sphere.distance(route.kept[0].at, stem) <= SAME_SPOT
        ? 1
        : 0;
    const took = ribbon(chart, route, now, sailed[i], vertex);
    for (let k = 0; k + 1 < took / 2; k++) {
      const a = vertex + 2 * k,
        t = triangle * TRIANGLE_CORNERS;
      ((trailIndex[t] = a),
        (trailIndex[t + 1] = a + 1),
        (trailIndex[t + 2] = a + 2));
      ((trailIndex[t + 3] = a + 1),
        (trailIndex[t + 4] = a + QUAD_CORNERS - 1),
        (trailIndex[t + 5] = a + 2));
      triangle += 2;
    }
    vertex += took;
    const wide = WATERLINE.beam / 2 + PATCH.out,
      pace = Math.min(speed / FULL, 1);
    const px = up[1] * fwd[2] - up[2] * fwd[1],
      py = up[2] * fwd[0] - up[0] * fwd[2],
      pz = up[0] * fwd[1] - up[1] * fwd[0];
    for (let k = 0; k < QUAD_CORNERS; k++) {
      const x = k === 1 || k === 2 ? wide : -wide,
        z =
          k < 2 ? WATERLINE.stern - PATCH.behind : WATERLINE.stem + PATCH.ahead;
      sphere.chartAt(
        chart,
        pos[0] + px * x + fwd[0] * z,
        pos[1] + py * x + fwd[1] * z,
        pos[2] + pz * x + fwd[2] * z,
        onChart
      );
      const corner = near * QUAD_CORNERS + k;
      patch[corner * 2] = onChart[0];
      patch[corner * 2 + 1] = onChart[1];
      patchM[corner * 4] = x;
      patchM[corner * 4 + 1] = z;
      patchM[corner * 4 + 2] = pace;
      patchM[corner * 4 + 3] = 0;
    }
    const o = near * POSE_WORDS;
    ((shadowPoses[o] = pos[0]),
      (shadowPoses[o + 1] = pos[1]),
      (shadowPoses[o + 2] = pos[2]),
      (shadowPoses[o + 3] = look.brace));
    ((shadowPoses[o + 4] = fwd[0]),
      (shadowPoses[o + 5] = fwd[1]),
      (shadowPoses[o + 6] = fwd[2]),
      (shadowPoses[o + 7] = 0));
    ((shadowPoses[o + 8] = up[0]),
      (shadowPoses[o + 9] = up[1]),
      (shadowPoses[o + 10] = up[2]),
      (shadowPoses[o + 11] = 0));
    near++;
  }
  w.trailGeometry.setDrawRange(0, triangle * TRIANGLE_CORNERS);
  w.trails.count = triangle > 0 ? 1 : 0;
  w.patchGeometry.setDrawRange(0, near * QUAD_INDEXES);
  w.patches.count = near > 0 ? 1 : 0;
  w.shadowGeometry.instanceCount = near;
  sent(w.trailAt.attribute, vertex);
  sent(w.trailMark.attribute, vertex);
  sent(w.trailLaid.attribute, vertex);
  sent(w.trailIndexAttribute, triangle * TRIANGLE_CORNERS);
  sent(w.patchAt.attribute, near * QUAD_CORNERS);
  sent(w.patchMark.attribute, near * QUAD_CORNERS);
  sent(w.poses, near);
  live.value = near > 0 ? 1 : 0;
  return near > 0 ? w.draw : null;
}
