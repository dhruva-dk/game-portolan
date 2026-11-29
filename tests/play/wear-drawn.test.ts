import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SEED } from '../../src/planet/world.ts';
import { playStateOf, raceBegun, stepInPlace } from '../../src/play/matches.ts';
import { crew, time } from '../../src/play/match-reads.ts';
import { drawn } from '../../src/play/match-draw.ts';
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
    setup = setupOf(SEED);
  let state = raceBegun(
      playStateOf(watersAt(planet), planet.start, EVEN_SHIP, createMatch),
      setup,
      teamLook(setup, [LIVERY])
    ),
    worn = false;
  while (time(state) < 400 && !worn) {
    state = stepInPlace(state, STILL);
    for (const d of drawn(state, 1)) {
      if (!d.afloat) continue;
      assert.equal(d.wear, wearOf(crew(state, d.id).health));
      worn ||= d.wear > 0;
    }
  }
  assert.ok(worn, 'a ship was worn');
});
