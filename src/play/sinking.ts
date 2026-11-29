import { SINKING } from './tuning.ts';
import type { PoseOut, ShipPose } from '../sim/pose.ts';
import { add, cross, normalize, rotateAbout } from '../math/sphere.ts';

export function sinking(
  pose: ShipPose,
  seconds: number,
  side: number,
  out?: PoseOut
): ShipPose | null {
  const t = seconds / SINKING.seconds;
  if (t >= 1) return null;
  const list = SINKING.list * Math.min(1, 2 * t) * side,
    trim = SINKING.trim * t * t;
  const up1 = rotateAbout(pose.up, pose.forward, list),
    beam = normalize(cross(up1, pose.forward));
  const forward = rotateAbout(pose.forward, beam, -trim, out?.forward),
    up = rotateAbout(up1, beam, -trim, out?.up);
  const position = add(
    pose.position,
    pose.up,
    -SINKING.depth * t * t,
    out?.position
  );
  return out ?? { position, forward, up };
}
