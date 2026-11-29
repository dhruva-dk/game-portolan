import {
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  DoubleSide,
  DynamicDrawUsage,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  LatheGeometry,
  Mesh,
  MeshBasicNodeMaterial,
  Vector2,
} from 'three/webgpu';
import {
  Fn,
  abs,
  attribute,
  cameraPosition,
  clamp,
  cos,
  cross,
  dot,
  float,
  max,
  mix,
  normalize,
  pow,
  select,
  sin,
  smoothstep,
  uniform,
  varying,
  vec3,
} from 'three/tsl';
import { GILDING, RARITY_GLOW, TAR, TIMBER } from '../palette.ts';
import type { Light } from '../sky/light.ts';
import { rankOf } from '../../sim/gun-kinds.ts';
import type { LootDraw } from '../snapshot.ts';
import type { Eye } from '../view/view.ts';
import { additive, XYZW } from '../gpu.ts';
import { tangentFrame, type Vec3Node, ROUGH_TURN } from '../tsl.ts';
import {
  BEAM_NEAR,
  BEAM_RIPPLE,
  HALO_RING,
  ROCK_RATE,
  PIECES,
  BEAM,
  SHAPE,
  HALO,
  RIDE,
  BOB,
  BOB_RATE,
  SPIN,
  ROCK,
  SINK,
  RISE,
  SHAPE_PIXELS,
  BEAM_PIXELS,
  SHAPE_ACROSS,
  TALL,
  TALLER,
  FOOT,
  HEAD,
  EMIT,
  BEAM_EMIT,
  HALO_EMIT,
  RIM,
  SIZE,
  GLOW,
  BEAMS,
} from './tuning.ts';
import { XYZ } from '../../math/sphere.ts';

const GLOW_AT = 4;
const LIFE_AT = 8;
const CASK_SIDES = 12;
const BEAM_SIDES = 12;
const RING_CORNERS = 6;
const GOLDEN = 0.618;
const POP_GAIN = 0.6;
const POP_FLOOR = 0.4;
const GROWN = 3;
const RIM_SOFT = 0.03;
const HOOP_OUTER = 0.035;
const HOOP_INNER = 0.015;
const HOOP_LOW = 0.33;
const HOOP_HIGH = 0.47;
const COLUMN_FALL = 2.2;
const BAND_FROM = 0.55;
const BAND_TO = 0.8;
const BAND_EDGE = 0.82;
const BEAM_PULSE = 0.18;
const BEAM_FLOOR = 0.35;
const ID_AT = 3;
const RED_AT = 4;
const GREEN_AT = 5;
const BLUE_AT = 6;
const RANK_AT = 7;
const BORN_AT = 8;
const SIZE_AT = 9;

function put(
  array: InstancedInterleavedBuffer['array'],
  i: number,
  value: number
): boolean {
  const f = Math.fround(value);
  if (array[i] === f) return false;
  array[i] = f;
  return true;
}

const STRIDE = 12;

function instanced(
  shape: BufferGeometry,
  buffer: InstancedInterleavedBuffer
): InstancedBufferGeometry {
  const g = new InstancedBufferGeometry();
  if (shape.getIndex()) g.setIndex(shape.getIndex());
  for (const name of ['position', 'normal', 'uv', 'part']) {
    if (shape.getAttribute(name))
      g.setAttribute(name, shape.getAttribute(name));
  }
  g.setAttribute('lootAt', new InterleavedBufferAttribute(buffer, XYZW, 0));
  g.setAttribute(
    'lootGlow',
    new InterleavedBufferAttribute(buffer, XYZW, GLOW_AT)
  );
  g.setAttribute(
    'lootLife',
    new InterleavedBufferAttribute(buffer, XYZW, LIFE_AT)
  );
  g.instanceCount = 0;
  return g;
}

const CASK_PROFILE = [
  [0, -0.5],
  [0.3, -0.5],
  [0.38, -0.33],
  [0.43, -0.17],
  [0.46, 0],
  [0.43, 0.17],
  [0.38, 0.33],
  [0.3, 0.5],
  [0, 0.5],
];

const cask = () => {
  return new LatheGeometry(
    CASK_PROFILE.map(([r, y]) => new Vector2(r, y)),
    CASK_SIDES
  );
};

