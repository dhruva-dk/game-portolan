import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTeammate } from '../../src/play/teammate.ts';
import { lookOf } from '../../src/play/livery-look.ts';
import { COLORS, LIVERY } from '../../src/livery/livery.ts';
import { flat } from '../../src/planet/sea/swell.ts';
import { poseOut } from '../../src/sim/pose.ts';
import { R, type Vec3 } from '../../src/math/sphere.ts';
import { EVEN_SHIP } from '../sim/setups.ts';

const berth = { at: [0, 0, 1] as Vec3, heading: [1, 0, 0] as Vec3 };
const look = lookOf(LIVERY, 0);

test('a teammate is drawn only while moored, riding its berth, in the look it was last dressed in', () => {
  const mate = createTeammate(flat, EVEN_SHIP.topSpeed);
  const seen: { id: number; sail: unknown }[] = [];
  const slot = poseOut();
  const draw = () =>
    mate.draw(3, 0.5, (k, id, l) => {
      assert.equal(k, 3);
      seen.push({ id, sail: l.sail });
      return { pose: slot };
    });
  assert.equal(draw(), 3);
  mate.dress(() => assert.fail('dressed with no teammate'));
  mate.moor(1, berth, look, 0);
  mate.step(1 / 30);
  assert.equal(draw(), 4);
  assert.ok(Math.abs(Math.hypot(...slot.position) - R) < 5);
  const other = lookOf({ ...LIVERY, dye: (LIVERY.dye + 1) % COLORS.length }, 0);
  mate.dress(() => other);
  draw();
  assert.deepEqual(
    seen.map((s) => s.id),
    [1, 1]
  );
  assert.notDeepEqual(seen[0].sail, seen[1].sail);
  mate.clear();
  assert.equal(draw(), 3);
});
