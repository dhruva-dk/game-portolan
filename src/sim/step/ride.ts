import { STEP } from '../fixed-step.ts';
import { hopped, knocked, pose, ride } from '../ride.ts';
import type { Met } from '../fleet-step.ts';
import type { SimState } from '../match-state.ts';

export function ridePhase(
  s: SimState,
  met: Met,
  blew: readonly number[]
): void {
  s.scratch.blown.clear();
  for (const id of blew) s.scratch.blown.add(id);
  for (let i = 0; i < s.fleet.length; i++) {
    const v = s.fleet[i],
      a = s.manned.get(v.id)!;
    if (s.scratch.blown.has(v.id)) a.ride = hopped(a.ride);
    a.ride = ride(
      knocked(a.ride, v.ship, met.jolts[i]),
      v.ship,
      a.top,
      s.sea,
      s.tick * STEP,
      STEP
    );
    a.before = a.after;
    a.after = pose(v.ship, a.ride);
  }
}
