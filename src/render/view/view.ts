import {
  BufferGeometry,
  Float32BufferAttribute,
  Frustum,
  Matrix4,
  Vector3,
  type PerspectiveCamera,
  type UniformNode,
} from 'three/webgpu';
import {
  asin,
  atan,
  clamp,
  cos,
  cross,
  dot,
  length,
  max,
  normalize,
  positionGeometry,
  select,
  sin,
  sqrt,
  uniform,
  vec2,
  vec3,
} from 'three/tsl';
import {
  R,
  frameAt,
  horizonDip,
  type Frame,
  type Vec3,
  XYZ,
} from '../../math/sphere.ts';
import {
  toFloat,
  type FloatNode,
  type Vec2Node,
  type Vec3Node,
} from '../tsl.ts';
import { halfAngleTan } from '../../math/turn.ts';

const VANISHING = 1e-7;
const EYE_HEIGHT = 10;
const FIRST_PIXEL = 0.001;
const FLATTEST = 1e-6;
const SPOKE_CORNERS = 3;
const RING_CORNERS = 6;

export interface Eye {
  position: Vec3;
  frame: Frame;
  height: number;
  dip: number;
  pixel: number;
  frustum: Frustum;
  projection: Matrix4;
  projectionInverse: Matrix4;
  world: Matrix4;
  viewProjection: Matrix4;
}

interface Charted {
  q: Vec2Node;
  e1: Vec3Node;
  e2: Vec3Node;
  up: Vec3Node;
  theta: FloatNode;
}

export function chartNodes(A: Vec3Node, a1: Vec3Node, a2: Vec3Node) {
  return (p: Vec3Node): Charted => {
    const u = normalize(p);
    const c = dot(u, A);
    const d = u.sub(A.mul(c));
    const s = length(d);
    const dir = select(s.greaterThan(VANISHING), d.div(max(s, VANISHING)), a1);
    const theta = atan(s, c);
    const cp = dot(dir, a1),
      sp = dot(dir, a2);
    const g = dir.mul(cos(theta)).sub(A.mul(sin(theta)));
    const t = cross(dir, A);
    return {
      q: vec2(cp, sp).mul(theta.mul(R)),
      e1: g.mul(cp).sub(t.mul(sp)),
      e2: g.mul(sp).add(t.mul(cp)),
      up: u,
      theta,
    };
  };
}

const set = (u: UniformNode<'vec3'>, v: Vec3) => u.value.set(v[0], v[1], v[2]);

interface SkyFrame {
  east: Vec3Node;
  up: Vec3Node;
  south: Vec3Node;
  dip: FloatNode;
}

interface Rings {
  geometry: BufferGeometry;
  arc: FloatNode;
  up: Vec3Node;
  update(crest: number): number;
}

export interface View {
  up(p: Vec3Node): Vec3Node;
  altitude(p: Vec3Node): FloatNode;
  place(u: Vec3Node, h: FloatNode | number): Vec3Node;
  toSky(dir: Vec3Node): Vec3Node;
  fromSky(d: Vec3Node, frame: SkyFrame): Vec3Node;
  position: UniformNode<'vec3', Vector3>;
  height: UniformNode<'float', number>;
  under(dir: Vec3Node, meters: FloatNode, top: number): FloatNode;
  local(p: Vec3Node): Vec2Node;
  onEye(p: Vec3Node): Charted;
  rings(first: number, growth: number, spokes: number): Rings;
  readonly eye: Eye;
  readonly axes: EyeAxes;
  readonly at: Vector3;
}

interface EyeAxes {
  readonly up: UniformNode<'vec3', Vector3>;
  readonly east: UniformNode<'vec3', Vector3>;
  readonly south: UniformNode<'vec3', Vector3>;
  readonly dip: UniformNode<'float', number>;
}

