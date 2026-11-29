import {
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three/webgpu';
import {
  chartBasis,
  fromChart,
  place,
  type Chart,
  type Vec3,
} from '../../math/sphere.ts';

const MATRIX_WORDS = 16;

function onSphere(
  chart: Chart,
  x: number,
  height: number,
  z: number
): { p: Vec3; e1: Vec3; up: Vec3; e2: Vec3 } {
  const up = fromChart(chart, x, z);
  const [e1, e2] = chartBasis(chart, up);
  return { p: place(up, height), e1, up, e2 };
}

export function standing(
  chart: Chart,
  x: number,
  height: number,
  z: number,
  local: Matrix4,
  out: Matrix4
): Matrix4 {
  const { p, e1, up, e2 } = onSphere(chart, x, height, z);
  const basis = new Matrix4()
    .makeBasis(new Vector3(...e1), new Vector3(...up), new Vector3(...e2))
    .setPosition(...p);
  return out.multiplyMatrices(basis, local);
}

export interface Placed {
  matrix: Matrix4;
  tint?: number;
}

interface Casting {
  readonly matrices: InstancedBufferAttribute;
  count: number;
}

export interface Instances {
  readonly mesh: InstancedMesh;
  readonly placed: Placed[][];
  readonly tint: InstancedBufferAttribute;
  readonly total: number;
  shadow: Casting | null;
}

function send(
  attribute: InstancedBufferAttribute,
  count: number,
  size: number
) {
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, count * size);
  attribute.needsUpdate = true;
}

export function createInstances(
  name: string,
  geometry: BufferGeometry,
  material: Material,
  placed: Placed[][],
  tinted = false
): Instances {
  const total = Math.max(
    1,
    placed.reduce((n, p) => n + p.length, 0)
  );
  const mesh = new InstancedMesh(geometry, material, total);
  mesh.name = name;
  const tint = new InstancedBufferAttribute(new Float32Array(total), 1);
  if (tinted) geometry.setAttribute('tint', tint);
  mesh.count = 0;
  mesh.frustumCulled = false;
  return { mesh, placed, tint, total, shadow: null };
}

export function showTiles(
  inst: Instances,
  tiles: ArrayLike<number>,
  from: number,
  to: number
): void {
  const { mesh, placed, tint } = inst;
  let k = 0;
  for (let n = from; n < to; n++) {
    const on = placed[tiles[n]];
    for (let j = 0; j < on.length; j++) {
      mesh.setMatrixAt(k, on[j].matrix);
      tint.setX(k++, on[j].tint ?? 0);
    }
  }
  mesh.count = k;
  send(mesh.instanceMatrix, k, MATRIX_WORDS);
  send(tint, k, 1);
}

export const casting = (inst: Instances): Casting =>
  (inst.shadow ??= {
    matrices: new InstancedBufferAttribute(
      new Float32Array(inst.total * MATRIX_WORDS),
      MATRIX_WORDS
    ),
    count: 0,
  });

export function castBy(
  inst: Instances,
  tiles: ArrayLike<number>,
  from: number,
  to: number
): void {
  const c = casting(inst);
  let k = 0;
  for (let n = from; n < to; n++)
    for (const p of inst.placed[tiles[n]])
      p.matrix.toArray(c.matrices.array, MATRIX_WORDS * k++);
  c.count = k;
  send(c.matrices, k, MATRIX_WORDS);
}
