import {
  BoxGeometry,
  Matrix4,
  Mesh,
  MeshBasicNodeMaterial,
  SphereGeometry,
  Vector3,
} from 'three/webgpu';
import {
  dot,
  float,
  max,
  normalWorld,
  positionWorld,
  reflectVector,
  vec3,
} from 'three/tsl';
import type { Sky } from '../../src/render/sky/sky.ts';
import {
  add,
  along,
  frameAt,
  length,
  normalize,
  place,
  type Frame,
  type Vec3,
} from '../../src/math/sphere.ts';

const TURN = 0.6;
const SPHERE = { radius: 8, around: 64, down: 32, ahead: 60, lift: 8 };
const SPHERES = [
  { roughness: 0, east: -12 },
  { roughness: 0.35, east: 12 },
] as const;
const GREY = 0.5;
const BOX = { per: 10, tall: 1.5, lift: 0.75, sunk: 1 };
const BOXES = [
  { ahead: 30, east: -12 },
  { ahead: 60, east: 25 },
  { ahead: 100, east: -40 },
  { ahead: 150, east: 60 },
] as const;

function stood(
  f: Frame,
  mesh: Mesh,
  north: number,
  east: number,
  height: number
): Mesh {
  const out = add(add([0, 0, 0], f.north, north), f.east, east);
  const meters = length(out);
  const at: Vec3 = meters > 0 ? along(f.up, normalize(out), meters).p : f.up;
  const g = frameAt(at);
  mesh.matrixAutoUpdate = false;
  mesh.matrix
    .makeBasis(
      new Vector3(...g.east),
      new Vector3(...g.up),
      new Vector3(...g.north).negate()
    )
    .setPosition(...place(at, height))
    .multiply(new Matrix4().makeRotationY(TURN));
  return mesh;
}

export function probeMeshes(sky: Sky, eye: Vec3): Mesh[] {
  const f = frameAt(eye);
  const spheres = SPHERES.map(({ roughness, east }) => {
    const m = new MeshBasicNodeMaterial();
    m.colorNode = sky.reflect(reflectVector, float(roughness));
    const ball = new SphereGeometry(SPHERE.radius, SPHERE.around, SPHERE.down);
    return stood(f, new Mesh(ball, m), SPHERE.ahead, east, SPHERE.lift);
  });
  const material = new MeshBasicNodeMaterial();
  const albedo = vec3(GREY);
  const p = positionWorld;
  const sun = sky
    .sunIlluminance(p)
    .mul(sky.cloudShadow(p))
    .mul(max(dot(normalWorld, sky.sun(p)), 0));
  material.colorNode = albedo.mul(sun.add(sky.ambient(p, normalWorld)));
  const boxes = BOXES.map(({ ahead, east }) => {
    const size = ahead / BOX.per;
    return stood(
      f,
      new Mesh(new BoxGeometry(size, size * BOX.tall, size), material),
      ahead,
      east,
      size * BOX.lift - BOX.sunk
    );
  });
  return [...spheres, ...boxes];
}
