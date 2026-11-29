import { test } from 'node:test';
import assert from 'node:assert/strict';
import { held } from '../../src/play/territory-changes.ts';
import type { Sea } from '../../src/render/snapshot.ts';
import type { Vec3 } from '../../src/math/sphere.ts';

const paint = (seq: number, time: number): Sea['changes'][number] => ({
  seq,
  time,
  kind: 'paint',
  ship: 0,
  cells: [seq],
});

function territory(owner = new Int32Array(4)) {
  let changes: Sea['changes'] = [];
  return {
    owner,
    ships: 2,
    changes: () => changes,
    last: () => changes.at(-1)?.seq ?? 0,
    log(c: Sea['changes'][number]) {
      changes = [...changes, c];
    },
  };
}

const colors: Vec3[] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];

test('the sea held: its changes put on by the offset, the same sea while nothing changed, a new one with the change, and anew in a new generation', () => {
  const t = territory();
  t.log(paint(1, 2));
  const first = held(null, t, 3, colors, 10);
  assert.equal(first.sea.generation, 3);
  assert.equal(first.sea.seq, 1);
  assert.deepEqual(
    first.sea.changes.map((c) => c.time),
    [12]
  );
  assert.deepEqual(first.sea.colors, colors.slice(0, 2));
  assert.equal(held(first, t, 3, colors, 10), first);
  t.log(paint(2, 4));
  const next = held(first, t, 3, [], 10);
  assert.notEqual(next, first);
  assert.equal(next.sea.seq, 2);
  assert.deepEqual(
    next.sea.changes.map((c) => c.time),
    [12, 14]
  );
  assert.equal(next.sea.colors, first.sea.colors, 'its colours kept');
  assert.equal(first.sea.seq, 1, 'kept as it was');
  const anew = held(next, t, 4, colors.slice(1), 0);
  assert.equal(anew.sea.generation, 4);
  assert.equal(
    anew.sea.changes,
    t.changes(),
    'no offset, the changes as they are'
  );
  assert.deepEqual(anew.sea.colors, colors.slice(1, 3));
});
