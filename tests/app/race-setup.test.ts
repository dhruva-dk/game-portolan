import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  COLORS,
  LIVERY,
  PATTERNS,
  type Livery,
} from '../../src/livery/livery.ts';
import { liveryAt } from '../../tools/livery/livery-at.ts';
import { teamLiveries } from '../../tools/app/race-setup.ts';
import { setupOf } from '../sim/setups.ts';

const every = (f: (l: Livery) => void) => {
  for (let dye = 0; dye < COLORS.length; dye++)
    for (let pattern = 0; pattern < PATTERNS.length; pattern++)
      f({ dye, pattern });
};

test('in the harness, every team wears the livery of its index, the player’s its own, and no other team that one', () => {
  const race = setupOf(1, { player: true }),
    teams = new Set(race.ships.map((s) => s.team)).size;
  const same = (a: Livery, b: Livery) =>
    a.dye === b.dye && a.pattern === b.pattern;
  assert.deepEqual(
    teamLiveries(race, LIVERY),
    Array.from({ length: teams }, (_, t) => liveryAt(t))
  );
  every((chosen) => {
    const all = teamLiveries(race, chosen);
    assert.equal(all.length, teams);
    assert.deepEqual(all[0], chosen);
    assert.equal(all.filter((l) => same(l, chosen)).length, 1);
    assert.equal(new Set(all.map((l) => `${l.dye} ${l.pattern}`)).size, teams);
    all.forEach((l, t) =>
      assert.ok(t === 0 || same(l, liveryAt(t)) || same(liveryAt(t), chosen))
    );
  });
});
