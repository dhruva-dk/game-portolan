import { STEP } from '../fixed-step.ts';
import type { Storm } from '../storm.ts';
import { regain } from '../territory-regain.ts';
import { UNHELD, type Held, type SimState } from '../match-state.ts';
import { shareOf, stepTerritory, teamShare } from '../territory.ts';

export function holdPhase(s: SimState, storm: Storm): Held {
  const territory = s.territory;
  if (!territory) return UNHELD;
  const { sailing, moves, ids } = s.scratch;
  sailing.length = 0;
  for (const v of s.fleet) if (!s.scratch.lost.includes(v.id)) sailing.push(v);
  for (let i = 0; i < sailing.length; i++) {
    const v = sailing[i],
      m = (moves[i] ??= { id: 0, from: v.ship.at, to: v.ship.at });
    m.id = v.id;
    m.from = s.from.get(v.id) ?? v.ship.at;
    m.to = v.ship.at;
    ids[i] = v.id;
  }
  moves.length = ids.length = sailing.length;
  const did = stepTerritory(territory, moves, s.tick * STEP, storm);
  const back = regain(
    s.battle.crews,
    ids,
    (id) => (s.teams ? teamShare : shareOf)(territory, id),
    storm,
    STEP
  );
  s.battle.crews = back.crews;
  return { held: did, regained: back.regained };
}
