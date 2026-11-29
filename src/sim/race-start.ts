import { placed } from './launch.ts';
import type { MatchSpawns } from './depths.ts';
import { STEP } from './fixed-step.ts';
import type { ShipSpec } from './setup.ts';
import { shipAt } from './ship.ts';
import { assigned, spawnsFor, type Spawn } from './spawn.ts';
import { type SimState } from './match-state.ts';
import { beginTerritory } from './territory.ts';

export function started(
  s: SimState,
  ships: readonly ShipSpec[],
  dealt?: MatchSpawns
): void {
  s.specs = ships;
  s.dealt = dealt;
  const count = ships.length;
  const open =
    dealt?.match === s.course.seed && dealt.spawns.length === count
      ? dealt.spawns
      : spawnsFor(s.water, s.course.seed, count, s.depth);
  const at: Spawn[] = assigned(open, s.course.seed, ships);
  placed(
    s,
    ships,
    at.map((b) => ({ ship: shipAt(b.at, b.heading), fixedHelm: null }))
  );
  s.territory
    ? beginTerritory(
        s.territory,
        at.map((b, id) => (s.manned.has(id) ? b.at : null)),
        s.tick * STEP
      )
    : undefined;
}
