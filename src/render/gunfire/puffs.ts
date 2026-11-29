import {
  DynamicDrawUsage,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  Mesh,
  MeshBasicNodeMaterial,
} from 'three/webgpu';
import {
  Fn,
  atan,
  attribute,
  cameraPosition,
  cos,
  cross,
  exp,
  float,
  max,
  mix,
  normalize,
  pow,
  select,
  sin,
  smoothstep,
  varying,
  vec3,
} from 'three/tsl';
import type { GunKind } from '../../sim/gun-kinds.ts';
import { AZURE, DUST, FIRE, FOAM, SMOKE, SOOT, TIMBER } from '../palette.ts';
import type { Light } from '../sky/light.ts';
import type { BallDraw, ShipDraw } from '../snapshot.ts';
import { random } from '../../math/random.ts';
import * as sphere from '../../math/sphere.ts';
import { premultiplied, quad, XYZW } from '../gpu.ts';
import type { FloatNode, Vec2Node } from '../tsl.ts';
import { SHOT } from './balls.ts';
import { MARK } from './marks.ts';
import {
  CLOSE,
  LIFE_SPREAD,
  SMOKING,
  WORN,
  smokers,
  type Smoker,
} from './smoking.ts';
import {
  FIRED,
  SPLASH,
  HIT,
  WRECK,
  PUFF,
  PUFFS,
  TRAIL_GROW,
  TRAIL_LIFE,
  TRAIL_INK,
  TRAIL_OPACITY,
  FIRING,
  EYE,
  SHAPE,
  CRISP,
  SCALLOP,
  UNDER,
  SOLID,
  SHADE,
} from './tuning.ts';
import { ROUGH_TURN } from '../tsl.ts';

const NEAREST_DEPTH = 1e-3;
const LOBES_MAJOR = 5;
const LOBES_MAJOR_TWIST = 40;
const LOBES_MINOR = 3;
const LOBES_MINOR_TWIST = 17;
const BLOB_FALL = 2.5;
const BLOB_EDGE = 0.55;
const SHORTEST_RISE = 1e-3;
const FADE_CURVE = 1.5;
const LOBE_DEPTH = 0.12;
const DRAW_SALT = 0x6a11;
const PUFFS_PER_ID = 3;
const WORN_WINDOW = 0.25;
const DRAWN_WINDOW = 0.25;
const SLOWEST = 1e-3;
const TRAIL_STRIDE = 997;

const STRIDE = 20;

type Vec3 = sphere.Vec3;

interface Puff {
  at: sphere.Vec3;
  way: sphere.Vec3;
  size: number;
  grow: number;
  drag: number;
  pull: number;
  life: number;
  ink: sphere.Vec3;
  glow: number;
  opacity: number;
  soft: number;
  fadeIn: number;
}

interface PuffMesh {
  readonly mesh: Mesh<InstancedBufferGeometry, MeshBasicNodeMaterial>;
  readonly buffer: InstancedInterleavedBuffer;
  readonly data: Float32Array;
  readonly geometry: InstancedBufferGeometry;
}

export interface Puffs {
  readonly mesh: Mesh<InstancedBufferGeometry, MeshBasicNodeMaterial>;
  readonly puffs: PuffMesh;
  readonly array: Float32Array;
  readonly owed: Map<number, number>;
  readonly smoking: Smoker[];
  readonly wornAt3: [number, number, number];
  readonly wornWay: [number, number, number];
  readonly wornPuff: Puff;
  readonly rand: [number, number, number];
  readonly trailAt: [number, number, number];
  readonly trailPuff: Puff;
  readonly draw: () => number;
  drawn: number;
  wornAt: number;
  head: number;
  laid: number;
  fresh: number;
}

