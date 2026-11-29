import { R, scale, type Vec3 } from '../../src/math/sphere.ts';
import type { Look, Snapshot } from '../../src/render/snapshot.ts';
import type { Match } from '../../src/sim/engine.ts';
import type { Rarity } from '../../src/sim/gun-kinds.ts';
import type { MatchSetup } from '../../src/sim/setup.ts';
import { ballFrom } from '../../src/sim/shot.ts';
import {
  hurt,
  placeAtSea,
  rigged,
  strewn,
  volleyed,
  type Mooring,
  type Rig,
} from '../sim/debug.ts';

export interface Berth extends Mooring {
  look: Look;
}

export interface DebugDamage {
  wear: 0 | 1 | 2;
}

interface Placing<T> {
  startPlaced(
    setup: MatchSetup,
    place: (m: Match, from: { at: Vec3; bearing: number }) => void,
    looks: readonly Look[]
  ): T;
}

export const atSea = <T>(
  on: Placing<T>,
  setup: MatchSetup,
  others: readonly Berth[],
  rig?: Rig
): T =>
  on.startPlaced(
    setup,
    (m, start) => {
      if (rig) rigged(m.state, rig);
      placeAtSea(m.state, start, others);
    },
    others.map((o) => o.look)
  );

export const rigOf =
  (rig: Rig) =>
  (m: Match): void =>
    rigged(m.state, rig);

export const strew = (m: Match, at: Vec3, heals: readonly Rarity[]): void =>
  strewn(m.state, at, heals);

export const hurtShip = (m: Match, id: number, points: number): void =>
  hurt(m.state, id, points);

export function shoot(m: Match, id: number, damage: number): void {
  const on = m.view.vessel(id)?.ship.at,
    sides = m.view.teams(),
    by = m.view
      .alive()
      .find((k) => k !== id && (!sides || sides[k] !== sides[id]));
  if (!on || by === undefined) return;
  volleyed(m.state, [
    ballFrom(by, 'cannon', scale(on, R + 3), scale(on, -1), 90, damage, on),
  ]);
}

export function worn(scene: Snapshot, damage: DebugDamage | null): Snapshot {
  if (damage) for (const d of scene.ships) if (d.afloat) d.wear = damage.wear;
  return scene;
}
