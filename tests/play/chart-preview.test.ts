import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Chart } from '../../src/play/chart.ts';

class Worker {
  static made: Worker[] = [];
  posted: unknown[] = [];
  onmessage: ((e: { data: Chart }) => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() {
    Worker.made.push(this);
  }
  postMessage(m: unknown) {
    this.posted.push(m);
  }
  terminate() {}
}
Object.assign(globalThis, { Worker });
const { createChartPreview } = await import('../../src/play/chart-preview.ts');

const chart = (name: string): Chart => ({
  name,
  points: new Float32Array(0),
  runs: new Uint32Array(0),
  land: new Float32Array(0),
  start: [0, 0, 1],
});

test('a preview asks a worker for the chart by name and hands back its answer', async () => {
  Worker.made.length = 0;
  const asked = createChartPreview()('Gulls');
  const [w] = Worker.made;
  assert.deepEqual(w.posted, [{ name: 'Gulls' }]);
  const c = chart('Gulls');
  w.onmessage?.({ data: c });
  assert.equal(await asked, c);
});

test('a worker that fails hands back no chart', async () => {
  Worker.made.length = 0;
  const asked = createChartPreview()('Tin');
  Worker.made[0].onerror?.();
  assert.equal(await asked, null);
});
