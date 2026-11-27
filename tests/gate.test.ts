import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GATE, guarded, landed } from '../src/ui/base/gate.ts';

const at = (name: string | null, x = 100, y = 100, el: unknown = name) => ({
  name,
  x,
  y,
  el,
});

test('a tap where another button was just tapped is guarded only when the button there changed', () => {
  const x = { ...at('close'), at: 1000 };
  assert.equal(guarded(x, at('settings'), 1000 + GATE.guard - 1), true);
  assert.equal(guarded(x, at('settings'), 1000 + GATE.guard), false);
  assert.equal(guarded(x, at('close'), 1001), false);
  assert.equal(guarded(x, at('team', 100 + GATE.spot + 1), 1001), false);
  assert.equal(guarded(null, at('settings'), 1001), false);
});

test('buttons without a name are told apart by the element itself', () => {
  const page = {},
    other = {};
  const fired = { ...at(null, 100, 100, page), at: 0 };
  assert.equal(guarded(fired, at(null, 100, 100, page), 10), false);
  assert.equal(guarded(fired, at(null, 100, 100, other), 10), true);
});

test('a tap lands on the button it went down on, or on a button redrawn with its name', () => {
  const down = at('offer', 100, 100, 'old');
  assert.equal(landed(down, at('offer', 104, 100, 'old')), 'fire');
  assert.equal(landed(down, at('offer', 104, 100, 'new')), 'fire');
  assert.equal(landed(down, at('accept', 100, 100)), 'moved off');
  assert.equal(landed(down, null), 'moved off');
  assert.equal(landed(down, at('offer', 100 + GATE.slop + 1, 100)), 'dragged');
});
