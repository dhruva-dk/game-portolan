import { test } from 'node:test';
import assert from 'node:assert/strict';
import { project } from '../../../src/ui/globe/sight.ts';
import { R, cross, normalize, scale } from '../../../src/math/sphere.ts';

const c = normalize([0.4, 0.5, 0.77]),
  right = normalize(cross(scale(c, -1), [0, 1, 0]));
const SIGHT = {
  at: scale(c, 3 * R),
  c,
  right,
  up: cross(right, scale(c, -1)),
  f: 812.5,
  cx: 400,
  cy: 300,
  d: 3,
};

test('a point on the globe lands where the sight sees it, to the bit, however often the one seen is reused', () => {
  const seen = { x: 0, y: 0, facing: 0 };
  const at = (q: [number, number, number]) => ({ ...project(SIGHT, q, seen) });
  assert.deepEqual(at([0.41, 0.52, 0.75]), {
    x: 407.3453064837873,
    y: 290.3023398355798,
    facing: 1.9986539752576644,
  });
  assert.deepEqual(at([-0.2, 0.9, 0.1]), {
    x: 322.2261879997166,
    y: 28.141468938218964,
    facing: 0.4439452837471125,
  });
  assert.deepEqual(at([0.4, 0.5, 0.77]), {
    x: 400,
    y: 300.00000000000006,
    facing: 1.9999999999999991,
  });
});
