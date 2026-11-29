import { test } from 'node:test';
import assert from 'node:assert/strict';
import { beaten, unbeaten } from '../../../src/ui/base/beats.ts';
import { played, unplayed } from '../../../src/ui/base/sequence.ts';
import { counted, ticked, unticked } from '../../../src/ui/base/count-up.ts';
import { dragging, undragging } from '../../../src/ui/base/touch.ts';

test('beats: each played beat is its own wait under its beat name, rung once when it wakes, all dropped by a stop', () => {
  const s = beaten(unbeaten, {
    type: 'Play',
    list: [
      { beat: 'coin', at: 100 },
      { beat: 'coin', at: 200 },
    ],
    at: 1000,
  });
  assert.deepEqual(s.waits, {
    'at 0': { at: 1100, as: 'beat coin' },
    'at 1': { at: 1200, as: 'beat coin' },
  });
  const rung = beaten(s, { type: 'Woke', name: 'at 0', at: 1100 });
  assert.deepEqual(rung.rang, { beat: 'coin' });
  assert.deepEqual(Object.keys(rung.waits), ['at 1']);
  assert.equal(beaten(rung, { type: 'Woke', name: 'at 0', at: 1101 }), rung);
  const more = beaten(rung, {
    type: 'Play',
    list: [{ beat: 'stamp', at: 0 }],
    at: 1100,
  });
  assert.deepEqual(Object.keys(more.waits), ['at 1', 'at 2']);
  const stopped = beaten(more, { type: 'Stop' });
  assert.deepEqual([stopped.waits, stopped.due], [{}, {}]);
  assert.equal(beaten(stopped, { type: 'Stop' }), stopped);
});

test('a sequence shows each beat, waits its time under its name, runs through beats of no time, and a skip shows the rest at once', () => {
  const ms = [0, 100, 0, 50];
  const go = (s = unplayed) => played(s, { type: 'Go', at: 10 }, 'x', ms);
  const a = go();
  assert.deepEqual(a, { shown: 2, waits: { x: 110 }, ended: null });
  assert.equal(played(a, { type: 'Woke', name: 'y', at: 110 }, 'x', ms), a);
  const b = played(a, { type: 'Woke', name: 'x', at: 110 }, 'x', ms);
  assert.deepEqual(b, { shown: 4, waits: { x: 160 }, ended: null });
  const c = played(b, { type: 'Woke', name: 'x', at: 160 }, 'x', ms);
  assert.deepEqual(c, { shown: 4, waits: {}, ended: 'played' });
  assert.equal(played(c, { type: 'Skip' }, 'x', ms), c);
  assert.deepEqual(played(a, { type: 'Skip' }, 'x', ms), {
    shown: 4,
    waits: {},
    ended: 'skipped',
  });
  assert.deepEqual(played(unplayed, { type: 'Go', at: 0 }, 'x', [0, 0]), {
    shown: 2,
    waits: {},
    ended: 'played',
  });
});

test('a ticker eases each count from its start, settles once all are through, and a finish ends them all', () => {
  const counts = [
    counted('a', 0, 100, 0, 10, String),
    counted('b', 50, 100, 0, 10, String),
  ];
  const run = ticked(unticked, { type: 'Run', counts, at: 1000 });
  assert.deepEqual([run.ks, run.frames], [[-1, -1], true]);
  const mid = ticked(run, { type: 'Frame', at: 1060 });
  assert.deepEqual(
    mid.ks.map((k) => Math.round(k * 10)),
    [6, 1]
  );
  assert.equal(mid.frames, true);
  const end = ticked(mid, { type: 'Frame', at: 1150 });
  assert.deepEqual([end.ks, end.frames, end.settled], [[1, 1], false, 1]);
  assert.equal(ticked(end, { type: 'Frame', at: 1200 }), end);
  const fin = ticked(mid, { type: 'Finish' });
  assert.deepEqual([fin.ks, fin.frames, fin.finished], [[1, 1], false, 1]);
  const none = ticked(unticked, { type: 'Run', counts: [], at: 0 });
  assert.equal(ticked(none, { type: 'Frame', at: 16 }).settled, 1);
});

test('a drag follows only the finger that pressed it, tells each move from the last, and tells how long it was still when lifted', () => {
  const down = dragging(undragging, {
    type: 'Down',
    id: 3,
    x: 10,
    y: 10,
    t: 0,
  });
  assert.deepEqual(down.moved, [0, 0, 0]);
  assert.equal(dragging(down, { type: 'Down', id: 4, x: 0, y: 0, t: 1 }), down);
  assert.equal(dragging(down, { type: 'Move', id: 4, x: 0, y: 0, t: 1 }), down);
  const moved = dragging(down, { type: 'Move', id: 3, x: 15, y: 8, t: 16 });
  assert.deepEqual(moved.moved, [5, -2, 16]);
  const up = dragging(moved, { type: 'Up', id: 3, x: 15, y: 8, t: 100 });
  assert.deepEqual([up.id, up.lifted], [-1, { still: 84 }]);
  assert.equal(dragging(up, { type: 'Up', id: 3, x: 0, y: 0, t: 120 }), up);
});