function puffMesh(light: Light, now: FloatNode): PuffMesh {
  const g = quad(new InstancedBufferGeometry());
  const data = new Float32Array(PUFFS * STRIDE);
  const buffer = new InstancedInterleavedBuffer(data, STRIDE).setUsage(
    DynamicDrawUsage
  );
  ['puffAt', 'puffWay', 'puffForm', 'puffInk', 'puffLook'].forEach(
    (name, i) => {
      g.setAttribute(
        name,
        new InterleavedBufferAttribute(buffer, XYZW, i * XYZW)
      );
    }
  );
  g.instanceCount = 0;

  const o = attribute('puffAt', 'vec4'),
    w = attribute('puffWay', 'vec4'),
    f = attribute('puffForm', 'vec4');
  const ink = attribute('puffInk', 'vec4'),
    look = attribute('puffLook', 'vec4');
  const age = now.sub(o.w),
    t = age.div(w.w);
  const alive = age.greaterThanEqual(0).and(t.lessThan(1));
  const up = normalize(o.xyz),
    k = max(f.z, NEAREST_DEPTH);
  const center = o.xyz
    .add(
      w.xyz.mul(
        float(1)
          .sub(exp(k.negate().mul(age)))
          .div(k)
      )
    )
    .sub(up.mul(f.w.mul(0.5).mul(age).mul(age)));
  const toEye = cameraPosition.sub(center),
    seen = smoothstep(EYE[0], EYE[1], toEye.length());
  const size = select(
    alive.and(seen.greaterThan(0)),
    f.x.add(f.y.mul(age)),
    float(0)
  );
  const eye = normalize(toEye);
  const right = normalize(cross(up, eye)),
    upward = cross(eye, right);
  const local = attribute('position', 'vec3');
  const a = look.y.mul(ROUGH_TURN),
    c = cos(a),
    s = sin(a);
  const turned = vec3(
    local.x.mul(c).sub(local.y.mul(s)),
    local.x.mul(s).add(local.y.mul(c)),
    0
  );
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  m.positionNode = center.add(
    right.mul(turned.x).add(upward.mul(turned.y)).mul(size)
  );
  const uv = varying(local.xy),
    upright = varying(turned.y),
    mid = varying(center);
  const tv = varying(t),
    near = varying(seen);
  const lobes = (uvv: Vec2Node) => {
    const angle = atan(uvv.y, uvv.x);
    return sin(angle.mul(LOBES_MAJOR).add(look.y.mul(LOBES_MAJOR_TWIST)))
      .mul(0.5)
      .add(
        sin(angle.mul(LOBES_MINOR).sub(look.y.mul(LOBES_MINOR_TWIST))).mul(0.5)
      );
  };
  const billowed = (r: FloatNode): FloatNode =>
    r.mul(float(1).sub(lobes(uv).mul(look.z).mul(SCALLOP)));
  const shapeOf = (r: FloatNode): FloatNode =>
    smoothstep(SHAPE, SHAPE - CRISP, billowed(r));
  const glowOf = (r: FloatNode): FloatNode =>
    exp(r.mul(r).mul(-BLOB_FALL)).mul(smoothstep(1, BLOB_EDGE, r));
  const fade = (tt: FloatNode) =>
    smoothstep(0, max(look.w, SHORTEST_RISE), tt).mul(
      pow(float(1).sub(tt).max(0), FADE_CURVE)
    );
  const alpha = Fn(() =>
    shapeOf(uv.length())
      .mul(look.x.mul(fade(tv)).mul(SOLID).min(1))
      .mul(near)
  )();
  m.colorNode = Fn(() => {
    const r = uv.length();
    const under = smoothstep(
      UNDER + CRISP,
      UNDER - CRISP,
      upright.add(lobes(uv).mul(LOBE_DEPTH))
    );
    const tone = ink.rgb.mul(mix(vec3(1), vec3(...SHADE), under));
    return tone
      .mul(light.level(mid))
      .mul(alpha)
      .add(ink.rgb.mul(ink.w).mul(glowOf(r)).mul(fade(tv)).mul(near));
  })();
  m.opacityNode = alpha;
  premultiplied(m);
  const mesh = new Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return { mesh, buffer, data, geometry: g };
}

