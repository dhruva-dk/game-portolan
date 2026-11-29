import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWrecks } from '../../src/play/wrecks.ts';
import { sinking } from '../../src/play/sinking.ts';
import { SINKING } from '../../src/play/tuning.ts';
import { lookOf } from '../../src/play/livery-look.ts';
import { LIVERY } from '../../src/livery/livery.ts';
import { poseOut } from '../../src/sim/pose.ts';
import { R, type Vec3 } from '../../src/math/sphere.ts';

const up: Vec3 = [0, 0, 1];
const pose = { position: [0, 0, R] as Vec3, forward: [1, 0, 0] as Vec3, up };
const look = lookOf(LIVERY, 0);

test('a wreck sinks from the time it sank, is drawn while it sinks and is let go once under', () => {
  const wrecks = createWrecks();
  wrecks.sank({ id: 4, look, pose, time: 10, side: 1 });
  wrecks.sank({ id: 5, look, pose, time: 12, side: -1 });
  assert.deepEqual(
    wrecks.poseOf(4, () => 13),
    sinking(pose, 3, 1)
  );
  assert.equal(
    wrecks.poseOf(6, () => 13),
    null
  );
  const slots = [poseOut(), poseOut()];
  const drawn: number[] = [];
  const n = wrecks.draw(13, 2, (k, id) => {
    drawn.push(id);
    return { pose: slots[k - 2] };
  });
  assert.equal(n, 4);
  assert.deepEqual(drawn, [4, 5]);
  wrecks.settle(10 + SINKING.seconds);
  assert.equal(
    wrecks.poseOf(4, () => 10 + SINKING.seconds),
    null
  );
  assert.notEqual(
    wrecks.poseOf(5, () => 10 + SINKING.seconds),
    null
  );
  wrecks.clear();
  assert.equal(
    wrecks.poseOf(5, () => 13),
    null
  );
});
