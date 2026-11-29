import { R, length, type Vec3 } from '../../math/sphere.ts';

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

export function project(e: Sight, q: Vec3, out: Seen): Seen {
  const n = length(q),
    s = R / n;
  const tx = q[0] * s - e.at[0],
    ty = q[1] * s - e.at[1],
    tz = q[2] * s - e.at[2];
  const { c, right, up } = e;
  const z = -(tx * c[0] + ty * c[1] + tz * c[2]);
  out.x = e.cx + (e.f * (tx * right[0] + ty * right[1] + tz * right[2])) / z;
  out.y = e.cy - (e.f * (tx * up[0] + ty * up[1] + tz * up[2])) / z;
  out.facing = ((q[0] * c[0] + q[1] * c[1] + q[2] * c[2]) / n) * e.d - 1;
  return out;
}
