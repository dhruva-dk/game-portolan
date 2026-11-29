import { ARRIVAL_CAMERA } from './tuning.ts';
import type { Eye } from '../render/snapshot.ts';
import type { ShipPose } from '../sim/pose.ts';
import { clamp, smoother } from '../math/scalar.ts';
import { R, add, arc, length, normalize, scale } from '../math/sphere.ts';
import { lookAt, slerp } from '../math/turn.ts';

export function arriving(t: number, ship: ShipPose, chase: Eye): Eye | null {
  if (t >= ARRIVAL_CAMERA.seconds) return null;
  const s = smoother(clamp(t / ARRIVAL_CAMERA.seconds));
  const from = normalize(ship.position),
    to = normalize(chase.position);
  const r0 = Math.log(R + ARRIVAL_CAMERA.height),
    r1 = Math.log(length(chase.position)),
    r = r0 + (r1 - r0) * s;
  const position = scale(arc(from, to, s), Math.exp(r));
  const air = clamp(
      (Math.log(R + ARRIVAL_CAMERA.air) - r) /
        (Math.log(R + ARRIVAL_CAMERA.air) - r1)
    ),
    turn = smoother(air);
  const up = normalize(
    add(scale(ship.forward, 1 - turn), normalize(position), turn)
  );
  const onto = smoother(
    clamp((air - ARRIVAL_CAMERA.onto) / (1 - ARRIVAL_CAMERA.onto))
  );
  return {
    kind: Math.exp(r) - R > ARRIVAL_CAMERA.air ? 'space' : 'air',
    position,
    orientation: slerp(
      lookAt(position, ship.position, up),
      chase.orientation,
      onto
    ),
    fov: ARRIVAL_CAMERA.fov + (chase.fov - ARRIVAL_CAMERA.fov) * turn,
  };
}
