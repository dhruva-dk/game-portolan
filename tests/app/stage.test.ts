import { page } from '../ui/base/installed.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { frame, frames } from '../ui/base/drive.ts';
import { RELEASE, createStage } from '../../src/app/stage.ts';
import { now } from '../../src/ui/base/clock.ts';

const meter = page.document.createElement('div');
meter.id = 'meter';
meter.hidden = true;
page.document.body.append(meter);

test('the frames drive the clock from the animation frame and the stage refuses without WebGPU, saying so on the meter', async () => {
  const before = now();
  await frame(16);
  assert.equal(now(), before + 16);
  await assert.rejects(createStage(RELEASE, frames), /WebGPU unavailable/);
  assert.equal(meter.hidden, false);
  assert.equal(meter.textContent, 'no WebGPU');
});
