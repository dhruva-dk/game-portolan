import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  resetClock,
  tick,
  timeFrom,
  waiting,
} from '../../../src/ui/base/clock.ts';
import {
  cancel,
  later,
  loop,
  tween,
  wait,
} from '../../../src/ui/base/timers.ts';
import { traced } from '../../../src/ui/base/trace.ts';

test('a named timer fires on the tick that reaches it and says so in the trace', () => {
  resetClock();
  const fired: string[] = [];
  later('test hide', 50, () => fired.push('hid'));
  tick(49);
  assert.deepEqual(fired, []);
  tick(50);
  assert.deepEqual(fired, ['hid']);
  const lines = traced().slice(-2);
  assert.match(lines[0], /\[timer\] set test hide \{"ms":50\}$/);
  assert.match(lines[1], /\[timer\] fire test hide$/);
});

test('a cancelled timer never fires and the trace names who cancelled it', () => {
  resetClock();
  let fired = false;
  const id = later('test fold', 10, () => (fired = true));
  cancel(id, 'a tap');
  tick(100);
  assert.equal(fired, false);
  assert.match(
    traced().at(-1) ?? '',
    /\[timer\] clear test fold \{"by":"a tap"\}$/
  );
  cancel(undefined);
  assert.equal(waiting(), 0);
});

test('a loop runs once a frame until its step says it is done', () => {
  resetClock();
  const at: number[] = [];
  loop((now) => {
    at.push(now);
    return at.length < 3;
  });
  for (const t of [16, 32, 48, 64]) tick(t);
  assert.deepEqual(at, [16, 32, 48]);
  assert.equal(waiting(), 0);
});

test('a stopped loop takes no more frames', () => {
  resetClock();
  let steps = 0;
  const stop = loop(() => {
    steps++;
    return true;
  });
  tick(16);
  stop();
  tick(32);
  assert.equal(steps, 1);
  assert.equal(waiting(), 0);
});

test('a tween steps from the clock time it began to one, and stops there', () => {
  resetClock();
  tick(1000);
  const t: number[] = [];
  tween(100, (k) => t.push(k));
  for (const at of [1025, 1050, 1100, 1150]) tick(at);
  assert.deepEqual(t, [0.25, 0.5, 1]);
});

test('a tween of no length lands on the next frame', () => {
  resetClock();
  const t: number[] = [];
  tween(0, (k) => t.push(k));
  tick(0);
  assert.deepEqual(t, [1]);
});

test('a wait resolves on the tick that reaches its time', async () => {
  resetClock();
  let done = false;
  const waited = wait('test hold', 30).then(() => {
    done = true;
  });
  tick(29);
  await Promise.resolve();
  assert.equal(done, false);
  tick(30);
  await waited;
  assert.equal(done, true);
});

test('a tween begun long after the last tick counts from when it began', () => {
  resetClock();
  let wall = 0;
  timeFrom(() => wall);
  tick(0);
  wall = 2000;
  const seen: number[] = [];
  tween(100, (t) => seen.push(t));
  wall = 2050;
  tick(2050);
  assert.deepEqual(seen, [0.5]);
  resetClock();
});

test('a named wait set long after the last tick counts from when it was set', async () => {
  resetClock();
  let wall = 0;
  timeFrom(() => wall);
  tick(0);
  wall = 5000;
  let done = false;
  const waited = wait('test late hold', 30).then(() => {
    done = true;
  });
  wall = 5029;
  tick(5029);
  await Promise.resolve();
  assert.equal(done, false);
  wall = 5030;
  tick(5030);
  await waited;
  assert.equal(done, true);
  resetClock();
});