export function createPuffs(light: Light, now: FloatNode): Puffs {
  const puffs = puffMesh(light, now);
  const array = puffs.data;
  const owed = new Map<number, number>(),
    smoking: Smoker[] = [],
    wornAt3: [number, number, number] = [0, 0, 0],
    wornWay: [number, number, number] = [0, 0, 0],
    wornPuff: Puff = {
      at: wornAt3,
      way: wornWay,
      size: 0,
      grow: 0,
      drag: 0,
      pull: 0,
      life: 0,
      ink: SOOT,
      glow: 0,
      opacity: 0,
      soft: 1,
      fadeIn: 0,
    },
    rand: [number, number, number] = [0, 0, 0];
  const trailAt: [number, number, number] = [0, 0, 0];
  const trailPuff: Puff = {
    at: trailAt,
    way: [0, 0, 0],
    size: 0,
    grow: TRAIL_GROW,
    drag: PUFF.trail.drag,
    pull: PUFF.trail.pull,
    life: TRAIL_LIFE,
    ink: TRAIL_INK,
    glow: 0,
    opacity: TRAIL_OPACITY,
    soft: 1,
    fadeIn: PUFF.trail.fadeIn,
  };
  return {
    mesh: puffs.mesh,
    puffs,
    array,
    owed,
    smoking,
    wornAt3,
    wornWay,
    wornPuff,
    rand,
    trailAt,
    trailPuff,
    draw: random(DRAW_SALT),
    drawn: -Infinity,
    wornAt: -Infinity,
    head: 0,
    laid: 0,
    fresh: 0,
  };
}

const u = (pf: Puffs, lo: number, hi: number) => lo + (hi - lo) * pf.draw();
const any = (pf: Puffs, out?: [number, number, number]): sphere.Vec3 => {
  const z = u(pf, -1, 1),
    a = u(pf, 0, 2 * Math.PI),
    s = Math.sqrt(1 - z * z);
  return sphere.put(out, s * Math.cos(a), s * Math.sin(a), z);
};
const owe = (pf: Puffs, id: number, j: number, rate: number, since: number) => {
  const key = id * PUFFS_PER_ID + j,
    due = (pf.owed.get(key) ?? pf.draw()) + rate * since,
    k = Math.floor(due);
  pf.owed.set(key, due - k);
  return k;
};
const across = (pf: Puffs, up: sphere.Vec3): sphere.Vec3 =>
  sphere.normalize(sphere.tangent(any(pf), up));

function lay(pf: Puffs, born: number, p: Puff) {
  const { array, draw } = pf,
    o = pf.head * STRIDE;
  ((array[o] = p.at[0]),
    (array[o + 1] = p.at[1]),
    (array[o + 2] = p.at[2]),
    (array[o + 3] = born));
  ((array[o + 4] = p.way[0]),
    (array[o + 5] = p.way[1]),
    (array[o + 6] = p.way[2]),
    (array[o + 7] = p.life));
  ((array[o + 8] = p.size),
    (array[o + 9] = p.grow),
    (array[o + 10] = p.drag),
    (array[o + 11] = p.pull));
  ((array[o + 12] = p.ink[0]),
    (array[o + 13] = p.ink[1]),
    (array[o + 14] = p.ink[2]),
    (array[o + 15] = p.glow));
  ((array[o + 16] = p.opacity),
    (array[o + 17] = draw()),
    (array[o + 18] = p.soft),
    (array[o + 19] = p.fadeIn));
  pf.head = (pf.head + 1) % PUFFS;
  pf.laid = Math.min(PUFFS, pf.laid + 1);
  pf.fresh++;
}
function send(pf: Puffs) {
  if (pf.fresh === 0) return;
  const b = pf.puffs.buffer,
    n = Math.min(pf.fresh, PUFFS),
    from = (pf.head - n + PUFFS) % PUFFS;
  pf.fresh = 0;
  b.clearUpdateRanges();
  if (from + n <= PUFFS) b.addUpdateRange(from * STRIDE, n * STRIDE);
  else {
    b.addUpdateRange(from * STRIDE, (PUFFS - from) * STRIDE);
    b.addUpdateRange(0, (from + n - PUFFS) * STRIDE);
  }
  b.needsUpdate = true;
}

