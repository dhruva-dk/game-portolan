import { test } from 'node:test';
import assert from 'node:assert/strict';
import { vec3 } from 'three/tsl';
import type { Light } from '../../src/render/sky/light.ts';
import type { Look } from '../../src/render/snapshot.ts';
import type { ShipPose } from '../../src/sim/pose.ts';
import { R, type Vec3 } from '../../src/math/sphere.ts';

class Canvas {
  width: number;
  height: number;
  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
  }
  getContext() {
    const size = this.width * this.height * 4;
    return new Proxy(
      {},
      {
        get: (_t, k) =>
          k === 'getImageData'
            ? () => ({ data: new Uint8ClampedArray(size) })
            : () => {},
        set: () => true,
      }
    );
  }
}
Object.assign(globalThis, { OffscreenCanvas: Canvas, Path2D: class {} });
const { createFleet } = await import('../../src/render/ship/fleet.ts');

const light = new Proxy({}, { get: () => () => vec3(0, 0, 0) }) as Light;
const still = (_p: Vec3, out: [number, number, number] = [0, 0, 0]) => out;
const lookOf = (k: number): Look => ({
  paint: [k, 0, 0],
  sail: [0, k, 0],
  pattern: 'plain',
  emblem: k,
});
const poseAt = (x: number): ShipPose => ({
  position: [x, 0, R],
  forward: [1, 0, 0],
  up: [0, 0, 1],
});

test('the fleet hands back each ship set that is shown and afloat, with its pose, its velocity and its look', () => {
  const fleet = createFleet(light, still, 4);
  fleet.set(0, poseAt(1), lookOf(1), { velocity: [1, 2, 3], afloat: true });
  fleet.set(1, poseAt(2), lookOf(2), { afloat: false });
  fleet.set(2, poseAt(3), lookOf(3));
  fleet.set(3, poseAt(4), lookOf(4));
  fleet.drop(3);
  assert.deepEqual(
    fleet.ships.map((s) => [
      [...s.pose.position],
      [...s.velocity],
      [...s.look.paint],
      s.look.emblem,
    ]),
    [
      [[1, 0, R], [1, 2, 3], [1, 0, 0], 1],
      [[3, 0, R], [0, 0, 0], [3, 0, 0], 3],
    ]
  );
});
