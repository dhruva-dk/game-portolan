import { test } from 'node:test';
import assert from 'node:assert/strict';
import { idleParts, cleared, sunkInto } from '../../src/play/parts.ts';
import { dressed, ownLook } from '../../src/play/dressing.ts';
import { logged, NOTHING_DONE } from '../../src/play/deeds.ts';
import { wreckPose } from '../../src/play/wrecks.ts';
import { mateAt } from '../../src/play/teammate.ts';
import { lookOf } from '../../src/play/livery-look.ts';
import { LIVERY } from '../../src/livery/livery.ts';
import { flat } from '../../src/planet/sea/swell.ts';
import { R, type Vec3 } from '../../src/math/sphere.ts';
import { EVEN_SHIP } from '../sim/setups.ts';

const at: Vec3 = [0, 0, 1];
const pose = {
  position: [0, 0, R] as Vec3,
  forward: [1, 0, 0] as Vec3,
  up: at,
};
const look = lookOf(LIVERY, 0);

test('the play parts: a sinking is noted on the log and leaves a wreck only for a ship that was dressed', () => {
  const on = {
    ...idleParts(),
    dressing: dressed(idleParts().dressing, 2, look),
  };
  const sunk = sunkInto(on, { id: 2, by: 0, at, pose }, 5, 1),
    bare = sunkInto(on, { id: 3, by: null, at, pose }, 5, -1);
  assert.equal(sunk.log.sunk.length, 1);
  assert.notEqual(wreckPose(sunk.wrecks, 2, 6), null);
  assert.equal(bare.log.sunk.length, 1);
  assert.equal(bare.wrecks.length, 0);
  assert.equal(on.log.sunk.length, 0, 'kept as it was');
});

test('the play parts cleared: undressed, no wrecks nor teammate, the blasts gone but the deeds kept, a new generation, anchored or not as asked', () => {
  const told = logged(
    sunkInto(
      {
        ...idleParts(),
        dressing: dressed(
          idleParts().dressing,
          0,
          ownLook(idleParts().dressing)
        ),
      },
      { id: 0, by: null, at, pose },
      1,
      1
    ).log,
    0,
    NOTHING_DONE,
    NOTHING_DONE,
    NOTHING_DONE,
    null,
    1
  );
  const before = {
    ...idleParts(),
    dressing: dressed(idleParts().dressing, 0, look),
    wrecks: sunkInto(
      { ...idleParts(), dressing: dressed(idleParts().dressing, 0, look) },
      { id: 0, by: null, at, pose },
      1,
      1
    ).wrecks,
    log: told,
    teammate: mateAt(
      1,
      { at, heading: [1, 0, 0] },
      look,
      0,
      flat,
      EVEN_SHIP.topSpeed
    ),
  };
  const after = cleared(before, false);
  assert.equal(after.dressing.looks.size, 0);
  assert.equal(after.wrecks.length, 0);
  assert.equal(after.teammate, null);
  assert.equal(after.log.blasts.length, 0);
  assert.equal(after.log.deeds, told.deeds);
  assert.equal(after.generation, before.generation + 1);
  assert.equal(after.anchored, false);
  assert.equal(cleared(after, true).anchored, true);
  assert.equal(before.wrecks.length, 1, 'kept as it was');
  assert.equal(idleParts().anchored, true);
  assert.equal(idleParts().generation, 0);
});
