import type { Order } from '../battle.ts';
import { STEP } from '../fixed-step.ts';
import type { Ask } from '../heal-use.ts';
import type { Helm } from '../ship.ts';
import type { Storm } from '../storm.ts';
import type { SimState } from '../match-state.ts';
import { byIdOf } from '../indexed.ts';
import { order } from '../crew-orders.ts';

export function dropLoot(s: SimState, storm: Storm): void {
  if (!s.lay || !(storm.phase > s.dropped) || storm.final) return;
  const before = s.lootField.next;
  s.lootField = s.lay.cached(s.lootField, storm.next, storm.phase);
  for (let id = before; id < s.lootField.next; id++)
    s.born.set(id, s.tick * STEP);
  s.dropped = storm.phase;
}

export function commandPhase(
  s: SimState,
  helm: Helm,
  gun: Order,
  ask: Ask,
  storm: Storm
) {
  const told = order(
    s.orders,
    s.fleet,
    byIdOf(s.crewIndex, s.battle.crews),
    s.manned,
    { helm, gun, ask },
    { storm, loot: s.lootField, holdings: s.territory, gunfire: s.gunfire }
  );
  for (let i = 0; i < s.fleet.length; i++)
    s.aims.set(s.fleet[i].id, told.orders[i]?.aim?.dir ?? null);
  return told;
}
