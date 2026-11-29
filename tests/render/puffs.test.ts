import { test } from 'node:test';
import assert from 'node:assert/strict';
import { float, vec3 } from 'three/tsl';
import { createPuffs } from '../../src/render/gunfire/puffs.ts';
import type { Light } from '../../src/render/sky/light.ts';
import { KINDS } from '../../src/sim/gun-kinds.ts';
import { normalize, type Vec3 } from '../../src/math/sphere.ts';

const flat: Light = {
  toon: () => vec3(1),
  polished: () => vec3(1),
  leaf: () => vec3(1),
  band: () => float(1),
  sides: () => ({ front: float(1), back: float(1) }),
  level: () => vec3(1),
};

function laid(each: (p: ReturnType<typeof createPuffs>) => void): string {
  const puffs = createPuffs(flat, float(0));
  each(puffs);
  puffs.draw(10, [], 0);
  const bytes = new Uint8Array(
    puffs.mesh.geometry.getAttribute('puffAt').array.buffer
  );
  let h = 0x811c9dc5;
  for (const b of bytes) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  return `${puffs.mesh.geometry.instanceCount} ${h.toString(16)}`;
}

const at: Vec3 = normalize([0.3, 0.8, -0.5]),
  dir: Vec3 = normalize([0.6, -0.2, 0.7]);

test('what each gun lays when it fires, to the bit', () => {
  assert.equal(
    laid((p) => KINDS.forEach((g, i) => p.shot(i, at, dir, g))),
    '62 8d7e189e'
  );
});

test('what a ball lays where it falls, on water and on land, for each gun', () => {
  assert.equal(
    laid((p) =>
      KINDS.forEach((g, i) => {
        p.splash(i, at, false, g);
        p.splash(i, at, true, g);
      })
    ),
    '317 738d75f7'
  );
});

test('what a strike lays, for a ram, a shield, a broken shield and a hull, and what a sinking lays', () => {
  assert.equal(
    laid((p) => {
      p.strike(0, at, true, false, false);
      p.strike(1, at, false, true, false);
      p.strike(2, at, false, false, true);
      p.strike(3, at, false, false, false);
      p.sink(4, at);
    }),
    '220 d2a92ca4'
  );
});
