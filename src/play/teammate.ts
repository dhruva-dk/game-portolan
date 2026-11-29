import { STEP, blendPose } from '../sim/fixed-step.ts';
import { pose, ride, settled, type Ride } from '../sim/ride.ts';
import { shipAt, type ShipState } from '../sim/ship.ts';
import type { PoseOut, ShipPose } from '../sim/pose.ts';
import type { Hull } from '../planet/sea/swell.ts';
import type { Look } from '../render/snapshot.ts';
import type { Vec3 } from '../math/sphere.ts';

interface Teammate {
  id: number;
  look: Look;
  ship: ShipState;
  ride: Ride;
  before: ShipPose;
  after: ShipPose;
}

export function createTeammate(sea: Hull, top: number) {
  let teammate: Teammate | null = null;
  return {
    clear() {
      teammate = null;
    },
    moor(
      id: number,
      berth: { at: Vec3; heading: Vec3 },
      look: Look,
      time: number
    ) {
      const ship = shipAt(berth.at, berth.heading),
        r = settled(ship, top, sea, time),
        p = pose(ship, r);
      teammate = { id, look, ship, ride: r, before: p, after: p };
    },
    step(time: number) {
      if (!teammate) return;
      const c = teammate;
      c.ride = ride(c.ride, c.ship, top, sea, time, STEP);
      c.before = c.after;
      c.after = pose(c.ship, c.ride);
    },
    dress(look: () => Look) {
      if (teammate) teammate.look = look();
    },
    draw(
      n: number,
      between: number,
      slot: (n: number, id: number, look: Look) => { pose: PoseOut }
    ): number {
      if (!teammate) return n;
      const d = slot(n, teammate.id, teammate.look);
      blendPose(teammate.before, teammate.after, between, d.pose);
      return n + 1;
    },
  };
}
