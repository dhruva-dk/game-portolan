import { matchSetup } from '../career/fit.ts';
import { YOURS, type CareerState } from '../career/state.ts';
import { R } from '../math/sphere.ts';
import type { Dealer as Berther } from '../play/depths-client.ts';
import type { PlanetMarks } from '../play/chart.ts';
import { rulesOf } from '../sim/rules.ts';
import { assigned } from '../sim/spawn.ts';
import { planStorm } from '../sim/storm.ts';
import type { Stage } from './stage.ts';

export async function planetMarks(
  s: Stage,
  state: CareerState,
  place: Berther
): Promise<PlanetMarks> {
  const setup = matchSetup(state, { hands: 'player' });
  const { spawns } = await place(setup.match, setup.ships.length);
  const at = assigned(spawns, setup.match, setup.ships);
  const ours = setup.ships.flatMap((ship, id) =>
    ship.team === YOURS && at[id] ? [at[id].at] : []
  );
  const table = rulesOf(setup.storm).storm,
    first = table.phases[0];
  const center = planStorm(
    setup.match,
    (p) => -s.world.planet.height(p),
    table
  )[0];
  const home = ours[0] ?? s.start.at;
  return {
    berths: [home, ours[1] ?? home],
    storm: { center, radius: first.radius / R },
  };
}
