import '../ui/base/installed.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { unlobbied, lobbied } from '../../src/app/lobby-scene.ts';
import type { Chart, PlanetMarks } from '../../src/play/chart.ts';

test('the lobby keeps its chart and marks as they arrive, goes aloft and comes down, and is built, uncovered and left once each', () => {
  const start = unlobbied(false);
  assert.deepEqual(start, {
    gone: false,
    chart: null,
    marks: null,
    aloft: false,
    built: false,
    uncovered: false,
  });
  assert.equal(unlobbied(true).uncovered, true);
  const chart = {} as Chart,
    marks = {} as PlanetMarks;
  const charted = lobbied(start, { type: 'Charted', chart });
  assert.equal(charted.chart, chart);
  const marked = lobbied(charted, { type: 'Marked', marks });
  assert.equal(marked.marks, marks);
  const aloft = lobbied(marked, { type: 'Aloft', on: true });
  assert.equal(aloft.aloft, true);
  assert.equal(lobbied(aloft, { type: 'Aloft', on: true }), aloft);
  assert.equal(lobbied(aloft, { type: 'Aloft', on: false }).aloft, false);
  const once = ['Built', 'Uncovered', 'Left'] as const;
  const after = once.reduce((s, type) => lobbied(s, { type }), aloft);
  assert.deepEqual(
    [after.built, after.uncovered, after.gone],
    [true, true, true]
  );
  once.forEach((type) => assert.equal(lobbied(after, { type }), after));
  assert.equal(lobbied(after, { type: 'Frame', at: 1 }), after);
});
