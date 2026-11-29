import type { PoseOut, ShipPose } from './pose.ts';
import { add, normalize, put, scale } from '../math/sphere.ts';

export const STEP = 1 / 30;
const MOST = 4;

export interface Tick {
  readonly steps: number;
  readonly between: number;
  readonly banked: number;
}

export const NO_TICK: Tick = { steps: 0, between: 0, banked: 0 };

export function ticked(was: Tick, dt: number, step = STEP): Tick {
  const banked = was.banked + dt,
    steps = Math.min(Math.floor(banked / step), MOST),
    left = Math.min(banked - steps * step, step);
  return { steps, between: left / step, banked: left };
}

export function blendPose(
  a: ShipPose,
  b: ShipPose,
  t: number,
  out?: PoseOut
): ShipPose {
  const fx = a.forward[0] * (1 - t) + b.forward[0] * t,
    fy = a.forward[1] * (1 - t) + b.forward[1] * t,
    fz = a.forward[2] * (1 - t) + b.forward[2] * t;
  const up = normalize(
    add(scale(a.up, 1 - t, out?.up), b.up, t, out?.up),
    out?.up
  );
  const position = add(
    scale(a.position, 1 - t, out?.position),
    b.position,
    t,
    out?.position
  );
  const d = -(fx * up[0] + fy * up[1] + fz * up[2]);
  const forward = normalize(
    put(out?.forward, fx + up[0] * d, fy + up[1] * d, fz + up[2] * d),
    out?.forward
  );
  return out ?? { position, forward, up };
}
