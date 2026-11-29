import { SOUND_SPACE } from './tuning.ts';
import { bearingFrom, type Eye } from '../render/snapshot.ts';
import type { Vec3 } from '../math/sphere.ts';
import { SMOOTH_CUBIC } from '../math/scalar.ts';

const EDGE_FADE = 0.2;
const PAN_WIDTH = 0.85;
const BEHIND_DULL = 0.35;

export interface Heard {
  audible: boolean;
  delay: number;
  gain: number;
  cutoff: number;
  pan: number;
}

export const heard = (): Heard => ({
  audible: false,
  delay: 0,
  gain: 0,
  cutoff: SOUND_SPACE.open,
  pan: 0,
});

export function rolloff(meters: number, reach: number): number {
  if (meters >= reach) return 0;
  const edge = Math.min(1, (reach - meters) / (reach * EDGE_FADE));
  return (
    Math.min(1, SOUND_SPACE.near / Math.max(SOUND_SPACE.near, meters)) **
      SOUND_SPACE.fall *
    edge *
    edge *
    (SMOOTH_CUBIC - 2 * edge)
  );
}

export const cutoffAt = (meters: number) =>
  Math.max(
    SOUND_SPACE.floor,
    SOUND_SPACE.open / (1 + meters / SOUND_SPACE.dull)
  );

export const panOf = (bearing: number) => PAN_WIDTH * Math.sin(bearing);

export function hear(eye: Eye, p: Vec3, reach: number, out: Heard): Heard {
  const dx = p[0] - eye.position[0],
    dy = p[1] - eye.position[1],
    dz = p[2] - eye.position[2];
  const meters = Math.sqrt(dx * dx + dy * dy + dz * dz),
    gain = rolloff(meters, reach);
  out.audible = gain >= SOUND_SPACE.quiet;
  out.delay = meters / SOUND_SPACE.speed;
  out.gain = gain;
  const bearing = bearingFrom(eye, p),
    behind = Math.max(0, -Math.cos(bearing));
  out.cutoff = cutoffAt(meters) * (1 - BEHIND_DULL * behind);
  out.pan = panOf(bearing);
  return out;
}

export function close(out: Heard, gain = 1): Heard {
  out.audible = true;
  out.delay = 0;
  out.gain = gain;
  out.cutoff = SOUND_SPACE.open;
  out.pan = 0;
  return out;
}
