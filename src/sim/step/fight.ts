import { stepBattle, weathered, type Order } from '../battle.ts';
import { bruised, shot } from '../bot/bot.ts';
import { STEP } from '../fixed-step.ts';
import { stored } from '../heal-use.ts';
import type { Storm } from '../storm.ts';
import type { Met } from '../fleet-step.ts';
import type { SimState } from '../match-state.ts';

export function fightPhase(
  s: SimState,
  orders: readonly Order[],
  met: Met,
  storm: Storm
) {
  const fought = stepBattle(
    s.battle,
    s.fleet,
    orders,
    met.blows,
    STEP,
    s.depth,
    s.rises
  );
  for (const h of fought.hits)
    s.struck.set(h.struck, { by: h.shooter, tick: s.tick });
  for (const k of fought.strikes) {
    const a = s.manned.get(k.struck);
    if (a?.mind)
      a.mind = k.ram
        ? bruised(a.mind, k.damage)
        : shot(a.mind, k.shooter, k.damage);
  }
  const worn = weathered(fought.battle, s.fleet, storm, STEP);
  s.scratch.lost.length = 0;
  for (const id of fought.sunk) s.scratch.lost.push(id);
  for (const id of worn.sunk) s.scratch.lost.push(id);
  const before = s.lootField.next;
  const kept = stored(
    worn.battle.crews,
    s.lootField,
    s.fleet,
    s.scratch.lost,
    STEP,
    s.depth,
    s.course.seed
  );
  s.battle = worn.battle;
  s.battle.crews = kept.crews;
  s.lootField = kept.lootField;
  for (let id = before; id < s.lootField.next; id++)
    s.born.set(id, s.tick * STEP);
  return { fought, kept };
}
