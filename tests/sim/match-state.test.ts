import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SEED } from '../../src/planet/world.ts';
import { landOf, planetOf } from '../../src/planet/land/land.ts';
import { createMatch } from '../../src/sim/engine.ts';
import { STILL } from '../../src/sim/controls.ts';
import { watersAt } from '../../src/sim/depths.ts';
import { rulesOf } from '../../src/sim/rules.ts';
import { simStateOf, timeOf } from '../../src/sim/match-state.ts';
import { started } from '../../src/sim/race-start.ts';
import { viewOf } from '../../src/sim/match-view.ts';
import { stepSim } from '../../src/sim/step/step.ts';
import { closings, createStorm } from '../../src/sim/storm.ts';
import { setupOf } from './setups.ts';

const planet = planetOf(SEED, landOf(SEED)),
  waters = watersAt(planet);

test('the sim is a state record stepped by stepSim: stepping it by hand sails exactly as the match does', () => {
  const setup = setupOf(SEED, { teams: 3 });
  const table = rulesOf(setup.storm, setup.stormSpeed).storm;
  const s = simStateOf(waters, {
    seed: setup.match,
    heals: setup.heals,
    storm: createStorm(setup.match, waters.depth, table),
    closed: closings(table),
  });
  started(s, setup.ships, waters.berthed);
  const m = createMatch(setup, waters);
  for (let k = 0; k < 600; k++) {
    stepSim(s, STILL);
    m.step(STILL);
  }
  assert.equal(s.tick, 600);
  assert.equal(timeOf(s), m.view.time());
  assert.deepEqual(viewOf(s).ships(), m.view.ships());
  assert.deepEqual(viewOf(s).loot(), m.view.loot());
  assert.deepEqual(s.battle.crews, m.view.crews());
});
