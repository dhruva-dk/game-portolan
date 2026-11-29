import { ENDING_CAMERA, CHASE_CAMERA } from './tuning.ts';
import { smoother, smootherIntegral } from '../math/scalar.ts';
import type { Shot } from './chase-camera.ts';

export type Ending = 'sunk' | 'won';

export function endingShot(end: Ending | null, seconds: number): Shot {
  if (!end) return {};
  const f = ENDING_CAMERA[end],
    t = Math.max(0, seconds),
    u = Math.min(1, t / f.rise);
  const spin = f.turn * (u < 1 ? f.rise * smootherIntegral(u) : t - f.rise / 2);
  return {
    boom: CHASE_CAMERA.boom + f.back * smoother(u),
    tilt: f.tilt * smoother(u),
    spin,
  };
}
