import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHASE_CAMERA, ENDING_CAMERA } from '../../src/play/tuning.ts';
import { endingShot } from '../../src/play/ending-camera.ts';

test('no end, no shot: the chase as it is', () => {
  assert.deepEqual(endingShot(null, 3), {});
});

for (const end of ['sunk', 'won'] as const) {
  const f = ENDING_CAMERA[end];
  test(`${end}: it starts on the chase's own boom and eases out to its own, still turning`, () => {
    const at = (t: number) => endingShot(end, t);
    assert.deepEqual(
      [at(0).boom, at(0).tilt, at(0).spin],
      [CHASE_CAMERA.boom, 0, 0]
    );
    assert.ok(Math.abs(at(f.rise).boom! - (CHASE_CAMERA.boom + f.back)) < 1e-9);
    assert.ok(
      Math.abs(at(f.rise * 4).boom! - (CHASE_CAMERA.boom + f.back)) < 1e-9
    );
    assert.ok(Math.abs(at(f.rise).tilt! - f.tilt) < 1e-9);
    const rate = (at(f.rise + 2).spin! - at(f.rise + 1).spin!) / 1;
    assert.ok(Math.abs(rate - f.turn) < 1e-9, `${rate}`);
  });

  test(`${end}: never a jump: the boom, tilt and turn move smoothly frame to frame, the turn only ever onward`, () => {
    const dt = 1 / 30;
    let last = endingShot(end, 0);
    for (let t = dt; t < f.rise * 3; t += dt) {
      const s = endingShot(end, t);
      assert.ok(
        Math.abs(s.boom! - last.boom!) < f.back * dt * 2,
        `boom at ${t.toFixed(2)}`
      );
      assert.ok(
        Math.abs(s.tilt! - last.tilt!) < f.tilt * dt * 2,
        `tilt at ${t.toFixed(2)}`
      );
      const turned = s.spin! - last.spin!;
      assert.ok(
        turned >= 0 && turned <= f.turn * dt + 1e-9,
        `turn at ${t.toFixed(2)}`
      );
      last = s;
    }
  });
}

test('the beat ends before the shot has eased all the way out, so the result comes over a camera still moving', () => {
  for (const end of ['sunk', 'won'] as const)
    assert.ok(
      ENDING_CAMERA[end].beat > 1.5 &&
        ENDING_CAMERA[end].beat <= ENDING_CAMERA[end].rise,
      end
    );
});
