import {
  DepthTexture,
  DoubleSide,
  FloatType,
  InstancedMesh,
  LessEqualCompare,
  Matrix4,
  MeshBasicNodeMaterial,
  OrthographicCamera,
  RedFormat,
  RenderTarget,
  Scene,
  Vector3,
  WebGPUCoordinateSystem,
  type UniformNode,
} from 'three/webgpu';
import { float, select, texture, uniform, vec2, vec3, vec4 } from 'three/tsl';
import type { Draw } from '../gpu.ts';
import { place, type Chart } from '../../math/sphere.ts';
import { casting, type Instances } from './site.ts';
import type { FloatNode, Vec3Node } from '../tsl.ts';
import { SIZE, SPAN, OFFSET, BIAS, MOVED } from './tuning.ts';

const PCF_TAPS = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
] as const;
const TAP_SPREAD = 0.75;
const NEAR_POLE = 0.99;

export interface Shade {
  chart: Chart;
  reach: number;
}

interface Stand {
  readonly stand: InstancedMesh;
  readonly caster: Instances;
}

export interface Shadow {
  readonly visible: (p: Vec3Node, n: Vec3Node) => FloatNode;
  readonly camera: OrthographicCamera;
  readonly scene: Scene;
  readonly draw: Draw;
  readonly black: MeshBasicNodeMaterial;
  readonly matrix: UniformNode<'mat4', Matrix4>;
  readonly stands: Stand[];
  readonly center: Vector3;
  readonly up: Vector3;
  readonly north: Vector3;
  readonly axis: Vector3;
  readonly last: Vector3;
  covered: Shade | null;
}

export function createShadow(): Shadow {
  const target = new RenderTarget(SIZE, SIZE, { format: RedFormat });
  target.depthTexture = new DepthTexture(SIZE, SIZE, FloatType);
  target.depthTexture.compareFunction = LessEqualCompare;
  const camera = new OrthographicCamera(-1, 1, 1, -1, 1, 2 * SPAN);
  camera.coordinateSystem = WebGPUCoordinateSystem;
  const scene = new Scene();
  const draw: Draw = { scene, camera, target };
  const black = new MeshBasicNodeMaterial({ side: DoubleSide });
  black.colorNode = vec3(0);

  const matrix = uniform(new Matrix4());
  const map = texture<'float'>(target.depthTexture);

  return {
    visible(p, n) {
      const clip = matrix.mul(vec4(p.add(n.mul(OFFSET)), 1));
      const uv = vec2(clip.x.mul(0.5).add(0.5), clip.y.mul(-0.5).add(0.5));
      const ref = clip.z.sub(BIAS);
      const texel = 1 / SIZE;
      const lit = PCF_TAPS.map(
        ([x, y]): FloatNode =>
          map
            .sample(
              uv.add(vec2(x * texel * TAP_SPREAD, y * texel * TAP_SPREAD))
            )
            .compare(ref)
      )
        .reduce((a, b) => a.add(b))
        .mul(1 / PCF_TAPS.length);
      const inside = uv.x
        .greaterThan(0)
        .and(uv.x.lessThan(1))
        .and(uv.y.greaterThan(0))
        .and(uv.y.lessThan(1))
        .and(clip.z.greaterThan(0))
        .and(clip.z.lessThan(1));
      return select(inside, lit, float(1));
    },
    camera,
    scene,
    draw,
    black,
    matrix,
    stands: [],
    center: new Vector3(),
    up: new Vector3(),
    north: new Vector3(),
    axis: new Vector3(),
    last: new Vector3(),
    covered: null,
  };
}

export function castOn(s: Shadow, ...casters: Instances[]): void {
  for (const caster of casters) {
    const m = caster.mesh,
      stand = new InstancedMesh(m.geometry, s.black, m.instanceMatrix.count);
    stand.instanceMatrix = casting(caster).matrices;
    stand.frustumCulled = false;
    s.stands.push({ stand, caster });
    s.scene.add(stand);
  }
}

export function shadowDrawn(
  s: Shadow,
  sun: Vector3,
  shade: Shade | null
): Draw | null {
  const { camera, center, up, north } = s;
  if (!shade || (shade === s.covered && sun.angleTo(s.last) < MOVED))
    return null;
  if (shade !== s.covered) {
    s.covered = shade;
    camera.left = camera.bottom = -shade.reach;
    camera.right = camera.top = shade.reach;
    center.set(...place(shade.chart.at, 0));
    up.set(...shade.chart.at);
    north.copy(up).cross(s.axis.set(...shade.chart.axis));
  }
  for (const { stand, caster } of s.stands) stand.count = casting(caster).count;
  s.last.copy(sun);
  camera.position.copy(center).addScaledVector(sun, SPAN);
  camera.up.copy(Math.abs(sun.dot(up)) > NEAR_POLE ? north : up);
  camera.lookAt(center);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  s.matrix.value.multiplyMatrices(
    camera.projectionMatrix,
    camera.matrixWorldInverse
  );
  return s.draw;
}
