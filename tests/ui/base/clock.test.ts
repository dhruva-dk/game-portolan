import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  STOPPED,
  advanced,
  after,
  drop,
  dropped,
  frame,
  nextFrame,
  now,
  resetClock,
  scheduled,
  tick,
  timeFrom,
  waiting,
} from '../../../src/ui/base/clock.ts';

const noop = () => undefined;

test('a timer is due once the clock reaches its time, never before', () => {
  const { state, id } = scheduled(STOPPED, 100, noop);
  assert.equal(advanced(state, 99).due.length, 0);
  const reached = advanced(state, 100);
  assert.deepEqual(
    reached.due.map((t) => t.id),
    [id]
  );
  assert.equal(reached.state.timers.length, 0);
});

test('timers due in one tick come in the order of their times, then of their setting', () => {
  let state = STOPPED;
  const ids: number[] = [];
  for (const ms of [50, 10, 50, 0]) {
    const next = scheduled(state, ms, noop);
    state = next.state;
    ids.push(next.id);
  }
  assert.deepEqual(
    advanced(state, 60).due.map((t) => t.id),
    [ids[3], ids[1], ids[0], ids[2]]
  );
});

test('a frame callback is due on the very next tick, whatever its time', () => {
  const { state, id } = scheduled(STOPPED, null, noop);
  assert.deepEqual(
    advanced(state, 0).due.map((t) => t.id),
    [id]
  );
});

test('the clock never runs backward, and counts its ticks', () => {
  const on = advanced(advanced(STOPPED, 500).state, 400).state;
  assert.equal(on.now, 500);
  assert.equal(on.frame, 2);
});

test('a dropped timer is gone; dropping an unknown one changes nothing', () => {
  const { state, id } = scheduled(STOPPED, 10, noop);
  assert.equal(dropped(state, id).timers.length, 0);
  assert.equal(dropped(state, id + 1), state);
});

test('the one clock fires what is due on a tick and nothing twice', () => {
  resetClock();
  const fired: string[] = [];
  tick(1000);
  after(100, () => fired.push('late'));
  after(20, () => fired.push('soon'));
  nextFrame((at) => fired.push(`frame ${at}`));
  assert.equal(waiting(), 3);
  tick(1016);
  assert.deepEqual(fired, ['frame 1016']);
  tick(1032);
  assert.deepEqual(fired, ['frame 1016', 'soon']);
  tick(2000);
  tick(3000);
  assert.deepEqual(fired, ['frame 1016', 'soon', 'late']);
  assert.equal(now(), 3000);
  assert.equal(frame(), 5);
  assert.equal(waiting(), 0);
});

test('what a firing timer sets waits for the next tick, even at no delay', () => {
  resetClock();
  const fired: string[] = [];
  after(0, () => {
    fired.push('first');
    after(0, () => fired.push('second'));
  });
  tick(10);
  assert.deepEqual(fired, ['first']);
  tick(10);
  assert.deepEqual(fired, ['first', 'second']);
});

test('a timer dropped by one firing before it in the same tick does not fire', () => {
  resetClock();
  const fired: string[] = [];
  let second = 0;
  after(5, () => {
    fired.push('first');
    assert.equal(drop(second), true);
  });
  second = after(6, () => fired.push('second'));
  tick(10);
  tick(20);
  assert.deepEqual(fired, ['first']);
  assert.equal(drop(second), false);
  assert.equal(drop(undefined), false);
});

test('a timer counts from the time it is set from, not from the last tick', () => {
  const { state } = scheduled(advanced(STOPPED, 1000).state, 100, noop, 3000);
  assert.equal(advanced(state, 3099).due.length, 0);
  assert.equal(advanced(state, 3100).due.length, 1);
});

test('a wait set long after the last tick counts from when it was set', () => {
  resetClock();
  let wall = 1000;
  timeFrom(() => wall);
  tick(1000);
  wall = 3000;
  assert.equal(now(), 3000);
  const fired: string[] = [];
  after(400, () => fired.push('looked'));
  wall = 3200;
  tick(3200);
  assert.deepEqual(fired, []);
  wall = 3400;
  tick(3400);
  assert.deepEqual(fired, ['looked']);
  resetClock();
});

test('between ticks the clock reads its source, never earlier than the last tick, and without one it reads the last tick', () => {
  resetClock();
  let wall = 500;
  timeFrom(() => wall);
  tick(800);
  assert.equal(now(), 800);
  wall = 900;
  assert.equal(now(), 900);
  resetClock();
  tick(800);
  assert.equal(now(), 800);
});
