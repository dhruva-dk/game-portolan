import { test } from 'node:test';
import assert from 'node:assert/strict';
import { charted } from '../../src/play/chart-answer.ts';
import { CHART_PREVIEW } from '../../src/play/tuning.ts';
import { cellOf } from '../../src/planet/cells.ts';
import { landOf, planetOf } from '../../src/planet/land/land.ts';
import { seedOf } from '../../src/planet/seeds.ts';

test('a chart answered for a name: its coasts in runs over the points kept, its dots where the shore is under, its start the planet’s, each sent with its buffers', () => {
  const name = 'Tortuga',
    seed = seedOf(name),
    land = landOf(seed);
  const { reply, transfer } = charted(name);
  assert.equal(reply.name, name);
  assert.equal(reply.runs[0], 0);
  assert.ok(reply.runs.length > 1);
  for (let i = 1; i < reply.runs.length; i++)
    assert.ok(reply.runs[i] > reply.runs[i - 1]);
  assert.equal(reply.points.length, 3 * reply.runs[reply.runs.length - 1]);
  assert.equal(reply.land.length % 3, 0);
  assert.ok(
    reply.land.length > 0 && reply.land.length < 3 * CHART_PREVIEW.dots
  );
  for (let i = 0; i < reply.land.length; i += 3) {
    const p = reply.land.subarray(i, i + 3);
    assert.ok(Math.abs(Math.hypot(...p) - 1) < 1e-5);
    assert.ok(land.shore[cellOf([p[0], p[1], p[2]])] < 0);
  }
  assert.deepEqual(reply.start, planetOf(seed, land).start.at);
  assert.deepEqual(transfer, [
    reply.points.buffer,
    reply.runs.buffer,
    reply.land.buffer,
  ]);
  assert.deepEqual(charted(name).reply, reply, 'the same name, the same chart');
});
