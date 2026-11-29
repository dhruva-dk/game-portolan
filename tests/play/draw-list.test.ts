import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  armedWith,
  ballsDrawn,
  drawListOf,
  shipsDrawn,
  slotOf,
} from '../../src/play/draw-list.ts';
import { lookOf } from '../../src/play/livery-look.ts';
import { LIVERY } from '../../src/livery/livery.ts';
import type { Ball } from '../../src/sim/read.ts';
import type { Vec3 } from '../../src/math/sphere.ts';

const look = lookOf(LIVERY, 0),
  other = lookOf(LIVERY, 1);
const ball = (x: number): Ball => ({
  p: [x, 0, 0],
  v: [0, 2, 0],
  kind: 'cannon',
  to: [0, 0, 1],
  shooter: 0,
  damage: 1,
  from: [x, 0, 0],
  age: 0,
  round: 0,
});

test('a frame’s drawing: each slot taken afresh, armed or not, the lists cut to the frame’s count, the balls carried on by the seconds given', () => {
  const d = drawListOf(),
    aim: Vec3 = [0, 1, 0];
  const a = slotOf(d, 0, 4, look, true);
  a.wear = 2;
  a.velocity[0] = 3;
  a.gun = armedWith(a, { kind: 'mortar' }, aim);
  slotOf(d, 1, 5, other, false);
  assert.deepEqual(
    shipsDrawn(d, 2).map((s) => [s.id, s.afloat, s.gun?.kind ?? null]),
    [
      [4, true, 'mortar'],
      [5, false, null],
    ]
  );
  const again = slotOf(d, 0, 6, other, false);
  assert.equal(again, a, 'the slot is the frame before’s');
  assert.deepEqual(
    [
      again.id,
      again.look,
      again.afloat,
      again.gun,
      again.wear,
      [...again.velocity],
    ],
    [6, other, false, null, 0, [0, 0, 0]]
  );
  assert.equal(shipsDrawn(d, 1).length, 1);
  const flying = ballsDrawn(d, [ball(1), ball(2)], 0.5);
  assert.deepEqual(
    flying.map((f) => [...f.at]),
    [
      [1, 1, 0],
      [2, 1, 0],
    ]
  );
  assert.equal(ballsDrawn(d, [ball(3)], 0).length, 1);
});
