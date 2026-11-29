import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  coasted,
  pulled,
  flung,
  resting,
  type Scroll,
} from '../../../src/ui/widgets/scroll.ts';
import { MOTION } from '../../../src/ui/base/tokens.ts';

const FRAME = 16;
const MOST = 1000;
const H = 400;

function run(start: Scroll, most = MOST, frames = 2000) {
  const seen: Scroll[] = [start];
  let s = start;
  for (let i = 1; i <= frames && !resting(s, most); i++) {
    s = coasted(s, i * FRAME, FRAME, most);
    seen.push(s);
  }
  return seen;
}

test('a fling glides on, slowing every frame, and comes to rest inside the list', () => {
  const seen = run({ y: 100, v: 1, tween: null });
  const end = seen.at(-1);
  assert.ok(end && resting(end, MOST));
  assert.equal(end.v, 0);
  for (let i = 1; i < seen.length; i++) {
    assert.ok(seen[i].y >= seen[i - 1].y);
    assert.ok(Math.abs(seen[i].v) <= Math.abs(seen[i - 1].v));
  }
  assert.ok(end.y > 400 && end.y < MOST);
});

test('held past an end, the list springs back and stops exactly at the end', () => {
  for (const [y, end] of [
    [-50, 0],
    [MOST + 80, MOST],
  ]) {
    const seen = run({ y, v: 0, tween: null });
    const last = seen.at(-1);
    assert.equal(last?.y, end);
    for (let i = 1; i < seen.length; i++)
      assert.ok(Math.abs(seen[i].y - end) <= Math.abs(seen[i - 1].y - end));
  }
});

test('a fling over the end is braked past it, then settles back onto it', () => {
  const seen = run({ y: MOST - 10, v: 2, tween: null });
  assert.ok(Math.max(...seen.map((s) => s.y)) > MOST);
  assert.equal(seen.at(-1)?.y, MOST);
});

test('a tween eases to its target in its own time and then ends', () => {
  const ms = MOTION.list.to.ms;
  const start: Scroll = { y: 0, v: 0, tween: { from: 0, to: 300, at: 0 } };
  const half = coasted(start, ms / 2, FRAME, MOST);
  assert.ok(half.y > 150 && half.y < 300);
  assert.notEqual(half.tween, null);
  const done = coasted(half, ms, FRAME, MOST);
  assert.equal(done.y, 300);
  assert.equal(done.tween, null);
  assert.ok(resting(done, MOST));
});

test('a long gap between frames counts as one short frame', () => {
  const s: Scroll = { y: 100, v: 1, tween: null };
  assert.deepEqual(coasted(s, 1000, 1000, MOST), coasted(s, 48, 48, MOST));
});

test('a list moving or out of bounds is not resting', () => {
  assert.equal(resting({ y: 10, v: 0.5, tween: null }, MOST), false);
  assert.equal(resting({ y: -1, v: 0, tween: null }, MOST), false);
  assert.equal(resting({ y: MOST + 1, v: 0, tween: null }, MOST), false);
  assert.equal(
    resting({ y: 0, v: 0, tween: { from: 0, to: 1, at: 0 } }, MOST),
    false
  );
  assert.equal(resting({ y: MOST, v: 0, tween: null }, MOST), true);
});

test('dragged past an end, the list follows less and less, never as far as the finger', () => {
  let last = 0;
  for (const over of [10, 50, 200, 1000, 10000]) {
    const top = pulled(-over, MOST, H),
      bottom = pulled(MOST + over, MOST, H);
    assert.ok(top < 0 && top > -over && top > -H);
    assert.ok(Math.abs(top) > last);
    assert.ok(Math.abs(bottom - MOST + top) < 1e-9);
    last = Math.abs(top);
  }
  assert.equal(pulled(300, MOST, H), 300);
});

test('let go, the list keeps the speed of the last few moves, unless the finger paused', () => {
  const samples = [
    { dy: 10, ms: 10 },
    { dy: 20, ms: 10 },
  ];
  assert.equal(flung(samples, 5), 30 / 20);
  assert.equal(flung(samples, MOTION.list.sampled * 16 + 1), 0);
  assert.equal(flung([], 0), 0);
});