const smoke = (
  at: Vec3,
  way: Vec3,
  ink: Vec3,
  opacity: number,
  life: number,
  size: number = PUFF.smoke.size
): Puff => ({
  at,
  way,
  size,
  grow: PUFF.smoke.grow,
  drag: PUFF.smoke.drag,
  pull: PUFF.smoke.pull,
  life,
  ink,
  glow: 0,
  opacity,
  soft: 1,
  fadeIn: PUFF.smoke.fadeIn,
});
const flash = (
  pf: Puffs,
  at: Vec3,
  way: Vec3,
  size: number,
  ink: Vec3 = FIRE
): Puff => ({
  at,
  way,
  size,
  grow: PUFF.flash.grow,
  drag: PUFF.flash.drag,
  pull: 0,
  life: u(pf, ...PUFF.flash.life),
  ink,
  glow: PUFF.flash.glow,
  opacity: 0,
  soft: 1,
  fadeIn: 0,
});
const shard = (pf: Puffs, at: Vec3, speed: number): Puff => ({
  at,
  way: sphere.scale(any(pf), u(pf, speed / 2, speed)),
  size: u(pf, ...PUFF.shard.size),
  grow: 0,
  drag: PUFF.shard.drag,
  pull: PUFF.shard.pull,
  life: u(pf, ...PUFF.shard.life),
  ink: AZURE,
  glow: PUFF.shard.glow,
  opacity: 0,
  soft: PUFF.shard.soft,
  fadeIn: 0,
});
const splinter = (pf: Puffs, at: Vec3, up: Vec3): Puff => {
  const d = sphere.normalize(sphere.add(any(pf), up, PUFF.splinter.rise));
  return {
    at,
    way: sphere.scale(d, u(pf, ...PUFF.splinter.speed)),
    size: u(pf, ...PUFF.splinter.size),
    grow: 0,
    drag: PUFF.splinter.drag,
    pull: PUFF.splinter.pull,
    life: u(pf, ...PUFF.splinter.life),
    ink: TIMBER.shadow,
    glow: 0,
    opacity: 1,
    soft: 0,
    fadeIn: 0,
  };
};
const spray = (
  at: Vec3,
  way: Vec3,
  size: number,
  grow: number,
  drag: number,
  life: number
): Puff => ({
  at,
  way,
  size,
  grow,
  drag,
  pull: PUFF.spray.pull,
  life,
  ink: FOAM,
  glow: 0,
  opacity: PUFF.spray.opacity,
  soft: PUFF.spray.soft,
  fadeIn: 0,
});

export function puffShot(
  pf: Puffs,
  time: number,
  from: Vec3,
  dir: Vec3,
  gun: GunKind
): void {
  const [flashes, size, puffs, spread, ink] = FIRING[gun];
  for (let i = 0; i < flashes; i++) {
    const at = sphere.add(
      sphere.add(from, dir, FIRED.flash.out + FIRED.flash.step * i),
      any(pf),
      gun === 'scatter' ? FIRED.flash.scatter : 0
    );
    lay(
      pf,
      time,
      flash(
        pf,
        at,
        sphere.scale(dir, u(pf, ...FIRED.flash.speed)),
        size + FIRED.flash.grow * i
      )
    );
  }
  for (let i = 0; i < puffs; i++) {
    const way = sphere.add(
      sphere.scale(dir, u(pf, ...FIRED.smoke.speed)),
      any(pf),
      spread
    );
    lay(
      pf,
      time,
      smoke(
        sphere.add(from, dir, FIRED.smoke.out),
        way,
        SMOKE.lit,
        ink,
        u(pf, ...FIRED.smoke.life),
        gun === 'mortar' ? FIRED.smoke.mortar : FIRED.smoke.size
      )
    );
  }
}

