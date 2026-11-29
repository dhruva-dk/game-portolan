import type { Waters } from '../sim/depths.ts';
import type { Hull } from '../planet/sea/swell.ts';
import type { PlayState } from './matches.ts';

const later =
  (sea: Hull, by: number): Hull =>
  (at, heading, reach, rail, time) =>
    sea(at, heading, reach, rail, time + by);

export const shifted = (waters: Waters, by: number): Waters => ({
  ...waters,
  sea: later(waters.sea, by),
});

export const clock = (p: PlayState, between: number) =>
  p.offset + p.match.view.clock(between);

export function born(p: PlayState, id: number): number | undefined {
  const t = p.match.view.born(id);
  return t === undefined ? undefined : t + p.offset;
}
