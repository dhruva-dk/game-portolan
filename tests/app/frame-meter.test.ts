import { page } from '../ui/base/installed.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { WebGPURenderer } from 'three/webgpu';
import { run } from '../ui/base/drive.ts';
import { createMeter } from '../../src/app/frame-meter.ts';

const renderer = (gpu: boolean) => {
  const r = {
    inspector: null as unknown,
    info: {
      render: { drawCalls: 120, triangles: 480000, frameCalls: 3 },
      compute: { frameCalls: 1 },
    },
    hasFeature: (name: string) => gpu && name === 'timestamp-query',
    resolveTimestampsAsync: async (kind: string) =>
      kind === 'render' ? 4 : 1.5,
  };
  return r;
};

async function sampled(meter: ReturnType<typeof createMeter>, frames: number) {
  for (let i = 0; i < frames; i++) {
    meter.sample(6, 2);
    await run(20);
  }
  meter.sample(6, 2);
}

test('hidden, the meter keeps a one-line reading each second and draws no panel', async () => {
  const el = page.document.createElement('div');
  const meter = createMeter(
    renderer(false) as unknown as WebGPURenderer,
    el as unknown as HTMLElement,
    false
  );
  await sampled(meter, 50);
  assert.equal(
    el.getAttribute('data-line'),
    '51  cpu 6.0 (2.0)  gpu –  120 draws 480k tri 3 passes'
  );
  assert.equal(el.innerHTML, '');
});

test('shown, with timestamps, the meter draws its panel with the GPU times and clears it when hidden', async () => {
  const el = page.document.createElement('div');
  const r = renderer(true);
  const meter = createMeter(
    r as unknown as WebGPURenderer,
    el as unknown as HTMLElement,
    true
  );
  meter.show(true);
  assert.equal(el.hidden, false);
  assert.ok(r.inspector);
  await sampled(meter, 50);
  assert.equal(
    el.getAttribute('data-line'),
    '51  cpu 6.0 (2.0)  gpu 4.0 + 1.5  120 draws 480k tri 3 passes'
  );
  assert.equal(
    el.innerHTML,
    '<div class="fps good"><b>51</b> fps</div><div><span>CPU</span><b>6.0 ms</b><i>render 2.0 ms</i></div><div><span>GPU</span><b>4.0 ms</b><i>+ 1.5 ms compute</i></div><div><span>Draws</span><b>120</b><i>3 passes</i></div><div><span>Triangles</span><b>480k</b><i></i></div>'
  );
  assert.equal(el.getAttribute('data-passes'), '');
  meter.show(false);
  assert.equal(el.hidden, true);
  assert.equal(el.innerHTML, '');
});
