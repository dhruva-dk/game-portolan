import { test } from 'node:test';
import assert from 'node:assert/strict';
import { faceUV } from '../../src/math/sphere.ts';
import {
  CELLS,
  N,
  centerOf,
  columnOf,
  faceOf,
  rowOf,
} from '../../src/planet/cells.ts';

const near = (a: number, b: number, eps: number, what = '') =>
  assert.ok(Math.abs(a - b) <= eps, `${what} ${a} vs ${b}`);

test("a cell's face, column and row are where faceUV puts its center", () => {
  for (let c = 0; c < CELLS; c += 997) {
    const t = faceUV(centerOf(c));
    assert.equal(t.face, faceOf(c));
    near(((t.u + 1) / 2) * N - 0.5, columnOf(c), 1e-9, 'column');
    near(((t.v + 1) / 2) * N - 0.5, rowOf(c), 1e-9, 'row');
  }
});
