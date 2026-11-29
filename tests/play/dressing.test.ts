import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  UNDRESSED,
  armed,
  dressed,
  fleetDressed,
  ownLook,
  repainted,
  teamLook,
  undressed,
  wearing,
} from '../../src/play/dressing.ts';
import { lookOf, checkedLivery } from '../../src/play/livery-look.ts';
import { COLORS, EMBLEMS, LIVERY } from '../../src/livery/livery.ts';
import { setupOf } from '../sim/setups.ts';

const other = { ...LIVERY, dye: (LIVERY.dye + 1) % COLORS.length };

test('a fleet is dressed in its teams’ liveries and emblems, the plain livery where a team has none, and each sail’s colour is kept', () => {
  const setup = setupOf(1, { teams: 3, perTeam: 1 });
  const d = fleetDressed(UNDRESSED, teamLook(setup, [LIVERY, other]), [
    { id: 0 },
    { id: 1 },
    { id: 2 },
  ]);
  assert.deepEqual(d.looks.get(1), lookOf(other, 1 % EMBLEMS));
  assert.deepEqual(d.looks.get(2), lookOf(LIVERY, 2 % EMBLEMS));
  assert.deepEqual(d.colors[1], lookOf(other, 1).sail);
  const bare = undressed(d);
  assert.equal(bare.looks.get(1), undefined);
  assert.equal(bare.colors.length, 0);
  assert.deepEqual(
    d.looks.get(1),
    lookOf(other, 1 % EMBLEMS),
    'kept as it was'
  );
  assert.equal(UNDRESSED.looks.size, 0);
});

test('a fleet is dressed ship by ship in the look it is handed, whatever its teams', () => {
  const looks = [lookOf(other, 3), lookOf(LIVERY, -1)];
  const d = fleetDressed(UNDRESSED, (id) => looks[id], [{ id: 1 }, { id: 0 }]);
  assert.deepEqual([...d.looks.keys()], [1, 0]);
  assert.equal(d.looks.get(0), looks[0]);
  assert.equal(d.looks.get(1), looks[1]);
  assert.deepEqual(d.colors, [looks[0].sail, looks[1].sail]);
});

test('the player’s livery is worn as given, its look follows it, and a repaint changes the look but not the sail colour kept', () => {
  assert.deepEqual(UNDRESSED.livery, LIVERY);
  const worn = wearing(UNDRESSED, other);
  assert.deepEqual(worn.livery, checkedLivery(other));
  assert.deepEqual(ownLook(worn), lookOf(other, 0));
  const on = dressed(worn, 0, ownLook(worn)),
    painted = repainted(on, 0, lookOf(LIVERY, 0));
  assert.deepEqual(painted.looks.get(0), lookOf(LIVERY, 0));
  assert.deepEqual(painted.colors[0], lookOf(other, 0).sail);
  assert.deepEqual(on.looks.get(0), lookOf(other, 0), 'kept as it was');
  assert.deepEqual(UNDRESSED.livery, LIVERY);
});

test('a gun fitted in the lobby is kept until it is taken off', () => {
  assert.equal(UNDRESSED.fitted, null);
  const fitted = armed(UNDRESSED, 'mortar');
  assert.deepEqual(fitted.fitted, { kind: 'mortar' });
  assert.equal(armed(fitted, null).fitted, null);
  assert.deepEqual(fitted.fitted, { kind: 'mortar' });
});
