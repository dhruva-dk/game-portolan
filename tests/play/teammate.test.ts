import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  drawTeammate,
  mateAt,
  redressed,
  rode,
} from '../../src/play/teammate.ts';
import { lookOf } from '../../src/play/livery-look.ts';
import { COLORS, LIVERY } from '../../src/livery/livery.ts';
import { flat } from '../../src/planet/sea/swell.ts';
import { poseOut } from '../../src/sim/pose.ts';
import { R, type Vec3 } from '../../src/math/sphere.ts';
import { EVEN_SHIP } from '../sim/setups.ts';

const place = { at: [0, 0, 1] as Vec3, heading: [1, 0, 0] as Vec3 };
const look = lookOf(LIVERY, 0);
const top = EVEN_SHIP.topSpeed;

test('a teammate is drawn only while moored, riding its berth, in the look it was last dressed in', () => {
  const seen: { id: number; sail: unknown }[] = [];
  const slot = poseOut();
  const draw = (mate: Parameters<typeof drawTeammate>[0]) =>
    drawTeammate(mate, 3, 0.5, (k, id, l) => {
      assert.equal(k, 3);
      seen.push({ id, sail: l.sail });
      return { pose: slot };
    });
  assert.equal(draw(null), 3);
  assert.equal(redressed(null, look), null);
  assert.equal(rode(null, flat, top, 1 / 30), null);
  const at = mateAt(1, place, look, 0, flat, top),
    after = rode(at, flat, top, 1 / 30);
  assert.ok(after);
  assert.equal(after.before, at.after);
  assert.equal(draw(after), 4);
  assert.ok(Math.abs(Math.hypot(...slot.position) - R) < 5);
  const other = lookOf({ ...LIVERY, dye: (LIVERY.dye + 1) % COLORS.length }, 0);
  draw(redressed(after, other));
  assert.deepEqual(
    seen.map((s) => s.id),
    [1, 1]
  );
  assert.notDeepEqual(seen[0].sail, seen[1].sail);
  assert.equal(after.look, look, 'kept as it was');
});
