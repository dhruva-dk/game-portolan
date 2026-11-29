import { R, dot, length, type Vec3 } from '../../math/sphere.ts';

export interface Sight {
  at: Vec3;
  c: Vec3;
  right: Vec3;
  up: Vec3;
  f: number;
  cx: number;
  cy: number;
  d: number;
}

export interface Seen {
  x: number;
  y: number;
  facing: number;
}
const toward: [number, number, number] = [0, 0, 0];

export function project(e: Sight, q: Vec3, out: Seen): Seen {
  const n = length(q),
    s = R / n;
  toward[0] = q[0] * s - e.at[0];
  toward[1] = q[1] * s - e.at[1];
  toward[2] = q[2] * s - e.at[2];
  const z = -dot(toward, e.c);
  out.x = e.cx + (e.f * dot(toward, e.right)) / z;
  out.y = e.cy - (e.f * dot(toward, e.up)) / z;
  out.facing = (dot(q, e.c) / n) * e.d - 1;
  return out;
}
