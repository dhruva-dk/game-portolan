import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, Mesh, SphereGeometry, Vector3 } from 'three/webgpu';
import { float, vec3 } from 'three/tsl';
import type { Sky } from '../../src/render/sky/sky.ts';
import { probeMeshes } from '../../tools/render/probe.ts';
import { R, distance, normalize, type Vec3 } from '../../src/math/sphere.ts';

const flat: Sky = {
  sun: () => vec3(0, 1, 0),
  sunIlluminance: () => vec3(1),
  cloudShadow: () => float(1),
  cloudCover: () => float(0),
  stormSun: () => float(1),
  ambient: () => vec3(0.1),
  open: vec3(0.2),
  reflect: () => vec3(0.3),
  storm: () => float(0),
  stormEdge: () => float(0),
};

test('the probes are two spheres of the sky reflected, rough and smooth, and four grey boxes lit by it, standing out ahead of the eye', () => {
  const eye: Vec3 = normalize([0.2, 0.9, 0.3]);
  const meshes = probeMeshes(flat, eye);
  assert.equal(meshes.length, 6);
  assert.ok(
    meshes.slice(0, 2).every((m) => m.geometry instanceof SphereGeometry)
  );
  assert.ok(meshes.slice(2).every((m) => m.geometry instanceof BoxGeometry));
  assert.ok(meshes.slice(2).every((m) => m.material === meshes[2].material));
  const placed = meshes.map((m: Mesh) => {
    assert.equal(m.matrixAutoUpdate, false);
    const p = new Vector3().setFromMatrixPosition(m.matrix);
    return [p.x, p.y, p.z] as Vec3;
  });
  const ground = (p: Vec3) => Math.hypot(...p) - R;
  assert.deepEqual(
    placed.map((p) => Math.round(ground(p) * 100) / 100),
    [8, 8, 1.25, 3.5, 6.5, 10.25]
  );
  const along = placed.map((p) => Math.round(distance(normalize(p), eye)));
  assert.deepEqual(along, [61, 61, 32, 65, 108, 162]);
  const box = (i: number) => {
    const g = meshes[i].geometry;
    assert.ok(g instanceof BoxGeometry);
    return [g.parameters.width, g.parameters.height, g.parameters.depth];
  };
  assert.deepEqual(box(2), [3, 4.5, 3]);
  assert.deepEqual(box(5), [15, 22.5, 15]);
  const sphere = meshes[0].geometry;
  assert.ok(sphere instanceof SphereGeometry);
  assert.deepEqual(
    [
      sphere.parameters.radius,
      sphere.parameters.widthSegments,
      sphere.parameters.heightSegments,
    ],
    [8, 64, 32]
  );
});
