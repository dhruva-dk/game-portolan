import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  NO_WRECKS,
  drawWrecks,
  sank,
  settled,
  wreckPose,
} from '../../src/play/wrecks.ts';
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
  const one = sank(NO_WRECKS, { id: 4, look, pose, time: 10, side: 1 }),
    wrecks = sank(one, { id: 5, look, pose, time: 12, side: -1 });
  assert.equal(one.length, 1, 'kept as it was');
  assert.deepEqual(wreckPose(wrecks, 4, 13), sinking(pose, 3, 1));
  assert.equal(wreckPose(wrecks, 6, 13), null);
  const slots = [poseOut(), poseOut()];
  const drawn: number[] = [];
  const n = drawWrecks(wrecks, 13, 2, (k, id) => {
    drawn.push(id);
    return { pose: slots[k - 2] };
  });
  assert.equal(n, 4);
  assert.deepEqual(drawn, [4, 5]);
  assert.equal(settled(wrecks, 13), wrecks, 'nothing let go, the same list');
  const later = settled(wrecks, 10 + SINKING.seconds);
  assert.equal(wreckPose(later, 4, 10 + SINKING.seconds), null);
  assert.notEqual(wreckPose(later, 5, 10 + SINKING.seconds), null);
  assert.equal(wrecks.length, 2, 'kept as it was');
});
