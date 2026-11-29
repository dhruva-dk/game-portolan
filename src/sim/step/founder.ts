import { sank } from '../bot/bot.ts';
import { STEP } from '../fixed-step.ts';
import { credited, type Cause, type Sunk } from '../match.ts';
import { timeOf, vesselOf, type Fought, type SimState } from '../sim-state.ts';

export function founder(s: SimState, { id, by, cause, gun }: Sunk): void {
  s.alive = null;
  const a = s.aboard.get(id),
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
  s.founded.push({ id, by, at: v.ship.at, pose: a.after });
  const victor = by === null ? undefined : s.aboard.get(by);
  if (victor?.mind) victor.mind = sank(victor.mind);
  s.territory?.sink(id, s.tick * STEP);
  s.aboard.delete(id);
  s.fleet.splice(s.fleet.indexOf(v), 1);
  s.vessels.stale();
}

export function founderPhase(s: SimState, fought: Fought): void {
  for (const id of s.lost) {
    const blow = fought.sunk.includes(id)
      ? fought.hits.findLast((h) => h.struck === id)
      : undefined;
    const cause: Cause = blow ? (blow.gun ? 'shot' : 'ram') : 'storm',
      last = s.struck.get(id);
    founder(s, {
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
