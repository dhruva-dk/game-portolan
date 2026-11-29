import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BIG,
  SAFE,
  capped,
  heartbeat,
  lowHull,
} from '../../../src/ui/sea/flash.ts';

test('flashes: no more than BIG strong ones a second; the heartbeat from 30% of its hull, quicker the lower', () => {
  assert.equal(capped(0.28, BIG - 1), 0.28);
  assert.equal(capped(0.28, BIG), SAFE);
  assert.equal(capped(0.08, BIG), 0.08);
  assert.equal(lowHull(0.5).k, 0);
  assert.ok(lowHull(0.2).k > 0 && lowHull(0.06).bpm > lowHull(0.2).bpm);
  assert.equal(lowHull(0).k, 0, 'sunk, none');
  const beats = Array.from({ length: 120 }, (_, i) =>
    heartbeat(i / 60, 72, 0.15)
  );
  assert.ok(Math.max(...beats) > 0.9 && Math.min(...beats) === 0);
});
