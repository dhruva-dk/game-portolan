import type { Order } from '../battle.ts';
import type { Hands } from '../controls.ts';
import type { Ask } from '../heal-use.ts';
import { heard } from '../bot/hunt.ts';
import type { Helm } from '../ship.ts';
import {
  stormAt,
  timeOf,
  type SimState,
  type Stepped,
} from '../match-state.ts';
import { standingOf } from '../match-view.ts';
import { commandPhase, dropLoot } from './command.ts';
import { sailPhase } from './sail.ts';
import { fightPhase } from './fight.ts';
import { holdPhase } from './hold.ts';
import { ridePhase } from './ride.ts';
import { sinkPhase } from './sink.ts';
import { settle } from '../tally.ts';

const helmOf = (h: Hands): Helm => ({ course: h.course, throttle: h.throttle });
const orderOf = (h: Hands): Order => ({ aim: h.aim, fire: h.fire });
const askOf = (h: Hands): Ask => ({ heal: h.heal, gust: h.gust });

function advance(s: SimState, helm: Helm, gun: Order, ask: Ask): Stepped {
  s.sunkNow.length = 0;
  const storm = stormAt(s, timeOf(s));
  dropLoot(s, storm);
  const told = commandPhase(s, helm, gun, ask, storm);
  const { wants, met } = sailPhase(s, told.helms, told.asks);
  const { fought, kept } = fightPhase(s, told.orders, met, storm);
  if (fought.shots.length > 0 || s.gunfire.length > 0)
    s.gunfire = heard(s.gunfire, fought.shots, timeOf(s));
  s.tick++;
  const did = holdPhase(s, storm);
  ridePhase(s, met, wants.blew);
  sinkPhase(s, fought);
  if (s.tally)
    settle(
      s.tally,
      fought.shots,
      fought.hits,
      () => standingOf(s),
      !s.loose || s.sinkings.length > 0
    );
  s.happened = { fought, wants, kept };
  return {
    ...did,
    shots: fought.shots,
    strikes: fought.strikes,
    splashes: fought.splashes,
    took: kept.took,
  };
}

export function stepSim(s: SimState, hands: Hands): void {
  s.last = advance(s, helmOf(hands), orderOf(hands), askOf(hands));
}
