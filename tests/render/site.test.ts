import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Vector3 } from 'three/webgpu';
import { standing } from '../../src/render/land/site.ts';
import {
  chartBasis,
  fromChart,
  normalize,
  place,
} from '../../src/math/sphere.ts';

test('a thing stands on the sphere where the chart puts it, upright along the sphere and turned by its own matrix', () => {
  const chart = {
    at: normalize([0.3, 0.8, -0.5]),
    axis: normalize([0, 0.5, 0.8]),
  };
  const local = new Matrix4()
    .makeRotationY(0.7)
    .scale(new Vector3(2, 3, 1.5))
    .setPosition(0.4, -0.2, 1.1);
  for (const [x, h, z] of [
    [12.5, 4, -30],
    [-80, 0.5, 7],
  ]) {
    const up = fromChart(chart, x, z),
      [e1, e2] = chartBasis(chart, up),
      p = place(up, h);
    const basis = new Matrix4().set(
      e1[0],
      up[0],
      e2[0],
      p[0],
      e1[1],
      up[1],
      e2[1],
      p[1],
      e1[2],
      up[2],
      e2[2],
      p[2],
      0,
      0,
      0,
      1
    );
    const out = new Matrix4();
    assert.equal(standing(chart, x, h, z, local, out), out);
    assert.deepEqual(
      out.elements,
      new Matrix4().multiplyMatrices(basis, local).elements
    );
  }
});
