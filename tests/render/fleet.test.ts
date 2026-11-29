import { test } from 'node:test';
import assert from 'node:assert/strict';
import { vec3 } from 'three/tsl';
import type { Light } from '../../src/render/sky/light.ts';
import type { Look } from '../../src/render/snapshot.ts';
import { poseOut } from '../../src/sim/pose.ts';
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
const { createFleet, fleetDrop, fleetSet, fleetShips } = await import(
  '../../src/render/ship/fleet.ts'
);
const { buildShips } = await import('../../src/render/ship/build.ts');

const light = new Proxy({}, { get: () => () => vec3(0, 0, 0) }) as Light;
const still = (_p: Vec3, out: [number, number, number] = [0, 0, 0]) => out;
const lookOf = (k: number): Look => ({
  paint: [k, 0, 0],
  sail: [0, k, 0],
  pattern: 'plain',
  emblem: k,
});
const poseAt = (x: number) => {
  const p = poseOut();
  p.position[0] = x;
  p.position[2] = R;
  p.forward[0] = 1;
  p.forward[2] = 0;
  p.up[1] = 0;
  p.up[2] = 1;
  return p;
};

test('the fleet hands back each ship set that is shown and afloat, with its pose, its velocity and its look', () => {
  const fleet = createFleet(light, still, 4, buildShips());
  fleetSet(fleet, 0, poseAt(1), lookOf(1), {
    velocity: [1, 2, 3],
    afloat: true,
  });
  fleetSet(fleet, 1, poseAt(2), lookOf(2), { afloat: false });
  fleetSet(fleet, 2, poseAt(3), lookOf(3));
  fleetSet(fleet, 3, poseAt(4), lookOf(4));
  fleetDrop(fleet, 3);
  assert.deepEqual(
    fleetShips(fleet).map((s) => [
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

test('the fleet keeps its own copy of what it was set: a draw reused after its frame does not move the ship it holds', () => {
  const fleet = createFleet(light, still, 2, buildShips());
  const pose = poseAt(1),
    velocity: [number, number, number] = [1, 2, 3];
  fleetSet(fleet, 0, pose, lookOf(1), { velocity });
  pose.position[0] = 9;
  pose.forward[1] = 9;
  velocity[2] = 9;
  const [held] = fleetShips(fleet);
  assert.deepEqual(
    [[...held.pose.position], [...held.pose.forward], [...held.velocity]],
    [
      [1, 0, R],
      [1, 0, 0],
      [1, 2, 3],
    ]
  );
});
