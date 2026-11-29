import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resetClock, tick, timeFrom } from '../../../src/ui/base/clock.ts';
import { hold, type Clocked, type Waits } from '../../../src/ui/base/hold.ts';
import { traced } from '../../../src/ui/base/trace.ts';

type S = { n: number; waits: Waits; frames: boolean; seen: string[] };
type E =
  | { type: 'Add' }
  | { type: 'Wait'; name: string; at: number; as?: string }
  | { type: 'Drop'; name: string }
  | { type: 'Run'; on: boolean }
  | { type: 'Twice' };

const start: S = { n: 0, waits: {}, frames: false, seen: [] };

function reduce(s: S, e: E | Clocked): S {
  switch (e.type) {
    case 'Add':
      return { ...s, n: s.n + 1 };
    case 'Wait':
      return {
        ...s,
        waits: {
          ...s.waits,
          [e.name]: e.as === undefined ? e.at : { at: e.at, as: e.as },
        },
      };
    case 'Drop': {
      const { [e.name]: _, ...rest } = s.waits;
      void _;
      return { ...s, waits: rest };
    }
    case 'Run':
      return s.frames === e.on ? s : { ...s, frames: e.on };
    case 'Twice':
      return s;
    case 'Woke': {
      const { [e.name]: _, ...rest } = s.waits;
      void _;
      return { ...s, waits: rest, seen: [...s.seen, `woke ${e.name} ${e.at}`] };
    }
    case 'Frame':
      return { ...s, seen: [...s.seen, `frame ${e.at}`] };
  }
}

const clocked = () => {
  resetClock();
  const t = { now: 0 };
  timeFrom(() => t.now);
  return (at: number) => {
    t.now = at;
    tick(at);
  };
};

test('a held value moves only by its reducer and is drawn once per change, never when the reducer hands back the same value', () => {
  clocked();
  const drawn: [number, number][] = [];
  const h = hold<S, E>(start, reduce, (a, b) => drawn.push([a.n, b.n]));
  h.send({ type: 'Add' });
  h.send({ type: 'Twice' });
  h.send({ type: 'Add' });
  assert.equal(h.state.n, 2);
  assert.deepEqual(drawn, [
    [0, 1],
    [1, 2],
  ]);
});

test('an event sent while drawing waits until the draw ends, then is reduced in order', () => {
  clocked();
  const order: string[] = [];
  const h: { send(e: E): void } = hold<S, E>(start, reduce, (a, b) => {
    order.push(`draw ${a.n}->${b.n}`);
    if (b.n === 1) h.send({ type: 'Add' });
    order.push(`drawn ${b.n}`);
  });
  h.send({ type: 'Add' });
  assert.deepEqual(order, ['draw 0->1', 'drawn 1', 'draw 1->2', 'drawn 2']);
});

test('a wait in the value is a named timer due at its time, a moved wait is cleared and set again, a dropped one is cleared, and its firing is a Woke event', () => {
  const at = clocked();
  const h = hold<S, E>(start, reduce, () => undefined);
  h.send({ type: 'Wait', name: 'test rest', at: 100 });
  h.send({ type: 'Wait', name: 'test fold', at: 50 });
  h.send({ type: 'Wait', name: 'test rest', at: 120 });
  h.send({ type: 'Drop', name: 'test fold' });
  at(119);
  assert.deepEqual(h.state.seen, []);
  at(130);
  assert.deepEqual(h.state.seen, ['woke test rest 130']);
  assert.deepEqual(h.state.waits, {});
  const lines = traced()
    .slice(-6)
    .map((l) => l.replace(/^\+\d+ f\d+ /, ''));
  assert.deepEqual(lines, [
    '[timer] set test rest {"ms":100}',
    '[timer] set test fold {"ms":50}',
    '[timer] clear test rest',
    '[timer] set test rest {"ms":120}',
    '[timer] clear test fold',
    '[timer] fire test rest',
  ]);
});

test('waits kept apart by their keys may share one timer name: each is set, cleared and woken by its key', () => {
  const at = clocked();
  const h = hold<S, E>(start, reduce, () => undefined);
  h.send({ type: 'Wait', name: 'a', at: 10, as: 'test beat' });
  h.send({ type: 'Wait', name: 'b', at: 20, as: 'test beat' });
  h.send({ type: 'Wait', name: 'c', at: 30, as: 'test beat' });
  h.send({ type: 'Drop', name: 'b' });
  h.send({ type: 'Wait', name: 'c', at: 30, as: 'test beat' });
  at(25);
  assert.deepEqual(h.state.seen, ['woke a 25']);
  at(40);
  assert.deepEqual(h.state.seen, ['woke a 25', 'woke c 40']);
  const lines = traced()
    .slice(-6)
    .map((l) => l.replace(/^\+\d+ f\d+ /, ''));
  assert.deepEqual(lines, [
    '[timer] set test beat {"ms":10}',
    '[timer] set test beat {"ms":20}',
    '[timer] set test beat {"ms":30}',
    '[timer] clear test beat',
    '[timer] fire test beat',
    '[timer] fire test beat',
  ]);
});

test('a value that asks for frames gets a Frame event each frame until it stops asking', () => {
  const at = clocked();
  const h = hold<S, E>(start, reduce, () => undefined);
  h.send({ type: 'Run', on: true });
  at(16);
  at(32);
  h.send({ type: 'Run', on: false });
  at(48);
  h.send({ type: 'Run', on: true });
  h.send({ type: 'Run', on: false });
  h.send({ type: 'Run', on: true });
  at(64);
  assert.deepEqual(h.state.seen, ['frame 16', 'frame 32', 'frame 64']);
});

test('a sense turns each clock event into the view event it stands for, reading the value as it is then', () => {
  const at = clocked();
  const h = hold<S, E>(
    start,
    reduce,
    () => undefined,
    (e, s) => (e.type === 'Frame' && s.n === 0 ? { type: 'Add' } : e)
  );
  h.send({ type: 'Run', on: true });
  at(16);
  at(32);
  h.send({ type: 'Wait', name: 'w', at: 40 });
  at(40);
  assert.deepEqual(
    [h.state.n, h.state.seen],
    [1, ['frame 32', 'frame 40', 'woke w 40']]
  );
  h.send({ type: 'Run', on: false });
});
