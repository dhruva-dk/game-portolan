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
import {
  SIDE,
  claimedOf,
  follow,
  idle,
  ownerOf,
  shareAt,
  work,
} from '../../src/render/water/claimed.ts';
import type { Sea } from '../../src/render/snapshot.ts';
import { random } from '../../src/math/random.ts';
import { halfLoop, match } from './seas.ts';

const TILE = SIDE * SIDE;
const slotOf = (c: number) =>
  faceOf(c) * TILE + (rowOf(c) + 1) * SIDE + columnOf(c) + 1;

test('a loaded sea copies each edge cell into the apron of the face beside it', () => {
  const owner = Uint8Array.from({ length: CELLS }, (_, c) => (c * 7) % 5);
  const claimed = claimedOf();
  follow(claimed, { generation: 1, owner, seq: 0, changes: [], colors: [] });
  for (let i = 0; i < 10_000 && !idle(claimed); i++) work(claimed, i);
  assert.ok(idle(claimed));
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

test("the water's copy, frame by frame to the bit: what each frame sends, its slices, a match painted and closed, frames missed, a half-planet loop and the lobby", () => {
  let h = 0x811c9dc5;
  const word = (n: number) => (h = Math.imul(h ^ (n >>> 0), 0x01000193) >>> 0);
  const f32 = new Float32Array(1),
    u32 = new Uint32Array(f32.buffer);
  const claimed = claimedOf(),
    draw = random(29);
  const frame = (sea: Sea | undefined, time: number) => {
    word(follow(claimed, sea) ? 1 : 0);
    const ranges = work(claimed, time);
    word(claimed.used);
    word(idle(claimed) ? 1 : 0);
    for (const [start, end] of ranges) {
      word(start);
      word(end);
      for (let s = start; s < end; s++) {
        word(claimed.gpuCells[s]);
        f32[0] = claimed.gpuReveal[s];
        word(u32[0]);
      }
    }
  };
  let wait = 0,
    clock = 0,
    last: Sea | undefined;
  match(203, 1, 1500, (sea, time) => {
    last = sea;
    clock = time;
    if (wait-- > 0) return;
    wait = draw() < 0.01 ? 40 : draw() < 0.5 ? 1 : 0;
    frame(sea, time);
  });
  for (let f = 0; f < 200 && !idle(claimed); f++) frame(last, clock + f / 60);
  const { before, after, time } = halfLoop();
  frame({ ...before, generation: 2 }, time);
  frame({ ...after, generation: 2 }, time);
  for (let f = 1; f < 200 && !idle(claimed); f++)
    frame({ ...after, generation: 2 }, time + f / 60);
  frame(undefined, time + 4);
  for (let f = 0; f < 200 && !idle(claimed); f++)
    frame(undefined, time + 4 + f / 60);
  for (let c = 0; c < CELLS; c++) {
    word(ownerOf(claimed, c));
    word(shareAt(claimed, c));
  }
  assert.equal(h.toString(16).padStart(8, '0'), '43aad0a5');
});