export function createView(): View {
  const position = uniform(new Vector3(0, R + EYE_HEIGHT, 0));
  const up0 = uniform(new Vector3(0, 1, 0));
  const east = uniform(new Vector3(1, 0, 0));
  const south = uniform(new Vector3(0, 0, 1));
  const height = uniform(EYE_HEIGHT);
  const dip = uniform(0);
  const eye: Eye = {
    position: [0, R + EYE_HEIGHT, 0],
    frame: frameAt([0, 1, 0]),
    height: EYE_HEIGHT,
    dip: 0,
    pixel: FIRST_PIXEL,
    frustum: new Frustum(),
    projection: new Matrix4(),
    projectionInverse: new Matrix4(),
    world: new Matrix4(),
    viewProjection: new Matrix4(),
  };
  const at = new Vector3();

  const up = (p: Vec3Node): Vec3Node => normalize(p);
  const altitude = (p: Vec3Node): FloatNode => length(p).sub(R);
  const place = (u: Vec3Node, h: FloatNode | number): Vec3Node =>
    u.mul(toFloat(h).add(R));

  const toSky = (dir: Vec3Node): Vec3Node => {
    const d = normalize(dir);
    const x = dot(d, east),
      y = dot(d, up0),
      z = dot(d, south);
    const e = asin(clamp(y, -1, 1))
      .add(dip)
      .div(dip.mul(2 / Math.PI).add(1));
    const h = vec2(x, z);
    const flat = h.div(max(length(h), FLATTEST));
    return vec3(flat.x.mul(cos(e)), sin(e), flat.y.mul(cos(e)));
  };

  const fromSky = (d: Vec3Node, frame: SkyFrame): Vec3Node => {
    const e = asin(clamp(d.y, -1, 1))
      .mul(frame.dip.mul(2 / Math.PI).add(1))
      .sub(frame.dip);
    const h = vec2(d.x, d.z);
    const flat = h.div(max(length(h), FLATTEST)).mul(cos(e));
    return frame.east
      .mul(flat.x)
      .add(frame.south.mul(flat.y))
      .add(frame.up.mul(sin(e)));
  };

  const eyeChart = chartNodes(up0, east, south);

  function rings(first: number, growth: number, spokes: number): Rings {
    const radii = [0];
    for (let r = first; ; r *= growth) {
      radii.push(Math.min(r, Math.PI * R));
      if (r >= Math.PI * R) break;
    }
    const positions: number[] = [0, 0, 0];
    for (let k = 1; k < radii.length; k++)
      for (let s = 0; s < spokes; s++)
        positions.push(radii[k], 0, (s / spokes) * 2 * Math.PI);
    const at = (k: number, s: number) => 1 + (k - 1) * spokes + (s % spokes);
    const index: number[] = [];
    for (let s = 0; s < spokes; s++) index.push(0, at(1, s + 1), at(1, s));
    for (let k = 1; k < radii.length - 1; k++)
      for (let s = 0; s < spokes; s++) {
        index.push(
          at(k, s),
          at(k, s + 1),
          at(k + 1, s),
          at(k, s + 1),
          at(k + 1, s + 1),
          at(k + 1, s)
        );
      }
    const geometry = new BufferGeometry();
    geometry.setAttribute(
      'position',
      new Float32BufferAttribute(positions, XYZ)
    );
    geometry.setIndex(index);

    const arc = positionGeometry.x;
    const bearing = positionGeometry.z;
    const theta = arc.div(R);
    const out = east.mul(cos(bearing)).add(south.mul(sin(bearing)));
    return {
      geometry,
      arc,
      up: up0.mul(cos(theta)).add(out.mul(sin(theta))),
      update(crest: number): number {
        const reach = Math.min(
          R * (horizonDip(eye.height) + horizonDip(crest)),
          Math.PI * R
        );
        let k = 1;
        while (k < radii.length - 1 && radii[k] < reach) k++;
        geometry.setDrawRange(
          0,
          SPOKE_CORNERS * spokes + RING_CORNERS * spokes * k
        );
        return radii[Math.min(k + 1, radii.length - 1)];
      },
    };
  }

  return {
    up,
    altitude,
    place,
    toSky,
    fromSky,
    position,
    height,
    under: (dir: Vec3Node, meters: FloatNode, top: number): FloatNode => {
      const od = dot(position, dir),
        h = od.mul(od).sub(dot(position, position).sub((R + top) * (R + top)));
      return max(meters.sub(max(od.negate().sub(sqrt(max(h, 0))), 0)), 0);
    },
    local: (p: Vec3Node): Vec2Node => eyeChart(p).q,
    onEye: (p: Vec3Node): Charted => eyeChart(p),
    rings,
    eye,
    axes: { up: up0, east, south, dip },
    at,
  };
}

export function viewSeen(
  v: View,
  camera: PerspectiveCamera,
  screen: number
): void {
  const { eye, axes } = v;
  const p = camera.getWorldPosition(v.at);
  eye.pixel = (2 * halfAngleTan(camera.fov / camera.zoom)) / screen;
  eye.projection.copy(camera.projectionMatrix);
  eye.projectionInverse.copy(camera.projectionMatrixInverse);
  eye.world.copy(camera.matrixWorld);
  eye.viewProjection.multiplyMatrices(
    camera.projectionMatrix,
    camera.matrixWorldInverse
  );
  eye.frustum.setFromProjectionMatrix(eye.viewProjection);
  eye.position = [p.x, p.y, p.z];
  eye.frame = frameAt(eye.position);
  eye.height = Math.hypot(p.x, p.y, p.z) - R;
  eye.dip = horizonDip(eye.height);
  v.position.value.copy(p);
  set(axes.up, eye.frame.up);
  set(axes.east, eye.frame.east);
  axes.south.value.set(
    -eye.frame.north[0],
    -eye.frame.north[1],
    -eye.frame.north[2]
  );
  v.height.value = eye.height;
  axes.dip.value = eye.dip;
}
