import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  answered,
  arrived,
  arrivedBy,
  endedBy,
  gameStateAt,
  handed,
  handsIn,
  withHeldHelm,
  launched,
  lookFrom,
  restarted,
  steering,
  steppedTo,
  touched,
  unanswering,
  viewed,
  withDebugDamage,
} from '../../src/play/game-state.ts';
import { IDLE, type Thumbs } from '../../src/play/player.ts';
import { UNPRESSED, stopped } from '../../src/play/orders.ts';
import { PLAYER } from '../../src/sim/match.ts';
import { R, type Vec3 } from '../../src/math/sphere.ts';

const start = { at: [0, 0, 1] as Vec3, bearing: 0 };
const pose = {
  position: [0, R, 0] as Vec3,
  forward: [1, 0, 0] as Vec3,
  up: [0, 1, 0] as Vec3,
};
const pushing: Thumbs = {
  ...IDLE,
  stick: { x: 0, y: 1, center: null },
  look: { x: 2, y: 0, held: false },
  fire: true,
  heal: 1,
};

test('a new game stands at the start at the helm, nothing pressed, not yet anchored, arriving or answered', () => {
  const g = gameStateAt(start);
  assert.deepEqual(g.last.position, [0, 0, R]);
  assert.deepEqual(g.view, {
    watch: PLAYER,
    hands: true,
    look: true,
    end: null,
  });
  assert.equal(g.down, UNPRESSED);
  assert.equal(steering(g), true);
  assert.equal(unanswering(g), false);
});

test('restarting puts the player back at the helm on the new pose, answered up to the last deed, and anchored only if asked', () => {
  const g = withHeldHelm(
    viewed(endedBy(gameStateAt(start), 3), {
      watch: 2,
      hands: false,
      look: false,
      end: 'sunk',
    }),
    stopped
  );
  const at = restarted(g, pose, true, 9);
  assert.equal(at.last, pose);
  assert.equal(at.view.watch, PLAYER);
  assert.equal(at.ended, 0);
  assert.equal(at.held, null);
  assert.equal(at.answered, 9);
  assert.equal(at.anchored, true);
  assert.equal(steering(at), false);
  assert.equal(unanswering(at), true);
  assert.equal(restarted(answered(g, 4), pose, false, undefined).answered, 4);
});

test('at the start of a race the player arrives: no steering, no answers, until the arrival is done', () => {
  let g = launched(restarted(gameStateAt(start), pose, false, undefined));
  assert.equal(steering(g), false);
  assert.equal(handsIn(g, pushing), IDLE);
  assert.equal(unanswering(g), true);
  g = arrivedBy(g, 0.5);
  assert.equal(g.arrival, 0.5);
  assert.equal(lookFrom(g, pushing, IDLE), IDLE.look);
  g = arrived(g);
  assert.equal(steering(g), true);
  assert.equal(arrivedBy(g, 1), g);
  assert.equal(handsIn(g, pushing), pushing);
  assert.equal(lookFrom(g, pushing, IDLE), pushing.look);
});

test('touching the stick lets go of a held helm and holds the presses until they are handed to steps', () => {
  let g = withHeldHelm(gameStateAt(start), stopped);
  g = touched(g, { ...IDLE, fire: true });
  assert.equal(g.held, stopped);
  g = touched(g, pushing);
  assert.equal(g.held, null);
  assert.deepEqual(g.down, { fire: true, heal: 1, gust: false });
  g = handed(g);
  assert.deepEqual(g.down, { fire: true, heal: null, gust: false });
  g = steppedTo(g, 0, 0.3, null);
  assert.equal(g.down.fire, true);
  assert.equal(g.between, 0.3);
  assert.deepEqual(g.last.position, [0, 0, R]);
  g = steppedTo(g, 1, 0.6, pose);
  assert.equal(g.down.fire, false);
  assert.equal(g.last, pose);
});

test('a new ending starts its shot from naught; the same ending keeps its time; the debug wear is kept', () => {
  const end = { watch: 0, hands: false, look: true, end: 'won' as const };
  let g = viewed(endedBy(gameStateAt(start), 2), end);
  assert.equal(g.ended, 0);
  g = viewed(endedBy(g, 1.5), { ...end, watch: 3 });
  assert.equal(g.ended, 1.5);
  assert.equal(g.view.watch, 3);
  assert.deepEqual(withDebugDamage(g, { wear: 2 }).debugDamage, { wear: 2 });
});
