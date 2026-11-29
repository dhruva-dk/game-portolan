import { distance, type Vec3 } from '../math/sphere.ts';
import type { Vessel } from '../sim/collision.ts';
import type { Report } from '../sim/match.ts';

type Teams = readonly number[] | undefined;

export function leaderOf(
  me: number,
  alive: readonly number[],
  teams: Teams,
  order: () => readonly number[]
): number | null {
  const mate = alive.find((id) => id !== me && teams?.[id] === teams?.[me]);
  return mate ?? order().find((id) => id !== me && alive.includes(id)) ?? null;
}

export function nearestRival(
  me: number,
  at: Vec3,
  vessels: readonly Vessel[],
  alive: readonly number[],
  teams: Teams
): number | null {
  let nearest: number | null = null;
  for (const v of vessels) {
    if (v.id === me || !alive.includes(v.id)) continue;
    if (teams && teams[v.id] === teams[me]) continue;
    const m = distance(v.ship.at, at);
    if (nearest === null || m < nearest) nearest = m;
  }
  return nearest;
}

export function raceOf(
  me: number,
  teams: Teams,
  over: boolean,
  order: () => readonly number[]
): Report['race'] | null {
  if (!teams) return null;
  return { teams, over, place: over ? order().indexOf(me) + 1 : 0 };
}
