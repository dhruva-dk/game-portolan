import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  coasted,
  pulled,
  flung,
  resting,
  mostOf,
  scrolled,
  unscrolled,
  type ListEvent,
  type ListState,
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

const twenty = Array.from({ length: 20 }, (_, i) => i);

function listed(events: ListEvent<number>[]) {
  return events.reduce<ListState<number>>(
    (s, e) => scrolled(s, e),
    scrolled(unscrolled<number>(200, 40), { type: 'Show', rows: twenty })
  );
}

test('a press that moves less than a tap moves nothing; past it the list follows and wakes its thumb', () => {
  const down = { type: 'Down', id: 1, x: 0, y: 100, stamp: 0 } as const;
  const near = listed([
    down,
    { type: 'Move', id: 1, x: 0, y: 95, stamp: 4, k: 1 },
  ]);
  assert.deepEqual(near.press?.moving, false);
  assert.equal(near.y, 0);
  const s = listed([
    down,
    { type: 'Move', id: 1, x: 0, y: 80, stamp: 8, k: 1 },
    { type: 'Move', id: 1, x: 0, y: 50, stamp: 24, k: 1 },
    { type: 'Move', id: 2, x: 0, y: 0, stamp: 30, k: 1 },
  ]);
  assert.equal(s.y, 30);
  assert.equal(s.thumb, true);
  assert.deepEqual(s.press?.samples, [{ dy: 30, ms: 16 }]);
});

test('a lift after a drag flings the list into frames; a lift without a drag only lingers the thumb', () => {
  const thrown = listed([
    { type: 'Down', id: 1, x: 0, y: 100, stamp: 0 },
    { type: 'Move', id: 1, x: 0, y: 80, stamp: 8, k: 1 },
    { type: 'Move', id: 1, x: 0, y: 50, stamp: 24, k: 1 },
    { type: 'Lift', id: 1, stamp: 30, at: 500 },
  ]);
  assert.equal(thrown.press, null);
  assert.equal(thrown.frames, true);
  assert.equal(thrown.then, 500);
  assert.ok(thrown.v > 0);
  const tapped = listed([
    { type: 'Down', id: 1, x: 0, y: 100, stamp: 0 },
    { type: 'Lift', id: 1, stamp: 30, at: 500 },
  ]);
  assert.equal(tapped.frames, false);
  assert.deepEqual(tapped.waits, {
    'list thumb': 500 + MOTION.list.thumb.linger,
  });
});

test('frames carry a fling to rest, then the thumb lingers and its timer hides it', () => {
  let s = listed([{ type: 'To', index: 19, instant: false, at: 0 }]);
  assert.equal(s.frames, true);
  for (let at = 16; s.frames; at += 16) s = scrolled(s, { type: 'Frame', at });
  assert.equal(s.y, mostOf(s));
  const due = s.waits['list thumb'];
  assert.ok(typeof due === 'number');
  s = scrolled(s, { type: 'Woke', name: 'list thumb', at: due });
  assert.equal(s.thumb, false);
  assert.deepEqual(s.waits, {});
  assert.equal(scrolled(s, { type: 'Frame', at: due + 16 }), s);
});

test('a press stops a glide where it is, fewer rows pull a still list back in bounds, a wheel stays in bounds', () => {
  const caught = listed([
    { type: 'To', index: 15, instant: false, at: 0 },
    { type: 'Down', id: 1, x: 0, y: 0, stamp: 0 },
  ]);
  assert.equal(caught.frames, false);
  assert.equal(caught.tween, null);
  const far = listed([{ type: 'To', index: 19, instant: true, at: 0 }]);
  const fewer = scrolled(far, { type: 'Show', rows: [1, 2, 3] });
  assert.equal(fewer.y, 0);
  const wheeled = listed([{ type: 'Wheel', dy: 1e6, k: 1, at: 0 }]);
  assert.equal(wheeled.y, mostOf(wheeled));
});
