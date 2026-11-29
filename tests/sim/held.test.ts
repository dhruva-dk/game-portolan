import { test } from 'node:test';
import assert from 'node:assert/strict';
import { heldMatch } from '../../tools/sim/held.ts';
import { createMatch, type Match } from '../../src/sim/engine.ts';
import { type Hands } from '../../src/sim/controls.ts';
import { STILL } from '../../tools/sim/still.ts';
import { PLAYER } from '../../src/sim/match.ts';
import { bearingAt } from '../../src/math/sphere.ts';
import { SECOND, waters } from './small.ts';
import { setupOf } from './setups.ts';

const setup = setupOf(17, { teams: 3, player: true });

const same = (a: Match, b: Match) => {
  assert.equal(a.view.time(), b.view.time());
  assert.deepEqual(a.view.vessels(), b.view.vessels());
  assert.deepEqual(a.view.crews(), b.view.crews());
  assert.deepEqual(a.view.loot(), b.view.loot());
  assert.equal(a.done, b.done);
  assert.deepEqual(a.result(), b.result());
};

test('a match a tool holds sails exactly as the product match does, to its end', () => {
  const m = createMatch(setup, waters),
    held = heldMatch(setup, waters);
  for (let k = 0; k < 40 * SECOND; k++) {
    m.step(STILL);
    held.step(STILL);
  }
  same(held, m);
  for (const id of m.view.alive())
    if (id !== PLAYER) {
      held.sink(id, PLAYER);
      m.sink(id, PLAYER);
    }
  while (!m.done) {
    m.step(STILL);
    held.step(STILL);
  }
  same(held, m);
  assert.ok(held.state.tally?.made(), 'its state is the one it sailed');
});

test('a helm a tool holds steers the player as hands giving that helm each step would', () => {
  const m = createMatch(setup, waters),
    held = heldMatch(setup, waters);
  const helm = (at: Parameters<typeof bearingAt>[0]) => ({
    course: bearingAt(at, 2),
    throttle: 0.7,
  });
  held.helm = (s) => ({ ...helm(s.at), gust: true });
  const hands = (): Hands => ({ ...STILL, ...helm(m.view.mine()!.ship.at) });
  for (let k = 0; k < 20 * SECOND; k++) {
    m.step(hands());
    held.step(STILL);
  }
  same(held, m);
  held.sink(PLAYER, null);
  m.sink(PLAYER, null);
  for (let k = 0; k < 5 * SECOND; k++) {
    m.step(STILL);
    held.step(STILL);
  }
  same(held, m);
});
