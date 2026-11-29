import { rammed } from '../bot/bot.ts';
import { stepFleet } from '../fleet-step.ts';
import { STEP } from '../fixed-step.ts';
import { asked, crewed, type Ask } from '../heal-use.ts';
import type { Helm } from '../ship.ts';
import { mates } from '../teams.ts';
import { valuesOf, type SimState } from '../match-state.ts';
import { byIdOf } from '../indexed.ts';

export function sailPhase(
  s: SimState,
  helms: Helm[],
  asks: ReadonlyMap<number, Ask>
) {
  const wants = asked(s.battle.crews, asks);
  s.battle.crews = wants.crews;
  const manned = byIdOf(s.crewIndex, wants.crews);
  for (let i = 0; i < s.fleet.length; i++) {
    helms[i] = crewed(helms[i], manned.get(s.fleet[i].id));
    s.scratch.fits[i] = valuesOf(s, s.fleet[i].id);
  }
  s.scratch.fits.length = s.fleet.length;
  s.from.clear();
  for (const v of s.fleet) s.from.set(v.id, v.ship.at);
  const met = stepFleet(s.fleet, helms, STEP, s.depth, s.scratch.fits);
  s.fleet = met.fleet;
  for (const b of met.blows) {
    const a = s.manned.get(b.struck.id);
    if (a?.mind && !mates(s.teams, b.struck.id, b.striker.id))
      a.mind = rammed(a.mind, b.striker.id);
  }
  return { wants, met };
}
