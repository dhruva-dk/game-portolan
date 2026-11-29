import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Matrix4,
  MeshBasicNodeMaterial,
  Quaternion,
  Vector3,
} from 'three/webgpu';
import {
  Fn,
  attribute,
  mix,
  normalWorldGeometry,
  normalize,
  positionWorld,
  vec3,
} from 'three/tsl';
import { SHRUB } from '../palette.ts';
import { random } from '../../math/random.ts';
import type { Shrub } from '../../planet/land/land.ts';
import type { Chart } from '../../math/sphere.ts';
import type { Light } from '../sky/light.ts';
import {
  createInstances,
  standing,
  type Instances,
  type Placed,
} from './site.ts';
import { cut } from '../tsl.ts';
import { LEAVES, LEAF, VARIED, SHRUBS_SHADED } from './tuning.ts';
import { XYZ } from '../../math/sphere.ts';

const FEWEST_MASSES = 3;
const MORE_MASSES = 3;
const MASS_NEAREST = 0.12;
const MASS_SPREAD = 0.18;
const MASS_WIDTH = 0.22;
const MASS_WIDTH_SPREAD = 0.14;
const MASS_LIFT = 0.15;
const MASS_LIFT_SPREAD = 0.2;
const MASS_SQUASH = 0.7;
const MASS_SQUASH_SPREAD = 0.3;
const SHORTEST_DIR = 0.01;
const LOWEST_DIR = 0.4;
const DEEP_LEAST = 0.7;
const DEEP_SPREAD = 0.35;
const LEAF_FLOOR = 0.03;
const LEAF_LEAST = 0.7;
const LEAF_WIDTH = 0.28;
const LEAF_CUP = 0.08;
const SHRUB_SQUASH = 0.8;
const SHRUB_SINK = 0.05;
const SHAPE_SALT = 101;

export const SHAPES = 4;
const LEVELS = [
  { name: 'shrubs', leaves: LEAVES, shapes: SHAPES },
  { name: 'shrubs coarse', leaves: 70, shapes: SHAPES },
  { name: 'shrubs far', leaves: 20, shapes: 1 },
];

function shape(seed: number, leaves: number): BufferGeometry {
  const rand = random(seed);
  const masses = Array.from(
    { length: FEWEST_MASSES + Math.floor(rand() * MORE_MASSES) },
    (_, i) => {
      const a = rand() * 2 * Math.PI,
        r = i === 0 ? 0 : MASS_NEAREST + rand() * MASS_SPREAD;
      const w = MASS_WIDTH + rand() * MASS_WIDTH_SPREAD;
      return {
        c: new Vector3(
          Math.cos(a) * r,
          MASS_LIFT + rand() * MASS_LIFT_SPREAD,
          Math.sin(a) * r
        ),
        size: new Vector3(
          w,
          w * (MASS_SQUASH + rand() * MASS_SQUASH_SPREAD),
          w
        ),
      };
    }
  );
  const pos: number[] = [],
    nrm: number[] = [],
    depth: number[] = [];
  const dir = new Vector3(),
    at = new Vector3(),
    facing = new Vector3(),
    along = new Vector3(),
    across = new Vector3();
  const up = new Vector3(0, 1, 0),
    stray = new Vector3();
  const size = LEAF * Math.sqrt(LEAVES / leaves);
  for (let i = 0; i < leaves; i++) {
    const m = masses[Math.floor(rand() * masses.length)];
    do dir.set(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1);
    while (
      dir.lengthSq() > 1 ||
      dir.lengthSq() < SHORTEST_DIR ||
      dir.y < -LOWEST_DIR
    );
    dir.normalize();
    const deep = DEEP_LEAST + DEEP_SPREAD * rand();
    at.copy(dir).multiply(m.size).multiplyScalar(deep).add(m.c);
    if (at.y < LEAF_FLOOR) continue;
    facing
      .copy(dir)
      .addScaledVector(up, 0.5)
      .add(stray.set(rand() - 0.5, rand() - 0.5, rand() - 0.5))
      .normalize();
    along
      .set(rand() - 0.5, rand() - 0.5, rand() - 0.5)
      .cross(facing)
      .normalize();
    across.copy(facing).cross(along);
    const len = size * (LEAF_LEAST + 0.5 * rand());
    const base = at.clone().addScaledVector(along, -len / 2),
      tip = at.clone().addScaledVector(along, len / 2);
    const l = at
      .clone()
      .addScaledVector(across, len * LEAF_WIDTH)
      .addScaledVector(facing, -len * LEAF_CUP);
    const r = at
      .clone()
      .addScaledVector(across, -len * LEAF_WIDTH)
      .addScaledVector(facing, -len * LEAF_CUP);
    const n = facing.clone().add(dir).normalize();
    for (const p of [base, r, tip, base, tip, l]) {
      pos.push(p.x, p.y, p.z);
      nrm.push(n.x, n.y, n.z);
      depth.push(deep);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, XYZ));
  g.setAttribute('normal', new Float32BufferAttribute(nrm, XYZ));
  g.setAttribute('depth', new Float32BufferAttribute(depth, 1));
  return g;
}

export function createShrubs(
  shrubs: Shrub[][],
  charts: Chart[],
  light: Light
): Instances[][] {
  const material = new MeshBasicNodeMaterial({ side: DoubleSide });
  material.colorNode = Fn(() => {
    const p = positionWorld,
      n = normalize(normalWorldGeometry);
    const own = attribute('tint', 'float').sub(0.5).mul(VARIED).add(1);
    const shadow = vec3(...SHRUB.shadow).mul(own);
    return light.toon(
      p,
      n,
      mix(
        shadow,
        vec3(...SHRUB.lit).mul(own),
        cut(attribute('depth', 'float'), SHRUBS_SHADED)
      ),
      shadow
    );
  })();

  const m = new Matrix4(),
    q = new Quaternion(),
    s = new Vector3(),
    zero = new Vector3(),
    up = new Vector3(0, 1, 0);
  const all = shrubs.map((on, i) =>
    on.map((b): Placed & { shape: number } => {
      m.compose(
        zero,
        q.setFromAxisAngle(up, b.yaw),
        s.set(b.size, b.size * SHRUB_SQUASH, b.size)
      );
      return {
        matrix: standing(
          charts[i],
          b.x,
          b.y - SHRUB_SINK * b.size,
          b.z,
          m,
          new Matrix4()
        ),
        tint: b.tint,
        shape: b.shape,
      };
    })
  );
  return LEVELS.map(({ name, leaves, shapes }) =>
    Array.from({ length: shapes }, (_, k) =>
      createInstances(
        `${name} ${k}`,
        shape(k + SHAPE_SALT, leaves),
        material,
        all.map((on) => on.filter((b) => b.shape % shapes === k)),
        true
      )
    )
  );
}
