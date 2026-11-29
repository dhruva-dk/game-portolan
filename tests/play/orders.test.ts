import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  UNPRESSED,
  handsOf,
  helmOf,
  pressed,
  sent,
  stepped,
  stopped,
} from '../../src/play/orders.ts';
import { IDLE, type Thumbs } from '../../src/play/thumbs.ts';
import { STICK } from '../../src/play/tuning.ts';
import type { Vec3 } from '../../src/math/sphere.ts';

const axes = () => ({ ahead: [0, 0, -1] as Vec3, right: [1, 0, 0] as Vec3 });
const stick = (x: number, y: number): Thumbs['stick'] => ({
  x,
  y,
  center: null,
});

test('a stick at rest or inside the dead zone stops the helm and never asks for the camera', () => {
  const asked = () => assert.fail('the camera was asked');
  assert.deepEqual(helmOf(null, asked), stopped());
  assert.deepEqual(helmOf(stick(0.1, 0), asked), stopped());
});

test("a stick pushed past the dead zone steers along the camera's axes, its throttle growing from naught to whole", () => {
  const just = helmOf(stick(0, STICK.dead + 1e-9), axes);
  assert.ok(just.throttle < 1e-6);
  const half = helmOf(stick(0.6, 0.8), axes);
  assert.deepEqual(half.course, [0.6, 0, -0.8]);
  assert.equal(half.throttle, 1);
  assert.equal(helmOf(stick(3, 4), axes).throttle, 1);
});

test('presses are held until sent: a heal or gust goes with one step, the trigger until a frame has stepped', () => {
  let down = pressed(UNPRESSED, { ...IDLE, fire: true, heal: 2, gust: true });
  assert.deepEqual(down, { fire: true, heal: 2, gust: true });
  down = pressed(down, IDLE);
  assert.deepEqual(down, { fire: true, heal: 2, gust: true });
  down = sent(down);
  assert.deepEqual(down, { fire: true, heal: null, gust: false });
  assert.equal(stepped(down, 0), down);
  assert.deepEqual(stepped(down, 2), UNPRESSED);
});

test('the hands sent to the match carry the helm, the aim and the presses, and fire only from a ship afloat', () => {
  const aim = { from: [0, 0, 1] as Vec3, dir: [1, 0, 0] as Vec3 };
  const down = { fire: true, heal: 1, gust: true };
  assert.deepEqual(
    handsOf({ course: [0, 1, 0], throttle: 0.5 }, aim, down, true),
    { course: [0, 1, 0], throttle: 0.5, aim, fire: true, gust: true, heal: 1 }
  );
  assert.equal(handsOf(stopped(), aim, down, false).fire, false);
});
