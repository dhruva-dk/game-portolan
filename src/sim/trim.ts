import { clamp, smoothstep } from '../math/scalar.ts';
import type { Vec3 } from '../math/sphere.ts';

const HEAD_TO_WIND = 0.3;

export const BRACED = 0.6;
export const WAY = 1.5;

export const underWay = (speed: number): number => smoothstep(0, WAY, speed);

const side = (wind: Vec3, brace: number): number =>
  Math.abs(wind[0]) < HEAD_TO_WIND * Math.abs(wind[2]) && brace !== 0
    ? Math.sign(brace)
    : Math.sign(wind[0]) || 1;

export function trim(wind: Vec3, speed: number, brace: number): number {
  const sailing = side(wind, brace) * BRACED;
  const rest =
    wind[2] >= 0
      ? clamp(Math.atan2(wind[0], wind[2]), -BRACED, BRACED)
      : sailing;
  return rest + (sailing - rest) * underWay(speed);
}
