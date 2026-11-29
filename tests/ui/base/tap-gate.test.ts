import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  GATE,
  gated,
  openGate,
  guarded,
  landed,
} from '../../../src/ui/base/tap-gate.ts';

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

const OPEN = openGate<string | null>();

const press = (pointer: number, name: string | null, at = 0, x = 100) => ({
  type: 'press' as const,
  pointer,
  held: false,
  press: { name, x, y: 100, el: name },
  at,
});
const lift = (
  pointer: number,
  name: string | null,
  o: { at?: number; x?: number; live?: boolean } = {}
) => ({
  type: 'lift' as const,
  pointer,
  at: o.at ?? 10,
  live: o.live ?? true,
  up: { name, x: o.x ?? 100, y: 100, el: name },
});

test('a press then a still lift on the same pointer fires the button pressed, and the gate remembers it', () => {
  const down = gated(OPEN, press(1, 'close'));
  assert.equal(down.outcome.kind, 'down');
  const up = gated(down.state, lift(1, 'close', { at: 30 }));
  assert.deepEqual(up.outcome, {
    kind: 'fired',
    el: 'close',
    press: { name: 'close', x: 100, y: 100, el: 'close' },
  });
  assert.deepEqual(up.state.last, {
    name: 'close',
    x: 100,
    y: 100,
    el: 'close',
    at: 30,
  });
  assert.equal(up.state.downs.size, 0);
});

test('a lift with no press of its own does nothing, and a dragged lift is refused', () => {
  assert.equal(gated(OPEN, lift(2, 'close')).outcome.kind, 'none');
  const down = gated(OPEN, press(1, 'close'));
  const up = gated(down.state, lift(1, 'close', { x: 100 + GATE.slop + 1 }));
  assert.deepEqual(
    [up.outcome.kind, 'verdict' in up.outcome && up.outcome.verdict],
    ['refused', 'dragged']
  );
  assert.equal(up.state.last, null);
});

test('a press while something holds the gate is skipped, and that pointer’s lift and cancel are swallowed once', () => {
  const held = gated(OPEN, { ...press(4, 'next'), held: true });
  assert.equal(held.outcome.kind, 'skipped');
  assert.equal(held.state.downs.size, 0);
  const up = gated(held.state, lift(4, 'next'));
  assert.equal(up.outcome.kind, 'swallowed');
  assert.equal(gated(up.state, lift(4, 'next')).outcome.kind, 'none');
  const cancelled = gated(held.state, { type: 'cancel', pointer: 4 });
  assert.equal(cancelled.outcome.kind, 'swallowed');
});

test('a press on nothing tappable is ignored and a press near a fresh tap on another button is guarded', () => {
  assert.equal(
    gated(OPEN, { ...press(1, null), press: null }).outcome.kind,
    'ignored'
  );
  const fired = gated(
    gated(OPEN, press(1, 'close')).state,
    lift(1, 'close', { at: 1000 })
  ).state;
  const near = gated(fired, press(2, 'settings', 1000 + GATE.guard - 1));
  assert.equal(near.outcome.kind, 'guarded');
  assert.equal(near.state.downs.size, 0);
  const later = gated(fired, press(2, 'settings', 1000 + GATE.guard));
  assert.equal(later.outcome.kind, 'down');
});

test('a cancel drops the press it ends, and a button redrawn under the finger fires the new one', () => {
  const down = gated(OPEN, press(1, 'offer'));
  const cancelled = gated(down.state, { type: 'cancel', pointer: 1 });
  assert.equal(cancelled.outcome.kind, 'cancelled');
  assert.equal(cancelled.state.downs.size, 0);
  const redrawn = gated(down.state, {
    ...lift(1, 'offer', { live: false }),
    up: { name: 'offer', x: 100, y: 100, el: 'new offer' },
  });
  assert.deepEqual(
    [redrawn.outcome.kind, 'el' in redrawn.outcome && redrawn.outcome.el],
    ['fired', 'new offer']
  );
});
