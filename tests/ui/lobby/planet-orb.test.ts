import { page } from '../base/installed.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fingerprint, pointer, tree } from '../base/dom.ts';
import { pinsFor, run } from '../base/drive.ts';
import { now } from '../../../src/ui/base/clock.ts';
import { createOrb, orbed, unorbed } from '../../../src/ui/lobby/planet-orb.ts';
import type { Chart } from '../../../src/play/chart.ts';

const pin = pinsFor(import.meta.url);

const chartAt = (name: string, start: [number, number, number]): Chart => ({
  name,
  points: Float32Array.from([1, 0, 0, 0.9, 0.3, 0.3, 0.7, 0.5, 0.5]),
  runs: Uint32Array.from([0, 3]),
  land: Float32Array.from(
    Array.from({ length: 90 }, (_, i) => Math.cos(i * 0.37) * 0.9)
  ),
  start,
});

test('an orb is placed, waits, shows a chart turned to its start, spins under a drag, coasts to rest, keeps its turn for the same chart and turns again for a new one', async () => {
  const orb = createOrb();
  page.document.body.append(orb.el as unknown as never);
  const el = orb.el as unknown as {
    toDataURL(): string;
    style: { opacity: string };
  };
  const log: string[] = [];
  const at = (label: string) =>
    log.push(
      `${label} | ${fingerprint(tree(orb.el as unknown as never))} | ink ${fingerprint(el.toDataURL())} | opacity ${el.style.opacity}`
    );
  const down = (x: number, y: number) => ({
    pointerId: 7,
    clientX: x,
    clientY: y,
    timeStamp: now(),
  });
  at('made');
  orb.show(null, true);
  at('waiting unplaced');
  orb.place(10, 20, 80);
  at('placed');
  orb.place(10, 20, 64, true);
  at('placed scaled');
  const one = chartAt('one', [0.6, 0.6, 0.53]);
  orb.show(one, false);
  at('shown');
  orb.show(one, false);
  at('same chart');
  orb.show(chartAt('two', [0, 1, 0]), true);
  at('waiting again');
  pointer(orb.el as unknown as never, 'pointerdown', down(40, 40));
  await run(16);
  pointer(orb.el as unknown as never, 'pointermove', down(52, 44));
  await run(16);
  at('dragging');
  pointer(orb.el as unknown as never, 'pointermove', down(70, 30));
  await run(16);
  at('dragged');
  orb.show(chartAt('three', [0, 0, 1]), false);
  at('new chart while held');
  pointer(orb.el as unknown as never, 'pointerup', down(70, 30));
  await run(100);
  at('coasting');
  await run(3000);
  at('rested');
  pointer(orb.el as unknown as never, 'pointerdown', down(30, 30));
  await run(16);
  pointer(orb.el as unknown as never, 'pointermove', down(40, 30));
  await run(200);
  pointer(orb.el as unknown as never, 'pointerup', down(40, 30));
  await run(100);
  at('slow lift');
  orb.show(one, false);
  at('back to one');
  orb.el.remove();
  pin('orb', log);
});

test('an orb is placed in pixels, draws a chart turned to its start unless held or waiting, spins on frames from the first move, coasts to rest and stops dead on a slow lift', () => {
  const placed = orbed(unorbed, {
    type: 'Place',
    left: 1,
    top: 2,
    across: 50,
    scaled: true,
    k: 1.5,
    dpr: 3,
  });
  assert.deepEqual(
    [placed.size, placed.unit, placed.placed?.pixels, placed.draws],
    [50, 1, 150, 1]
  );
  const one = chartAt('one', [0, 1, 0]);
  const waiting = orbed(placed, { type: 'Show', chart: one, waiting: true });
  assert.deepEqual([waiting.chart, waiting.draws, waiting.shows], [null, 1, 1]);
  const shown = orbed(placed, { type: 'Show', chart: one, waiting: false });
  assert.deepEqual([shown.chart, shown.draws, shown.spin.lat], [one, 2, 1.2]);
  assert.equal(
    orbed(shown, { type: 'Show', chart: one, waiting: false }).draws,
    2
  );
  const moved = orbed(shown, { type: 'Move', dx: 10, dy: 0, ms: 16, at: 500 });
  assert.deepEqual([moved.held, moved.frames, moved.last], [true, true, 500]);
  const twice = orbed(moved, { type: 'Move', dx: 5, dy: 0, ms: 16, at: 516 });
  assert.equal(twice.last, 500);
  const held = orbed(twice, { type: 'Frame', at: 532 });
  assert.deepEqual([held.spin, held.frames, held.draws], [twice.spin, true, 3]);
  const kept = orbed(held, {
    type: 'Show',
    chart: chartAt('two', [1, 0, 0]),
    waiting: false,
  });
  assert.equal(kept.spin, held.spin);
  const flung = orbed(kept, { type: 'Lift', still: 0, at: 540 });
  const coasting = orbed(flung, { type: 'Frame', at: 600 });
  assert.ok(coasting.spin.vLon !== 0 && coasting.frames);
  const rested = Array.from({ length: 400 }, (_, i) => 616 + i * 16).reduce(
    (s, at) => orbed(s, { type: 'Frame', at }),
    coasting
  );
  assert.equal(rested.frames, false);
  const dead = orbed(kept, { type: 'Lift', still: 200, at: 540 });
  assert.deepEqual([dead.spin.vLat, dead.spin.vLon, dead.held], [0, 0, false]);
});
