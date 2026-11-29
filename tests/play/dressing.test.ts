import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDressing } from '../../src/play/dressing.ts';
import { lookOf, checkedLivery } from '../../src/play/livery-look.ts';
import { COLORS, EMBLEMS, LIVERY } from '../../src/livery/livery.ts';
import { setupOf } from '../sim/setups.ts';

const other = { ...LIVERY, dye: (LIVERY.dye + 1) % COLORS.length };

test('a fleet is dressed in its teams’ liveries and emblems, the plain livery where a team has none, and each sail’s colour is kept', () => {
  const d = createDressing(),
    setup = setupOf(1, { teams: 3, perTeam: 1 });
  d.dressFleet(setup, [LIVERY, other], [{ id: 0 }, { id: 1 }, { id: 2 }]);
  assert.deepEqual(d.lookOf(1), lookOf(other, 1 % EMBLEMS));
  assert.deepEqual(d.lookOf(2), lookOf(LIVERY, 2 % EMBLEMS));
  assert.deepEqual(d.colors()[1], lookOf(other, 1).sail);
  d.clear();
  assert.equal(d.lookOf(1), undefined);
  assert.equal(d.colors().length, 0);
});

test('the player’s livery is worn as given, its look follows it, and a repaint changes the look but not the sail colour kept', () => {
  const d = createDressing();
  assert.deepEqual(d.worn(), LIVERY);
  assert.deepEqual(d.wear(other), checkedLivery(other));
  assert.deepEqual(d.own(), lookOf(other, 0));
  d.dress(0, d.own());
  d.repaint(0, lookOf(LIVERY, 0));
  assert.deepEqual(d.lookOf(0), lookOf(LIVERY, 0));
  assert.deepEqual(d.colors()[0], lookOf(other, 0).sail);
});

test('a gun fitted in the lobby is kept until it is taken off', () => {
  const d = createDressing();
  assert.equal(d.fitted(), null);
  d.arm('mortar');
  assert.deepEqual(d.fitted(), { kind: 'mortar' });
  d.arm(null);
  assert.equal(d.fitted(), null);
});
