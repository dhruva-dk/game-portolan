import { sank } from '../bot/bot.ts';
import type { Crew, Fought } from '../battle.ts';
import { STEP } from '../fixed-step.ts';
import { spilled } from '../heal-use.ts';
import { credited, type Cause, type Sunk } from '../match.ts';
import { timeOf, vesselOf, type SimState } from '../match-state.ts';
import { stale } from '../indexed.ts';
import { sinkTerritory } from '../territory.ts';

function sinkShip(s: SimState, { id, by, cause, gun }: Sunk): void {
  s.alive = null;
  const a = s.manned.get(id),
    v = vesselOf(s, id);
  if (!a || !v) return;
  s.sinkings.push({
    id,
    by,
    cause,
    gun,
    time: timeOf(s),
    at: v.ship.at,
    heading: v.ship.heading,
  });
  s.sunkNow.push({ id, by, at: v.ship.at, pose: a.after });
  const victor = by === null ? undefined : s.manned.get(by);
  if (victor?.mind) victor.mind = sank(victor.mind);
  s.territory ? sinkTerritory(s.territory, id, s.tick * STEP) : undefined;
  s.manned.delete(id);
  s.fleet.splice(s.fleet.indexOf(v), 1);
  stale(s.vessels);
}

export function sinkOutright(s: SimState, id: number, by: number | null): void {
  if (!s.manned.has(id)) return;
  s.sunkNow.length = 0;
  const before = s.lootField.next,
    k = spilled(s.battle.crews, s.lootField, s.fleet, [id], s.course.seed);
  for (let n = before; n < k.lootField.next; n++) s.born.set(n, s.tick * STEP);
  s.lootField = k.lootField;
  const gone = (c: Crew): Crew =>
    c.id === id ? { ...c, health: { ...c.health, hull: 0, shield: 0 } } : c;
  s.battle = { ...s.battle, crews: k.crews.map(gone) };
  const held = s.battle.crews.find((c) => c.id === by);
  sinkShip(s, {
    id,
    by,
    cause: by === null ? 'storm' : 'shot',
    gun: held ? held.gun.kind : null,
  });
}

export function sinkPhase(s: SimState, fought: Fought): void {
  for (const id of s.scratch.lost) {
    const blow = fought.sunk.includes(id)
      ? fought.hits.findLast((h) => h.struck === id)
      : undefined;
    const cause: Cause = blow ? (blow.gun ? 'shot' : 'ram') : 'storm',
      last = s.struck.get(id);
    sinkShip(s, {
      id,
      by: credited(
        cause,
        last ? { by: last.by, ago: (s.tick - last.tick) * STEP } : null
      ),
      cause,
      gun: blow?.gun ?? null,
    });
  }
}
