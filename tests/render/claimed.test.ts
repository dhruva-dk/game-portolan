import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CELLS,
  N,
  columnOf,
  faceOf,
  rowOf,
  wrapped,
} from '../../src/planet/cells.ts';
import { SIDE, createClaimed } from '../../src/render/water/claimed.ts';

const TILE = SIDE * SIDE;
const slotOf = (c: number) =>
  faceOf(c) * TILE + (rowOf(c) + 1) * SIDE + columnOf(c) + 1;

test('a loaded sea copies each edge cell into the apron of the face beside it', () => {
  const owner = Uint8Array.from({ length: CELLS }, (_, c) => (c * 7) % 5);
  const claimed = createClaimed();
  claimed.follow({ generation: 1, owner, seq: 0, changes: [], colors: [] });
  for (let i = 0; i < 10_000 && !claimed.idle(); i++) claimed.work(i);
  assert.ok(claimed.idle());
  let checked = 0;
  for (let f = 0; f < 6; f++)
    for (let k = -1; k <= N; k++)
      for (const [i, j] of [
        [k, -1],
        [k, N],
        [-1, k],
        [N, k],
      ] as const) {
        const c = wrapped(f, i, j),
          slot = f * TILE + (j + 1) * SIDE + i + 1;
        assert.equal(claimed.gpuCells[slot], claimed.gpuCells[slotOf(c)]);
        checked++;
      }
  assert.equal(checked, 6 * (N + 2) * 4);
  assert.ok(new Set(claimed.gpuCells).size > 1);
});