export function puffSplash(
  pf: Puffs,
  time: number,
  at: Vec3,
  land: boolean,
  gun: GunKind
): void {
  const p = sphere.scale(at, sphere.R);
  const [k, wide] =
    gun === 'mortar'
      ? [SPLASH.mortar, MARK / 2]
      : gun === 'scatter' || gun === 'repeater'
        ? SPLASH.light
        : SPLASH.heavy;
  const { flash: f, dust, spray: sp, foam } = SPLASH;
  if (gun === 'mortar')
    for (let i = 0; i < f.count; i++)
      lay(
        pf,
        time,
        flash(
          pf,
          sphere.add(p, at, f.out),
          sphere.scale(any(pf), f.speed),
          f.size
        )
      );
  if (land) {
    for (let i = 0; i < dust.count * k; i++) {
      const from = sphere.add(p, across(pf, at), u(pf, 0, wide)),
        way = sphere.add(
          sphere.scale(at, u(pf, ...dust.speed)),
          across(pf, at),
          u(pf, ...dust.spread)
        );
      lay(
        pf,
        time,
        smoke(from, way, DUST, dust.opacity, u(pf, ...dust.life), dust.size)
      );
    }
    return;
  }
  for (let i = 0; i < sp.count * k; i++) {
    const from = sphere.add(p, across(pf, at), u(pf, 0, wide)),
      way = sphere.add(
        sphere.scale(at, u(pf, ...sp.speed)),
        across(pf, at),
        u(pf, ...sp.spread)
      );
    lay(
      pf,
      time,
      spray(from, way, u(pf, ...sp.size), sp.grow, sp.drag, u(pf, ...sp.life))
    );
  }
  for (let i = 0; i < foam.count * k; i++) {
    const from = sphere.add(p, across(pf, at), u(pf, 0, wide)),
      way = sphere.add(
        sphere.scale(at, u(pf, ...foam.speed)),
        across(pf, at),
        u(pf, ...foam.spread)
      );
    lay(pf, time, {
      ...smoke(from, way, FOAM, foam.opacity, u(pf, ...foam.life), foam.size),
      grow: foam.grow,
      pull: foam.pull,
      drag: foam.drag,
    });
  }
}

export function puffStrike(
  pf: Puffs,
  time: number,
  at: Vec3,
  ram: boolean,
  shield: boolean,
  broke: boolean
): void {
  const body = ram ? HIT.ram : HIT.hull,
    ward = broke ? HIT.broken : HIT.shield;
  const p = sphere.scale(at, sphere.R + body.lift);
  if (shield || broke) {
    for (let i = 0; i < ward.flashes; i++)
      lay(
        pf,
        time,
        flash(pf, p, sphere.scale(any(pf), HIT.ward.speed), ward.size, AZURE)
      );
    for (let i = 0; i < ward.shards; i++)
      lay(pf, time, shard(pf, sphere.add(p, any(pf), ward.out), ward.speed));
    if (shield) return;
  }
  for (let i = 0; i < body.splinters; i++) lay(pf, time, splinter(pf, p, at));
  if (ram) return;
  const { flash: f, smoke: s } = HIT;
  for (let i = 0; i < f.count; i++)
    lay(pf, time, flash(pf, p, sphere.scale(any(pf), f.speed), f.size));
  for (let i = 0; i < s.count; i++) {
    const way = sphere.add(
      sphere.scale(at, u(pf, ...s.speed)),
      any(pf),
      s.spread
    );
    lay(pf, time, smoke(p, way, SOOT, s.opacity, u(pf, ...s.life), s.size));
  }
}

