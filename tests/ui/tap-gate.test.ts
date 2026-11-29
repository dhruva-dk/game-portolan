import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GATE, guarded, landed } from '../../src/ui/base/tap-gate.ts';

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

test('a still finger taps the button it went down on, even if that button slid away under it', () => {
  const down = { ...at('card', 100, 100, 'old'), live: true };
  assert.equal(landed(down, at('card', 104, 100, 'old')), 'down');
  assert.equal(landed(down, at(null, 100, 100, null)), 'down');
  assert.equal(landed(down, at('sheet', 100, 100)), 'down');
  assert.equal(landed(down, at('card', 100 + GATE.slop + 1, 100)), 'dragged');
});

test('a button redrawn under a still finger taps when the new one has its name', () => {
  const down = { ...at('offer', 100, 100, 'old'), live: false };
  assert.equal(landed(down, at('offer', 104, 100, 'new')), 'redrawn');
  assert.equal(landed(down, at('accept', 100, 100)), 'moved off');
  assert.equal(landed(down, at(null, 100, 100, null)), 'moved off');
});
