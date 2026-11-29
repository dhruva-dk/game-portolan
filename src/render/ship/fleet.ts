import {
  BufferAttribute,
  DynamicDrawUsage,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  Mesh,
  Sphere,
  Vector3,
  type Material,
  type UniformNode,
} from 'three/webgpu';
import { uniform } from 'three/tsl';
import type { Compute } from '../gpu.ts';
import type { Look } from '../snapshot.ts';
import type { Light } from '../sky/light.ts';
import type { Eye } from '../view/view.ts';
import {
  copyPose,
  inFrame,
  poseOut,
  type PoseOut,
  type ShipPose,
} from '../../sim/pose.ts';
import {
  length,
  put,
  scale,
  type Out3,
  type Vec3,
  XYZ,
} from '../../math/sphere.ts';
import type { Wind } from '../../planet/sky/wind.ts';
import { PLACES, assignPlaces, type Place } from './places.ts';
import type { Packed, ShipMesh } from './build.ts';
import {
  clothDue,
  clothSet,
  createCloth,
  type Cloth,
  type Felt,
} from './cloth.ts';
import { SLOTS, STRIDE, pack, type Instance } from './instance.ts';
import { DETAILS, PIXEL, chooseDetail } from './detail.ts';
import { createShipMaterials } from './materials.ts';
import {
  feeling,
  filling,
  hauled,
  motionOut,
  moved,
  type FeelingOut,
  type Motion,
} from './motion.ts';
import { trim } from '../../sim/read.ts';
import { MIDDLE, RADIUS, FULL } from './tuning.ts';
import { XYZW } from '../gpu.ts';

const GOLDEN_ANGLE = 2.399;

const PATTERNS: Record<Look['pattern'], number> = {
  plain: 0,
  band: 1,
  stripes: 2,
};
const PARTS = ['body', 'cloth', 'ropes'] as const;

const levels = DETAILS.length;

const phaseOf = (i: number) => (i * GOLDEN_ANGLE) % (2 * Math.PI);

interface ShipDraw {
  readonly mesh: Mesh;
  readonly geometry: InstancedBufferGeometry;
}

function drawOf(
  name: string,
  p: Packed,
  instances: InstancedInterleavedBuffer,
  material: Material
): ShipDraw {
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(p.position, XYZ));
  geometry.setAttribute('nrm', new BufferAttribute(p.normal, XYZW, true));
  if (p.uv) geometry.setAttribute('uv', new BufferAttribute(p.uv, 2, true));
  geometry.setAttribute('part', new BufferAttribute(p.part, XYZW, true));
  geometry.setIndex(new BufferAttribute(p.index, 1));
  SLOTS.forEach((slot, i) =>
    geometry.setAttribute(
      slot,
      new InterleavedBufferAttribute(instances, XYZW, i * XYZW)
    )
  );
  geometry.instanceCount = 0;
  const mesh = new Mesh(geometry, material);
  mesh.name = name;
  mesh.frustumCulled = false;
  mesh.renderOrder = material.transparent ? 1 : 0;
  return { mesh, geometry };
}

interface Afloat {
  pose: ShipPose;
  look: Look & { brace: number };
  velocity: Vec3;
}

const STILL: Vec3 = [0, 0, 0];

export interface Fleet {
  readonly meshes: Mesh[];
  readonly wind: Wind;
  readonly capacity: number;
  readonly pixel: UniformNode<'float', number>;
  readonly cloth: Cloth;
  readonly lists: Float32Array[];
  readonly instances: InstancedInterleavedBuffer[];
  readonly draws: ShipDraw[][];
  readonly poses: PoseOut[];
  readonly looks: Look[];
  readonly velocities: Out3[];
  readonly was: number[];
  readonly floats: boolean[];
  readonly shown: boolean[];
  readonly braces: number[];
  readonly sails: Out3[];
  readonly blowing: Out3;
  readonly places: (Place | null)[];
  readonly motions: Motion[];
  readonly moving: boolean[];
  readonly felts: (Felt & FeelingOut)[];
  readonly meters: Float64Array;
  readonly filled: Uint32Array;
  readonly records: Afloat[];
  readonly afloat: Afloat[];
  readonly eye: Vector3;
  readonly sphere: Sphere;
  readonly drawn: Instance;
  count: number;
  pinned: number;
  own: number;
  simulating: boolean;
}