export function puffSink(pf: Puffs, time: number, at: Vec3): void {
  const { splinters: sl, flash: f, spray: sp, smoke: s } = WRECK;
  const p = sphere.scale(at, sphere.R + WRECK.lift);
  for (let i = 0; i < sl.count; i++)
    lay(
      pf,
      time,
      splinter(pf, sphere.add(p, across(pf, at), u(pf, ...sl.spread)), at)
    );
  for (let i = 0; i < f.count; i++)
    lay(
      pf,
      time,
      flash(
        pf,
        sphere.add(p, at, f.out),
        sphere.scale(any(pf), f.speed),
        f.size
      )
    );
  for (let i = 0; i < sp.count; i++) {
    const from = sphere.add(
      sphere.scale(at, sphere.R),
      across(pf, at),
      u(pf, ...sp.spread)
    );
    const way = sphere.add(
      sphere.scale(at, u(pf, ...sp.speed)),
      across(pf, at),
      u(pf, ...sp.wide)
    );
    lay(
      pf,
      time,
      spray(from, way, u(pf, ...sp.size), sp.grow, sp.drag, u(pf, ...sp.life))
    );
  }
  for (let i = 0; i < s.count; i++) {
    const from = sphere.add(p, across(pf, at), u(pf, ...s.spread)),
      way = sphere.add(sphere.scale(at, u(pf, ...s.speed)), any(pf), s.wide);
    lay(pf, time, smoke(from, way, SOOT, s.opacity, u(pf, ...s.life), s.size));
  }
}

export function puffsWorn(
  pf: Puffs,
  time: number,
  ships: readonly ShipDraw[],
  eye: Vec3
): void {
  const { smoking, rand } = pf,
    since =
      time - pf.wornAt > 0 && time - pf.wornAt < WORN_WINDOW
        ? time - pf.wornAt
        : 0;
  pf.wornAt = time;
  if (!since) return;
  const n = smokers(ships, eye, smoking),
    q = pf.wornPuff,
    at = pf.wornAt3,
    way = pf.wornWay;
  for (let i = 0; i < n; i++) {
    const m = smoking[i];
    if (!m) continue;
    const s = ships[m.at],
      w = WORN[s.wear],
      big = Math.sqrt(Math.max(1, m.away / SMOKING.near)),
      low = CLOSE.rise + (1 - CLOSE.rise) * m.close,
      small = CLOSE.size + (1 - CLOSE.size) * m.close;
    const { position: p, up, forward } = s.pose;
    if (!w) continue;
    for (let k = owe(pf, s.id, 0, m.wear, since); k > 0; k--) {
      sphere.add(p, up, SMOKING.over * low, at);
      sphere.add(at, forward, -SMOKING.aft, at);
      sphere.normalize(sphere.tangent(any(pf, rand), up, rand), rand);
      sphere.add(at, rand, u(pf, 0, PUFF.worn.drift), at);
      sphere.scale(up, w.rise * low * u(pf, ...PUFF.worn.rise), way);
      sphere.add(way, any(pf, rand), PUFF.worn.wander, way);
      q.size = w.size * big * small;
      q.grow = w.grow * big * small;
      q.drag = w.drag;
      q.pull = -w.lift * low;
      q.life = w.life * u(pf, PUFF.worn.life, LIFE_SPREAD);
      q.ink = w.ink;
      q.opacity = w.opacity;
      q.soft = 1;
      q.fadeIn = PUFF.worn.fadeIn;
      lay(pf, time - u(pf, 0, since), q);
    }
  }
}

export function puffsDrawn(
  pf: Puffs,
  time: number,
  flying: readonly BallDraw[],
  n: number
): void {
  const { trailAt, trailPuff } = pf,
    since =
      time - pf.drawn > 0 && time - pf.drawn < DRAWN_WINDOW
        ? time - pf.drawn
        : 0;
  for (let i = 0; i < n; i++) {
    const { at, way, gun } = flying[i],
      shot = SHOT[gun];
    if (!shot.trail) continue;
    const speed = Math.max(SLOWEST, Math.hypot(way[0], way[1], way[2]));
    for (
      let d = (time * TRAIL_STRIDE) % shot.trail;
      d < speed * since;
      d += shot.trail
    ) {
      const ago = d / speed;
      ((trailAt[0] = at[0] - way[0] * ago),
        (trailAt[1] = at[1] - way[1] * ago),
        (trailAt[2] = at[2] - way[2] * ago));
      trailPuff.size = shot.puff;
      lay(pf, time - ago, trailPuff);
    }
  }
  pf.drawn = time;
  pf.puffs.geometry.instanceCount = pf.laid;
  send(pf);
}
