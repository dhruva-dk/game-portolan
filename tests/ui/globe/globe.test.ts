import { page } from '../base/installed.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  globed,
  inked,
  unglobed,
  type GlobeState,
} from '../../../src/ui/globe/globe.ts';
import { ringOf, ringed } from '../../../src/ui/globe/storm-rings.ts';
import { R } from '../../../src/math/sphere.ts';

const shown = {
  at: [0, 0, 1],
  heading: 0,
  afloat: 6,
  storm: 90,
  closing: false,
  eye: { center: [0, 0, 1], radius: R },
  next: { center: [0, 1, 0], radius: R / 2 },
} as unknown as GlobeState;

test('the globe value is shown with a layout, takes one picture while shown, is laid again only while shown, and closes once', () => {
  const picture = page.document.createElement(
    'canvas'
  ) as unknown as HTMLCanvasElement;
  const start = unglobed();
  assert.equal(globed(start, { type: 'Held', picture }), start);
  assert.equal(globed(start, { type: 'Update', shown }), start);
  assert.equal(globed(start, { type: 'Close' }), start);
  const layout = { ...start.layout, w: 400 };
  assert.equal(globed(start, { type: 'Laid', layout }), start);
  const open = globed(start, { type: 'Show', shown, layout });
  assert.deepEqual(
    [open.shown, open.picture, open.layout],
    [shown, null, layout]
  );
  const held = globed(open, { type: 'Held', picture });
  assert.equal(held.picture, picture);
  assert.equal(globed(held, { type: 'Held', picture }), held);
  const closed = globed(held, { type: 'Close' });
  assert.deepEqual([closed.shown, closed.picture], [null, null]);
  assert.equal(globed(closed, { type: 'Close' }), closed);
});

test('a frame keeps the same globe value while the rings it inks are already kept, and the ring kept is the ring a fresh one would be', () => {
  const open = globed(unglobed(), {
    type: 'Show',
    shown,
    layout: unglobed().layout,
  });
  const cap = {
    center: [0, 0.6, 0.8] as [number, number, number],
    radius: 1,
    closing: false,
  };
  const once = globed(open, { type: 'Inked', storms: inked(cap, shown) });
  assert.equal(once.rings.length, 2);
  assert.equal(
    globed(once, { type: 'Inked', storms: inked(cap, shown) }),
    once
  );
  assert.deepEqual(
    ringOf(once.rings, cap.center, R),
    ringOf([], cap.center, R)
  );
  const wide = { ...cap, radius: Math.PI };
  assert.deepEqual(inked(wide, { ...shown, next: null }), []);
});

test('the rings kept are the last few asked for, oldest dropped first', () => {
  const storm = (z: number) => ({
    center: [0, 0, z] as [number, number, number],
    radius: 1,
  });
  const kept = [1, 2, 3, 4, 5].reduce(
    (rings, z) => ringed(rings, 3, [storm(z)], 8),
    ringed([], 3, [], 8)
  );
  assert.deepEqual(
    kept.map((k) => k.center[2]),
    [3, 4, 5]
  );
  assert.equal(ringed(kept, 3, [storm(4), storm(5)], 8), kept);
});