export function createFleet(
  light: Light,
  wind: Wind,
  capacity: number,
  ships: readonly ShipMesh[]
): Fleet {
  const pixel = uniform(PIXEL);
  const cloth = createCloth(ships[0]);
  const materials = createShipMaterials(light, pixel, cloth);
  const lists = Array.from(
    { length: levels },
    () => new Float32Array(capacity * STRIDE)
  );
  const instances = lists.map((list) =>
    new InstancedInterleavedBuffer(list, STRIDE).setUsage(DynamicDrawUsage)
  );
  const draws = instances.map((buffer, k) => {
    const ship = ships[k],
      parts = [ship.body, ship.cloth, ship.ropes] as const;
    const made = [materials.body, materials.cloth, materials.ropes] as const;
    return PARTS.flatMap((part, j) =>
      parts[j].triangles > 0
        ? [drawOf(`ship ${part} ${k}`, parts[j], buffer, made[j])]
        : []
    );
  });
  const meshes = draws.flat().map((d) => d.mesh);

  const poses: PoseOut[] = [],
    looks: Look[] = [],
    velocities: Out3[] = [],
    was: number[] = [];
  const floats: boolean[] = [],
    shown: boolean[] = [];
  const braces: number[] = [],
    sails: Out3[] = [];
  const blowing: Out3 = [0, 0, 0];
  const places: (Place | null)[] = new Array(PLACES).fill(null);
  const motions = Array.from({ length: PLACES }, motionOut),
    moving: boolean[] = new Array(PLACES).fill(false);
  const felts = Array.from({ length: PLACES }, (): Felt & FeelingOut => ({
    brace: 0,
    phase: 0,
    wind: [0, 0, 0],
    weight: [0, 0, 0],
    spin: [0, 0, 0],
    spinning: [0, 0, 0],
  }));
  const meters = new Float64Array(capacity).fill(Infinity);
  const filled = new Uint32Array(levels);
  const records: Afloat[] = [],
    afloat: Afloat[] = [];
  const eye = new Vector3(),
    sphere = new Sphere();
  const drawn: Instance = {
    position: [0, 0, 0],
    forward: [0, 0, 0],
    up: [0, 0, 0],
    brace: 0,
    wind: [0, 0],
    paint: [0, 0, 0],
    sail: [0, 0, 0],
    emblem: -1,
    ink: 1,
    pattern: 0,
    phase: 0,
    place: 0,
    share: 0,
  };

  return {
    meshes,
    wind,
    capacity,
    pixel,
    cloth,
    lists,
    instances,
    draws,
    poses,
    looks,
    velocities,
    was,
    floats,
    shown,
    braces,
    sails,
    blowing,
    places,
    motions,
    moving,
    felts,
    meters,
    filled,
    records,
    afloat,
    eye,
    sphere,
    drawn,
    count: 0,
    pinned: -1,
    own: -1,
    simulating: true,
  };
}

export function fleetSet(
  f: Fleet,
  i: number,
  pose: ShipPose,
  look: Look,
  how: { velocity?: Vec3; afloat?: boolean } = {}
): void {
  const { velocity = STILL, afloat = true } = how;
  if (i >= f.capacity)
    throw new Error(`fleet: ship ${i} past capacity ${f.capacity}`);
  f.floats[i] = afloat;
  f.shown[i] = true;
  copyPose(pose, (f.poses[i] ??= poseOut()));
  f.looks[i] = look;
  put((f.velocities[i] ??= [0, 0, 0]), velocity[0], velocity[1], velocity[2]);
  f.was[i] ??= -1;
  f.braces[i] ??= NaN;
  f.count = Math.max(f.count, i + 1);
}

function sail(f: Fleet, windSpeed: number, dt: number): readonly Compute[] {
  const { poses, velocities, braces, sails, blowing, meters, shown } = f,
    { places, moving, motions, felts, cloth, simulating, own } = f;
  for (let i = 0; i < f.count; i++) {
    meters[i] = Infinity;
    if (!shown[i]) continue;
    const pose = poses[i],
      speed = length(velocities[i]);
    inFrame(
      pose,
      scale(f.wind(pose.position, blowing), windSpeed, blowing),
      blowing
    );
    braces[i] = Number.isNaN(braces[i])
      ? trim(blowing, speed, 0)
      : hauled(braces[i], blowing, speed, dt);
    filling(blowing, speed, braces[i], (sails[i] ??= [0, 0, 0]));
    if (simulating) meters[i] = f.eye.distanceTo(middleOf(f, pose));
  }
  assignPlaces(places, meters, simulating && shown[own] ? own : -1, dt);
  for (let k = 0; k < PLACES; k++) {
    const b = places[k];
    if (!b) {
      moving[k] = false;
      clothSet(cloth, k, null);
      continue;
    }
    const motion = moved(
        b.fresh || !moving[k] ? null : motions[k],
        poses[b.ship],
        dt,
        motions[k]
      ),
      felt = felts[k];
    moving[k] = true;
    feeling(motion, felt);
    felt.brace = braces[b.ship];
    felt.phase = phaseOf(b.ship);
    felt.wind = sails[b.ship];
    clothSet(cloth, k, felt, b.fresh);
  }
  return clothDue(cloth, dt);
}