function beamAndRing(): BufferGeometry {
  const c = new CylinderGeometry(HEAD, FOOT, 1, BEAM_SIDES, 1, true)
    .translate(0, 0.5, 0)
    .toNonIndexed();
  const n = c.getAttribute('position').count;
  const position = new Float32Array((n + RING_CORNERS) * XYZ),
    normal = new Float32Array((n + RING_CORNERS) * XYZ);
  const uv = new Float32Array((n + RING_CORNERS) * 2),
    part = new Float32Array(n + RING_CORNERS);
  position.set(c.getAttribute('position').array);
  normal.set(c.getAttribute('normal').array);
  uv.set(c.getAttribute('uv').array);
  [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, -1],
    [1, 1],
    [-1, 1],
  ].forEach(([x, z], i) => {
    position.set([x, 0, z], (n + i) * XYZ);
    normal.set([0, 1, 0], (n + i) * XYZ);
    part[n + i] = 1;
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(position, XYZ));
  g.setAttribute('normal', new BufferAttribute(normal, XYZ));
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  g.setAttribute('part', new BufferAttribute(part, 1));
  return g;
}

export function createLoot(light: Light) {
  const now = uniform(0);
  const pixel = uniform(0);
  const buffer = () =>
    new InstancedInterleavedBuffer(
      new Float32Array(PIECES * STRIDE),
      STRIDE
    ).setUsage(DynamicDrawUsage);
  const casks = buffer(),
    beams = buffer();

  const at = attribute('lootAt', 'vec4'),
    glow = attribute('lootGlow', 'vec4'),
    life = attribute('lootLife', 'vec4');
  const up = normalize(at.xyz),
    id = at.w,
    seed = id.mul(GOLDEN).fract().mul(ROUGH_TURN);
  const { e1, e2 } = tangentFrame(up);
  const a = now.mul(SPIN).add(id);
  const ahead = e1.mul(cos(a)).add(e2.mul(sin(a))),
    side = cross(up, ahead);
  const rock = sin(now.mul(ROCK_RATE).add(seed)).mul(ROCK),
    cr = cos(rock),
    sr = sin(rock);
  const lift = up.mul(cr).add(ahead.mul(sr)),
    fore = ahead.mul(cr).sub(up.mul(sr));
  const pop = clamp(now.sub(life.x).mul(RISE), 0, 1);
  const far = cameraPosition.sub(at.xyz).length();
  const grow = max(float(1), far.mul(pixel).mul(SHAPE_PIXELS / SHAPE_ACROSS))
    .mul(life.y)
    .mul(pop.mul(POP_GAIN).add(POP_FLOOR));
  const height = float(RIDE)
    .mul(grow.min(GROWN))
    .add(sin(now.mul(BOB_RATE).add(id)).mul(BOB))
    .sub(float(1).sub(pop).mul(SINK));
  const center = at.xyz.add(up.mul(height));
  const shown = select(far.lessThan(SHAPE), float(1), float(0));
  const local = attribute('position', 'vec3'),
    normal = attribute('normal', 'vec3');
  const turn = (v: Vec3Node) =>
    side.mul(v.x).add(lift.mul(v.y)).add(fore.mul(v.z));

  const piece = (
    geometry: InstancedBufferGeometry,
    surface: (p: Vec3Node, n: Vec3Node, l: Vec3Node) => Vec3Node
  ) => {
    const m = new MeshBasicNodeMaterial();
    m.positionNode = center.add(turn(local).mul(grow)).mul(shown);
    const p = varying(center.add(turn(local).mul(grow))),
      n = varying(turn(normal)),
      l = varying(local);
    const tint = varying(glow.rgb),
      base = varying(center);
    m.colorNode = Fn(() => {
      const nn = normalize(n),
        eye = normalize(cameraPosition.sub(p));
      const edge = smoothstep(
        RIM - RIM_SOFT,
        RIM + RIM_SOFT,
        float(1).sub(abs(dot(nn, eye)))
      );
      return mix(
        surface(p, nn, l),
        tint.mul(light.level(base).mul(EMIT)),
        edge
      );
    })();
    const mesh = new Mesh(geometry, m);
    mesh.frustumCulled = false;
    return { mesh, geometry };
  };

  const caskMesh = piece(instanced(cask(), casks), (p, n, l) => {
    const hoop = smoothstep(
      HOOP_OUTER,
      HOOP_INNER,
      abs(abs(l.y).sub(HOOP_LOW))
    ).max(smoothstep(HOOP_OUTER, HOOP_INNER, abs(abs(l.y).sub(HOOP_HIGH))));
    return light.toon(
      p,
      n,
      mix(vec3(...TIMBER.lit), vec3(...TAR.lit), hoop),
      mix(vec3(...TIMBER.shadow), vec3(...TAR.shadow), hoop)
    );
  });

  const beamGeometry = instanced(beamAndRing(), beams);
  const bm = additive(
    new MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
    })
  );
  const ring = attribute('part', 'float'),
    uv = attribute('uv', 'vec2');
  const tall = float(TALL).add(glow.w.mul(TALLER)),
    wide = max(float(1), far.mul(pixel).mul(BEAM_PIXELS / (2 * HEAD)));
  const beamAt = at.xyz
    .add(e1.mul(local.x.mul(wide)))
    .add(e2.mul(local.z.mul(wide)))
    .add(up.mul(local.y.mul(tall)));
  const halo = float(HALO_RING.size).add(
    sin(now.mul(HALO_RING.pulse).add(id)).mul(HALO_RING.swing)
  );
  const ringAt = at.xyz
    .add(up.mul(HALO_RING.over))
    .add(e1.mul(local.x.mul(halo)))
    .add(e2.mul(local.z.mul(halo)));
  const beamShown = select(far.lessThan(BEAM), float(1), float(0)),
    ringShown = select(far.lessThan(HALO), float(1), float(0));
  bm.positionNode = select(
    ring.greaterThan(0.5),
    ringAt.mul(ringShown),
    beamAt.mul(beamShown).mul(pop)
  );
  const v = varying(uv.y),
    xz = varying(local.xz),
    isRing = varying(ring);
  const tint = varying(glow.rgb),
    r = varying(glow.w),
    base = varying(at.xyz);
  const core = varying(
    abs(
      dot(
        normalize(e1.mul(normal.x).add(e2.mul(normal.z))),
        normalize(cameraPosition.sub(at.xyz))
      )
    )
  );
  const near = varying(smoothstep(BEAM_NEAR[0], BEAM_NEAR[1], far));
  bm.colorNode = Fn(() => {
    const lit = light.level(base);
    const column = pow(float(1).sub(v), COLUMN_FALL)
      .mul(
        sin(v.mul(BEAM_RIPPLE.bands).sub(now.mul(BEAM_RIPPLE.rate)))
          .mul(BEAM_RIPPLE.depth)
          .add(BEAM_RIPPLE.floor)
      )
      .mul(core.mul(core))
      .mul(near);
    const d = xz.length(),
      band = smoothstep(BAND_FROM, BAND_TO, d).mul(smoothstep(1, BAND_EDGE, d));
    const isBeam = isRing.lessThanEqual(0.5);
    const brightness = select(
      isBeam,
      column.mul(BEAM_EMIT).mul(r.mul(BEAM_PULSE).add(BEAM_FLOOR)),
      band.mul(HALO_EMIT)
    );
    return select(isBeam, vec3(...GILDING.lit), tint)
      .mul(lit)
      .mul(brightness);
  })();
  const beamMesh = new Mesh(beamGeometry, bm);
  beamMesh.frustumCulled = false;
  beamMesh.renderOrder = 2;

  const drawn = [
    { buffer: casks, geometry: caskMesh.geometry },
    { buffer: beams, geometry: beamGeometry },
  ];
  const counts = drawn.map(() => -1);

  const fill = (
    group: number,
    pieces: readonly LootDraw[],
    eye: readonly [number, number, number]
  ) => {
    const { buffer, geometry } = drawn[group],
      array = buffer.array;
    let n = 0,
      changed = false;
    for (let i = 0; i < pieces.length && n < PIECES; i++) {
      const l = pieces[i];
      if (group !== BEAMS) {
        const dx = l.at[0] - eye[0],
          dy = l.at[1] - eye[1],
          dz = l.at[2] - eye[2];
        if (dx * dx + dy * dy + dz * dz >= SHAPE * SHAPE) continue;
      }
      const c = RARITY_GLOW[GLOW[l.heal]],
        o = n++ * STRIDE;
      changed = put(array, o, l.at[0]) || changed;
      changed = put(array, o + 1, l.at[1]) || changed;
      changed = put(array, o + 2, l.at[2]) || changed;
      changed = put(array, o + ID_AT, l.id) || changed;
      changed = put(array, o + RED_AT, c[0]) || changed;
      changed = put(array, o + GREEN_AT, c[1]) || changed;
      changed = put(array, o + BLUE_AT, c[2]) || changed;
      changed = put(array, o + RANK_AT, rankOf(l.heal) + 1) || changed;
      changed = put(array, o + BORN_AT, l.born) || changed;
      changed = put(array, o + SIZE_AT, SIZE[l.heal]) || changed;
    }
    if (changed) {
      buffer.clearUpdateRanges();
      buffer.addUpdateRange(0, n * STRIDE);
      buffer.needsUpdate = true;
    }
    if (counts[group] === n) return;
    counts[group] = n;
    geometry.instanceCount = n;
  };

  return {
    meshes: [caskMesh.mesh, beamMesh],
    draw(
      time: number,
      pieces: readonly LootDraw[],
      eye: readonly [number, number, number]
    ) {
      now.value = time;
      for (let group = 0; group < drawn.length; group++)
        fill(group, pieces, eye);
    },
    update(eye: Readonly<Eye>) {
      pixel.value = eye.pixel;
    },
  };
}
