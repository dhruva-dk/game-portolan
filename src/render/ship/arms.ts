import {
  BufferAttribute,
  DynamicDrawUsage,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  Mesh,
  MeshBasicNodeMaterial,
} from 'three/webgpu';
import {
  Fn,
  abs,
  attribute,
  cameraPosition,
  cross,
  dot as dotNode,
  float,
  mix,
  normalize,
  smoothstep,
  step,
  varying,
  vec3,
} from 'three/tsl';
import { type GunKind, gunOrder, KINDS } from '../../sim/gun-kinds.ts';
import type { Light } from '../sky/light.ts';
import type { ShipDraw } from '../snapshot.ts';
import type { Vec3Node } from '../tsl.ts';
import {
  add,
  dot,
  length,
  scale,
  type Out3,
  type Vec3,
  XYZ,
} from '../../math/sphere.ts';
import { gunSurface } from './gun.ts';
import { MUZZLE, gunShape } from './form/gun-shape.ts';
import { GUN_DRAWN, GUN_MOUNT, toWorld } from './mount.ts';
import { NEAR, FLOATS, EMIT, RIM, TINT } from './tuning.ts';
import { XYZW } from '../gpu.ts';

const UNLIT = 1e-3;
const RIM_SOFT = 0.05;
const GUN_SIDES = 8;
const SHORTEST = 1e-3;

export const muzzle = (from: Vec3, dir: Vec3, kind: GunKind): Vec3 =>
  add(from, dir, MUZZLE[kind] * GUN_DRAWN.scale);

export function createArms(light: Light, capacity: number) {
  const at = attribute('gunAt', 'vec4'),
    fwd = attribute('gunFwd', 'vec4'),
    up = attribute('gunUp', 'vec4');
  const local = attribute('position', 'vec3'),
    normal = attribute('normal', 'vec3'),
    metal = attribute('metal', 'float');
  const f = normalize(fwd.xyz),
    u = normalize(up.xyz),
    side = cross(u, f);
  const turn = (v: Vec3Node) => side.mul(v.x).add(u.mul(v.y)).add(f.mul(v.z));
  const { scale: big, lift } = GUN_DRAWN;
  const m = new MeshBasicNodeMaterial();
  const p = at.xyz.add(u.mul(lift)).add(turn(local.mul(big)));
  m.positionNode = p;
  const wp = varying(p),
    wn = varying(turn(normal)),
    made = varying(metal),
    glow = varying(vec3(at.w, fwd.w, up.w));
  m.colorNode = Fn(() => {
    const n = normalize(wn),
      eye = normalize(cameraPosition.sub(wp)),
      fine = step(UNLIT, glow.x.add(glow.y).add(glow.z));
    const edge = smoothstep(
      RIM - RIM_SOFT,
      RIM + RIM_SOFT,
      float(1).sub(abs(dotNode(n, eye)))
    ).mul(fine);
    return mix(
      gunSurface(light, wp, n, made, { color: glow, share: fine.mul(TINT) }),
      glow.mul(light.level(wp).mul(EMIT)),
      edge
    );
  })();

  const drawn = KINDS.map((kind) => {
    const s = gunShape(kind, GUN_SIDES),
      g = new InstancedBufferGeometry();
    g.setAttribute('position', new BufferAttribute(s.position, XYZ));
    g.setAttribute('normal', new BufferAttribute(s.normal, XYZ));
    g.setAttribute('metal', new BufferAttribute(s.metal, 1));
    g.setIndex(new BufferAttribute(s.index, 1));
    const list = new Float32Array(capacity * FLOATS);
    const buffer = new InstancedInterleavedBuffer(list, FLOATS).setUsage(
      DynamicDrawUsage
    );
    ['gunAt', 'gunFwd', 'gunUp'].forEach((name, i) =>
      g.setAttribute(
        name,
        new InterleavedBufferAttribute(buffer, XYZW, i * XYZW)
      )
    );
    g.instanceCount = 0;
    const mesh = new Mesh(g, m);
    mesh.frustumCulled = false;
    mesh.name = `gun ${kind}`;
    return { kind, mesh, geometry: g, buffer, list };
  });
  const filled = new Uint32Array(KINDS.length);
  const mounted: Out3 = [0, 0, 0],
    laid: Out3 = [0, 0, 0];

  return {
    meshes: drawn.map((d) => d.mesh),
    update(ships: readonly ShipDraw[], eye: Vec3) {
      filled.fill(0);
      for (const sh of ships) {
        if (!sh.afloat || !sh.gun) continue;
        const pose = sh.pose,
          mount = toWorld(pose, GUN_MOUNT, mounted);
        if (
          Math.hypot(mount[0] - eye[0], mount[1] - eye[1], mount[2] - eye[2]) >
          NEAR
        )
          continue;
        const k = gunOrder(sh.gun.kind),
          a = drawn[k].list,
          o = filled[k]++ * FLOATS;
        const flat = add(sh.gun.aim, pose.up, -dot(sh.gun.aim, pose.up), laid),
          size = length(flat);
        const toward =
          size > SHORTEST ? scale(flat, 1 / size, laid) : pose.forward;
        for (let j = 0; j < XYZ; j++) {
          a[o + j] = mount[j];
          a[o + 4 + j] = toward[j];
          a[o + 8 + j] = pose.up[j];
          a[o + 3 + 4 * j] = 0;
        }
      }
      for (let k = 0; k < drawn.length; k++) {
        const d = drawn[k],
          n = filled[k];
        if (n > 0) {
          d.buffer.clearUpdateRanges();
          d.buffer.addUpdateRange(0, n * FLOATS);
          d.buffer.needsUpdate = true;
        }
        d.geometry.instanceCount = n;
      }
    },
  };
}
