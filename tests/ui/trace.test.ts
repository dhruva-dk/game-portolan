import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  TRACE,
  compact,
  edge,
  later,
  nameOf,
  trace,
  traced,
} from '../../src/ui/base/trace.ts';

const last = () => traced().at(-1) ?? '';

test('a trace line carries the time, the frame, the channel, the event and its data', () => {
  trace('nav', 'open team → team', { open: null });
  assert.match(last(), /^\+\d+ f\d+ \[nav\] open team → team \{"open":null\}$/);
});

test('data is written compactly, fractions to one place', () => {
  assert.equal(compact({ x: 1.2345, n: 3, s: 'a' }), '{"x":1.2,"n":3,"s":"a"}');
  assert.equal(compact(undefined), 'undefined');
});

test('the ring keeps only the most recent lines', () => {
  for (let i = 0; i < TRACE.most + 10; i++) trace('t', `line ${i}`);
  assert.equal(traced().length, TRACE.most);
  assert.match(last(), /line \d+$/);
});

test('an edge is logged when its value changes, not every time it is read', () => {
  trace('t', 'mark');
  edge('test.steering', false);
  edge('test.steering', false);
  edge('test.steering', true);
  const [mark, first, second] = traced().slice(-3);
  assert.match(mark, /\[t\] mark$/);
  assert.match(first, /\[edge\] test\.steering - → false$/);
  assert.match(second, /\[edge\] test\.steering false → true$/);
});

test('without a DOM a target is named plainly', () => {
  assert.equal(nameOf(null), 'none');
  assert.equal(typeof later, 'function');
});
