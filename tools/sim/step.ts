import type { Order } from '../../src/sim/battle.ts';
import type { Seen } from '../../src/sim/bot/bot.ts';
import { heard } from '../../src/sim/bot/hunt.ts';
import type { Vessel } from '../../src/sim/collision.ts';
import type { Hands } from '../../src/sim/controls.ts';
import type { Sight } from '../../src/sim/sight.ts';
import { byIdOf } from '../../src/sim/indexed.ts';
import { stormAt, timeOf, type SimState } from '../../src/sim/match-state.ts';
import { standingOf } from '../../src/sim/match-view.ts';
import { settle } from '../../src/sim/tally.ts';
import { commandPhase, dropLoot } from '../../src/sim/step/command.ts';
import { sailPhase } from '../../src/sim/step/sail.ts';
import { fightPhase } from '../../src/sim/step/fight.ts';
import { holdPhase } from '../../src/sim/step/hold.ts';
import { ridePhase } from '../../src/sim/step/ride.ts';
import { sinkPhase } from '../../src/sim/step/sink.ts';

export const PARTS = [
  'command',
  'sail',
  'fight',
  'hold',
  'ride',
  'sink',
] as const;
export type Part = (typeof PARTS)[number];

export type Sighter = (own: Seen, foe: Seen | null) => Sight;

function seenOf(s: SimState, v: Vessel): Seen {
  const c = byIdOf(s.crewIndex, s.battle.crews).get(v.id);
  return {
    id: v.id,
    ship: v.ship,
    shove: v.shove,
    hull: c?.health.hull ?? 0,
    shield: c?.health.shield ?? 0,
    crew: c,
  };
}

function sighted(
  s: SimState,
  orders: readonly Order[],
  sights: ReadonlyMap<number, Sighter>
): readonly Order[] {
  if (!sights.size) return orders;
  return orders.map((o, i) => {
    const v = s.fleet[i],
      a = s.manned.get(v.id),
      sight = sights.get(v.id);
    if (!sight || !a?.mind || !a.bot) return o;
    const foeId = a.mind.foe,
      foe = s.fleet.find((f) => f.id !== v.id && f.id === foeId);
    const aim = sight(seenOf(s, v), foe ? seenOf(s, foe) : null);
    s.aims.set(v.id, aim.dir);
    return { aim, fire: o.fire };
  });
}

export function lapped(
  s: SimState,
  hands: Hands,
  lap: (part: Part) => void = () => {},
  sights: ReadonlyMap<number, Sighter> = new Map()
): void {
  s.sunkNow.length = 0;
  const storm = stormAt(s, timeOf(s));
  dropLoot(s, storm);
  const told = commandPhase(
    s,
    { course: hands.course, throttle: hands.throttle },
    { aim: hands.aim, fire: hands.fire },
    { heal: hands.heal, gust: hands.gust },
    storm
  );
  const orders = sighted(s, told.orders, sights);
  lap('command');
  const { wants, met } = sailPhase(s, told.helms, told.asks);
  lap('sail');
  const { fought, kept } = fightPhase(s, orders, met, storm);
  if (fought.shots.length > 0 || s.gunfire.length > 0)
    s.gunfire = heard(s.gunfire, fought.shots, timeOf(s));
  lap('fight');
  s.tick++;
  const did = holdPhase(s, storm);
  lap('hold');
  ridePhase(s, met, wants.blew);
  lap('ride');
  sinkPhase(s, fought);
  if (s.tally)
    settle(
      s.tally,
      fought.shots,
      fought.hits,
      () => standingOf(s),
      !s.loose || s.sinkings.length > 0
    );
  lap('sink');
  s.happened = { fought, wants, kept };
  s.last = {
    ...did,
    shots: fought.shots,
    strikes: fought.strikes,
    splashes: fought.splashes,
    took: kept.took,
  };
}
