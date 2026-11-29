import {
  blendPose,
  pose,
  ride,
  type Ride,
  settled,
  shipAt,
  type ShipState,
  STEP,
} from '../sim/engine.ts';
import type { PoseOut, ShipPose } from '../sim/pose.ts';
import type { Hull } from '../planet/sea/swell.ts';
import type { Look } from '../render/snapshot.ts';
import type { Vec3 } from '../math/sphere.ts';

export interface Teammate {
  readonly id: number;
  readonly look: Look;
  readonly ship: ShipState;
  readonly ride: Ride;
  readonly before: ShipPose;
  readonly after: ShipPose;
}

export function mateAt(
  id: number,
  place: { at: Vec3; heading: Vec3 },
  look: Look,
  time: number,
  sea: Hull,
  top: number
): Teammate {
  const ship = shipAt(place.at, place.heading),
    r = settled(ship, top, sea, time),
    p = pose(ship, r);
  return { id, look, ship, ride: r, before: p, after: p };
}

export function rode(
  mate: Teammate | null,
  sea: Hull,
  top: number,
  time: number
): Teammate | null {
  if (!mate) return null;
  const r = ride(mate.ride, mate.ship, top, sea, time, STEP);
  return { ...mate, ride: r, before: mate.after, after: pose(mate.ship, r) };
}

export const redressed = (mate: Teammate | null, look: Look): Teammate | null =>
  mate && { ...mate, look };

export function drawTeammate(
  mate: Teammate | null,
  n: number,
  between: number,
  slot: (n: number, id: number, look: Look) => { pose: PoseOut }
): number {
  if (!mate) return n;
  const d = slot(n, mate.id, mate.look);
  blendPose(mate.before, mate.after, between, d.pose);
  return n + 1;
}
