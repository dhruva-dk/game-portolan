import { placed } from './launch.ts';
import type { MatchBerths } from './depths.ts';
import { STEP } from './fixed-step.ts';
import type { ShipSpec } from './setup.ts';
import { shipAt } from './ship.ts';
import { assigned, berths, type Spawn } from './spawn.ts';
import { type SimState } from './match-state.ts';

export function started(
  s: SimState,
  ships: readonly ShipSpec[],
  berthed?: MatchBerths
): void {
  s.specs = ships;
  s.berthed = berthed;
  const count = ships.length;
  const open =
    berthed?.match === s.course.seed && berthed.spawns.length === count
      ? berthed.spawns
      : berths(s.water, s.course.seed, count, s.depth);
  const at: Spawn[] = assigned(open, s.course.seed, ships);
  placed(
    s,
    ships,
    at.map((b) => ({ ship: shipAt(b.at, b.heading), fixedHelm: null }))
  );
  s.territory?.begin(
    at.map((b, id) => (s.aboard.has(id) ? b.at : null)),
    s.tick * STEP
  );
}
