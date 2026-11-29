import {
  DoubleSide,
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
  float,
  max,
  normalize,
  sin,
  smoothstep,
  varying,
  vec3,
} from 'three/tsl';
import { FALL_MARK } from '../palette.ts';
import type { BallDraw } from '../snapshot.ts';
import * as sphere from '../../math/sphere.ts';
import { additive, quad, XYZW } from '../gpu.ts';
import { tangentFrame, type FloatNode } from '../tsl.ts';
import { MARKS, MARK_PIXELS, FLIGHT } from './tuning.ts';
import { XYZ } from '../../math/sphere.ts';

const THINNEST = 0.35;
const RING_SOFT = 0.4;
const PULSE_RATE = 9;
const PULSE_DEPTH = 0.2;
const PULSE_FLOOR = 0.8;
const INNER_SPAN = 0.92;
const INNER_LEAST = 0.04;
const OUTER_RING = 0.97;
const INNER_LEVEL = 0.7;
const NEAR_GAIN = 0.7;
const NEAR_FLOOR = 0.3;
const SLOWEST = 1e-3;
const ABOVE_SEA = 0.15;

export const MARK = 11;

export function createMarks(pixel: FloatNode, now: FloatNode) {
  const g = quad(new InstancedBufferGeometry());
  const data = new Float32Array(MARKS * XYZW);
  const buffer = new InstancedInterleavedBuffer(data, XYZW).setUsage(
    DynamicDrawUsage
  );
  g.setAttribute('markAt', new InterleavedBufferAttribute(buffer, XYZW, 0));
  g.instanceCount = 0;
  const mark = attribute('markAt', 'vec4'),
    at = mark.xyz,
    up = normalize(at),
    local = attribute('position', 'vec3');
  const { e1, e2 } = tangentFrame(up);
  const m = additive(
    new MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
    })
  );
  m.positionNode = at
    .add(e1.mul(local.x.mul(MARK)))
    .add(e2.mul(local.y.mul(MARK)));
  const far = cameraPosition.sub(at).length(),
    line = varying(
      max(float(THINNEST), far.mul(pixel).mul(MARK_PIXELS)).div(MARK)
    );
  const uv = varying(local.xy),
    near = varying(mark.w);
  m.colorNode = Fn(() => {
    const r = uv.length(),
      ring = (at: FloatNode) =>
        smoothstep(line, line.mul(RING_SOFT), abs(r.sub(at)));
    const pulse = sin(now.mul(PULSE_RATE)).mul(PULSE_DEPTH).add(PULSE_FLOOR);
    const inner = float(1).sub(near).mul(INNER_SPAN).add(INNER_LEAST);
    return vec3(...FALL_MARK)
      .mul(ring(float(OUTER_RING)).add(ring(inner).mul(INNER_LEVEL)))
      .mul(near.mul(NEAR_GAIN).add(NEAR_FLOOR))
      .mul(pulse);
  })();
  const mesh = new Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;

  return {
    mesh,
    draw(flying: readonly BallDraw[], n: number) {
      let k = 0;
      for (let i = 0; i < n && k < MARKS; i++) {
        const { at, way, gun, to } = flying[i];
        if (gun !== 'mortar') continue;
        const speed = Math.max(SLOWEST, Math.hypot(way[0], way[1], way[2])),
          q = XYZW * k++,
          R = sphere.R,
          rx = at[0] - to[0] * R,
          ry = at[1] - to[1] * R,
          rz = at[2] - to[2] * R;
        for (let j = 0; j < XYZ; j++) data[q + j] = to[j] * (R + ABOVE_SEA);
        data[q + 3] = 1 - Math.min(1, Math.hypot(rx, ry, rz) / speed / FLIGHT);
      }
      buffer.needsUpdate = k > 0;
      g.instanceCount = k;
    },
  };
}