function middleOf(f: Fleet, pose: ShipPose): Vector3 {
  const p = pose.position,
    u = pose.up;
  return f.sphere.center.set(
    p[0] + u[0] * MIDDLE,
    p[1] + u[1] * MIDDLE,
    p[2] + u[2] * MIDDLE
  );
}

export function fleetDrawn(
  f: Fleet,
  seen: Readonly<Eye>,
  windSpeed: number,
  dt: number
): { cloth: readonly Compute[] } {
  const { pixel, eye, filled, sphere, poses, looks, shown, was, sails } = f,
    { braces, drawn, places, lists, instances, draws, pinned, own } = f;
  pixel.value = seen.pixel;
  eye.fromArray(seen.position);
  const canvas = sail(f, windSpeed, dt);
  filled.fill(0);
  sphere.radius = RADIUS;
  for (let i = 0; i < f.count; i++) {
    const pose = poses[i],
      look = looks[i];
    if (!shown[i]) {
      was[i] = -1;
      continue;
    }
    middleOf(f, pose);
    if (!seen.frustum.intersectsSphere(sphere)) {
      was[i] = -1;
      continue;
    }
    const k =
      pinned >= 0
        ? pinned
        : i === own
          ? 0
          : chooseDetail(was[i], eye.distanceTo(sphere.center), pixel.value);
    was[i] = k;
    const w = sails[i],
      size = length(w),
      part = size > 0 ? Math.min(size / FULL, 1) / size : 0;
    drawn.position = pose.position;
    drawn.forward = pose.forward;
    drawn.up = pose.up;
    drawn.brace = braces[i];
    drawn.wind[0] = w[0] * part;
    drawn.wind[1] = w[2] * part;
    drawn.paint = look.paint;
    drawn.sail = look.sail;
    drawn.pattern = PATTERNS[look.pattern];
    drawn.emblem = look.emblem;
    drawn.ink = look.ink ?? 1;
    drawn.phase = phaseOf(i);
    drawn.place = drawn.share = 0;
    for (let b = 0; b < PLACES; b++) {
      const held = places[b];
      if (held?.ship === i) {
        drawn.place = b;
        drawn.share = held.share;
      }
    }
    pack(lists[k], filled[k]++ * STRIDE, drawn);
  }
  for (let k = 0; k < levels; k++) {
    if (filled[k] > 0) {
      instances[k].clearUpdateRanges();
      instances[k].addUpdateRange(0, filled[k] * STRIDE);
      instances[k].needsUpdate = true;
    }
    for (const { geometry } of draws[k]) geometry.instanceCount = filled[k];
  }
  return { cloth: canvas };
}

export function fleetOwn(f: Fleet, i: number | null): void {
  f.own = i ?? -1;
}

export function fleetDrop(f: Fleet, i: number): void {
  f.shown[i] = false;
}

export function fleetSimulate(f: Fleet, on: boolean): void {
  f.simulating = on;
}

export function fleetPin(f: Fleet, k: number | null): void {
  f.pinned = k ?? -1;
}

export function fleetShips(f: Fleet): readonly Afloat[] {
  const { afloat, records, poses, looks, velocities, braces } = f;
  afloat.length = 0;
  for (let i = 0; i < f.count; i++) {
    if (!f.shown[i] || !f.floats[i]) continue;
    const r = (records[i] ??= {
      pose: poses[i],
      look: { ...looks[i], brace: 0 },
      velocity: velocities[i],
    });
    r.pose = poses[i];
    r.velocity = velocities[i];
    r.look.paint = looks[i].paint;
    r.look.sail = looks[i].sail;
    r.look.pattern = looks[i].pattern;
    r.look.emblem = looks[i].emblem;
    r.look.brace = braces[i];
    afloat.push(r);
  }
  return afloat;
}
