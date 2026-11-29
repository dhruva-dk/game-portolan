import { test } from 'node:test';
import assert from 'node:assert/strict';
import { momentsAt, momentsOf, seenOf } from '../../src/play/moments.ts';
import { type Deed, LIFT } from '../../src/play/deed.ts';
import { PLAYER_SHIP } from '../../src/play/status.ts';
import { bearingFrom, type Eye } from '../../src/render/snapshot.ts';
import { R, normalize, scale, type Vec3 } from '../../src/math/sphere.ts';
import { lookAt } from '../../src/math/turn.ts';

const eye: Eye = {
  kind: 'air',
  position: [0, 0, R + 50],
  orientation: [0, 0, 0, 1],
  fov: 60,
};
const screen = { width: 1180, height: 820 };
const deed = (seq: number): Deed => ({
  seq,
  time: seq,
  at: [0, 0, 1],
  ship: 0,
  kind: 'gust',
});

test('moments follow the deeds kept: new deeds are seen once, deeds let go are dropped, each one seen again from the eye', () => {
  const asked: number[] = [];
  const moments = momentsOf(),
    dealer = (d: Deed) => {
      asked.push(d.seq);
      return null;
    };
  const first = momentsAt(moments, [deed(1), deed(2)], eye, screen, dealer);
  assert.deepEqual(
    first.map((m) => m.seq),
    [1, 2]
  );
  assert.ok(Math.abs(first[0].meters - (50 - LIFT.gust)) < 1e-6);
  const later = momentsAt(moments, [deed(2), deed(3)], eye, screen, dealer);
  assert.equal(later, first);
  assert.deepEqual(
    later.map((m) => m.seq),
    [2, 3]
  );
  assert.deepEqual(asked, [1, 2, 2, 3]);
  assert.deepEqual(momentsAt(moments, [], eye, screen, dealer), []);
});

test('a moment struck by another ship carries the bearing it came from', () => {
  const from: Vec3 = [0, 1, 0];
  const moments = momentsOf();
  const [m] = momentsAt(moments, [deed(1)], eye, screen, () => from);
  assert.notEqual(m.whence, null);
});

test('as she sees it: the bearing clockwise from the look, its distance, and on her screen when ahead', () => {
  const at: Vec3 = [0, 0, 1],
    position = scale(at, R + 10),
    north: Vec3 = [0, 1, 0];
  const eye = {
    kind: 'air' as const,
    position,
    orientation: lookAt(position, scale(normalize([0, 0.1, 1]), R), at),
    fov: 50,
  };
  const ahead = normalize([0, 0.1, 1]),
    right = normalize([0.1, 0, 1]),
    behind = normalize([0, -0.1, 1]);
  assert.ok(Math.abs(bearingFrom(eye, scale(ahead, R))) < 0.2);
  assert.ok(
    Math.abs(bearingFrom(eye, scale(right, R)) - Math.PI / 2) < 0.3,
    `${bearingFrom(eye, scale(right, R))}`
  );
  assert.ok(
    Math.abs(Math.abs(bearingFrom(eye, scale(behind, R))) - Math.PI) < 0.2
  );
  const d: Deed = {
    seq: 1,
    time: 0,
    at: ahead,
    ship: 3,
    kind: 'fell',
    land: false,
  };
  const seen = seenOf(d, eye, 956, 440);
  assert.ok(
    seen.seen && seen.seen.x > 400 && seen.seen.x < 556,
    JSON.stringify(seen.seen)
  );
  assert.ok(
    Math.abs(
      seen.meters -
        Math.hypot(...[0, 1, 2].map((i) => scale(ahead, R)[i] - position[i]))
    ) < 1e-6
  );
  assert.equal(seenOf({ ...d, at: behind }, eye, 956, 440).seen, null);
  void north;
  const blow: Deed = {
    seq: 2,
    time: 0,
    at: ahead,
    ship: PLAYER_SHIP,
    kind: 'struck',
    by: 4,
    shield: 0,
    hull: 10,
    broke: false,
    ram: false,
  };
  for (const by of [ahead, right, behind])
    assert.ok(
      Math.abs(
        (seenOf(blow, eye, 956, 440, by).whence ?? NaN) -
          bearingFrom(eye, scale(by, R + LIFT.struck))
      ) < 1e-9
    );
  assert.ok(
    Math.abs(
      Math.abs(seenOf(blow, eye, 956, 440, behind).whence ?? 0) - Math.PI
    ) < 0.2
  );
  assert.equal(seenOf(blow, eye, 956, 440).whence, null);
});
