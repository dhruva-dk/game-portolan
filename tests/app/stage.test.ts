import { page } from '../ui/base/installed.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFrames } from '../../src/app/frames.ts';
import { RELEASE, createStage } from '../../src/app/stage.ts';
import { now } from '../../src/ui/base/clock.ts';

const meter = page.document.createElement('div');
meter.id = 'meter';
meter.hidden = true;
page.document.body.append(meter);

test('the frames drive the clock from the animation frame and the stage refuses without WebGPU, saying so on the meter', async () => {
  const frames = createFrames();
  const before = now();
  page.frame(before + 16);
  assert.ok(now() >= before);
  await assert.rejects(createStage(RELEASE, frames), /WebGPU unavailable/);
  assert.equal(meter.hidden, false);
  assert.equal(meter.textContent, 'no WebGPU');
});
