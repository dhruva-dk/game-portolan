import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SEED } from '../../src/planet/world.ts';
import { createState } from '../../src/play/matches.ts';
import { wearOf } from '../../src/sim/health.ts';
import { watersAt } from '../../tools/sim/waters.ts';
import { landOf, planetOf } from '../../src/planet/land/land.ts';
import { STILL } from '../../tools/sim/still.ts';
import { LIVERY } from '../../src/livery/livery.ts';
import { setupOf, EVEN_SHIP } from '../sim/setups.ts';
import { createMatch } from '../../src/sim/engine.ts';
import { teamLook } from '../../src/play/dressing.ts';

test("in the game's own match, every ship drawn shows its wear", () => {
  const planet = planetOf(SEED, landOf(SEED)),
    state = createState(watersAt(planet), planet.start, EVEN_SHIP, createMatch);
  const setup = setupOf(SEED);
  state.start(setup, teamLook(setup, [LIVERY]));
  let worn = false;
  while (state.time() < 400 && !worn) {
    state.step(STILL);
    for (const d of state.drawn(1)) {
      if (!d.afloat) continue;
      assert.equal(d.wear, wearOf(state.crew(d.id).health));
      worn ||= d.wear > 0;
    }
  }
  assert.ok(worn, 'a ship was worn');
});
