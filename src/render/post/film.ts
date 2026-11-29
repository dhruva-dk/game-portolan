import { frameId, hash, screenCoordinate, uint, vec4 } from 'three/tsl';
import type { FloatNode, Vec3Node, Vec4Node } from '../tsl.ts';

const ROW_PRIME = 4099;
const FNV_PRIME = 16777619;
const SALT = 0x3c6ef372;
const BYTE = 255;

const noise = (k: number): FloatNode => {
  const pixel = uint(screenCoordinate.x).add(
    uint(screenCoordinate.y).mul(ROW_PRIME)
  );
  return hash(pixel.add(uint(frameId).mul(FNV_PRIME)).add(uint(k * SALT + 1)));
};

export const film = (c: Vec3Node): Vec4Node =>
  vec4(c.add(noise(0).add(noise(1)).sub(1).div(BYTE)), 1);
