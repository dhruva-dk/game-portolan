import {
  BufferAttribute,
  DynamicDrawUsage,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
} from 'three/webgpu';
import {
  Fn,
  attribute,
  cos,
  cross,
  dot,
  float,
  max,
  normalize,
  select,
  sin,
  vec3,
} from 'three/tsl';
import { XYZW } from '../gpu.ts';
import { PIVOT_Z, type ShipMesh } from '../ship/build.ts';
import { THROUGH } from '../ship/materials.ts';
import type { Sky } from '../sky/sky.ts';
import type { View } from '../view/view.ts';
import { UNORM8 } from '../../math/scalar.ts';
import * as sphere from '../../math/sphere.ts';
import { XYZ } from '../../math/sphere.ts';
import type { Vec2Node } from '../tsl.ts';
import { LOW_SUN } from './tuning.ts';

export const POSE_WORDS = 12;
const PIVOTED = 1.5;

export interface ShipShadow {
  readonly shadowGeometry: InstancedBufferGeometry;
  readonly shadowPoses: Float32Array;
  readonly poses: InstancedInterleavedBuffer;
}

export function shadowCaster(caster: ShipMesh, capacity: number): ShipShadow {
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
  return { shadowGeometry, shadowPoses, poses };
}

export const shadowFrom = (view: View, sky: Sky): Vec2Node =>
  Fn(() => {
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

export function posed(
  shadowPoses: Float32Array,
  near: number,
  pos: sphere.Vec3,
  fwd: sphere.Vec3,
  up: sphere.Vec3,
  brace: number
): void {
  const o = near * POSE_WORDS;
  ((shadowPoses[o] = pos[0]),
    (shadowPoses[o + 1] = pos[1]),
    (shadowPoses[o + 2] = pos[2]),
    (shadowPoses[o + 3] = brace));
  ((shadowPoses[o + 4] = fwd[0]),
    (shadowPoses[o + 5] = fwd[1]),
    (shadowPoses[o + 6] = fwd[2]),
    (shadowPoses[o + 7] = 0));
  ((shadowPoses[o + 8] = up[0]),
    (shadowPoses[o + 9] = up[1]),
    (shadowPoses[o + 10] = up[2]),
    (shadowPoses[o + 11] = 0));
}
