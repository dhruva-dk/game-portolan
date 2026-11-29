import '../ui/base/installed.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pinsFor, run } from '../ui/base/drive.ts';
import { lookAt, painted, painter, unpainted } from '../../src/app/repaint.ts';
import { MOTION } from '../../src/ui/base/tokens.ts';
import type { Look } from '../../src/render/snapshot.ts';

const pin = pinsFor(import.meta.url);

const PLAIN: Look = {
  paint: [0.9, 0.9, 0.9],
  sail: [0.95, 0.95, 0.9],
  pattern: 'plain',
  emblem: 0,
};
const RED: Look = {
  paint: [0.8, 0.1, 0.1],
  sail: [0.9, 0.8, 0.7],
  pattern: 'band',
  emblem: 3,
};
const BLUE: Look = {
  paint: [0.1, 0.2, 0.8],
  sail: [0.7, 0.8, 0.9],
  pattern: 'stripes',
  emblem: 3,
};

const shown = (l: Look) =>
  [
    ...l.paint.map((n) => n.toFixed(4)),
    ...l.sail.map((n) => n.toFixed(4)),
    l.pattern,
    l.emblem,
    l.ink?.toFixed(4) ?? '-',
  ].join(' ');

test('a repaint tweens the hull and sails to a new look through paper, ignores the look it is already going to unless asked again, and turns mid-way from where it stands', async () => {
  const painted: string[] = [];
  const log: string[] = [];
  const repaint = painter((l) => painted.push(shown(l)), PLAIN);
  const at = (label: string) => {
    log.push(`${label}: ${painted.length} | ${painted.join(' / ')}`);
    painted.length = 0;
  };
  repaint(PLAIN);
  await run(100);
  at('same as first');
  repaint(RED);
  await run(200);
  at('red part way');
  repaint(RED);
  await run(100);
  at('red again ignored');
  repaint(BLUE);
  await run(1000);
  at('blue from mid-way');
  repaint(BLUE, true);
  await run(1000);
  at('blue asked again');
  repaint(PLAIN);
  repaint(RED);
  await run(1000);
  at('two at once');
  pin('repaint', log);
});

test('a paint starts a tween from what is shown, the same look is not asked twice unless again, frames move what is shown and stop at the look', () => {
  const start = unpainted(PLAIN);
  assert.equal(
    painted(start, { type: 'Paint', look: PLAIN, again: false, at: 0 }),
    start
  );
  const red = painted(start, {
    type: 'Paint',
    look: RED,
    again: false,
    at: 100,
  });
  assert.deepEqual(
    [red.to, red.tween, red.frames],
    [RED, { from: PLAIN, sails: 0.5, start: 100 }, true]
  );
  const mid = painted(red, { type: 'Frame', at: 100 + MOTION.repaint.ms / 2 });
  assert.deepEqual(mid.shown, lookAt(PLAIN, RED, 0.5, 0.5));
  assert.equal(mid.frames, true);
  assert.equal(
    painted(mid, { type: 'Paint', look: RED, again: false, at: 500 }),
    mid
  );
  const again = painted(mid, {
    type: 'Paint',
    look: RED,
    again: true,
    at: 500,
  });
  assert.deepEqual(again.tween, { from: mid.shown, sails: 0, start: 500 });
  const done = painted(again, { type: 'Frame', at: 500 + MOTION.repaint.ms });
  assert.deepEqual([done.tween, done.frames], [null, false]);
  assert.deepEqual(done.shown, lookAt(mid.shown, RED, 0, 1));
  assert.deepEqual(
    [done.shown.pattern, done.shown.emblem, done.shown.sail],
    [RED.pattern, RED.emblem, RED.sail]
  );
  assert.equal(painted(done, { type: 'Frame', at: 9999 }), done);
});
