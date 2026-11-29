import { cross, put, type Out3, type Vec3 } from '../math/sphere.ts';

const XYZ = 3;
export interface ShipPose {
  position: Vec3;
  forward: Vec3;
  up: Vec3;
}
export interface PoseOut {
  position: Out3;
  forward: Out3;
  up: Out3;
}

export const poseOut = (): PoseOut => ({
  position: [0, 0, 0],
  forward: [0, 0, 1],
  up: [0, 1, 0],
});

export function copyPose(p: ShipPose, out: PoseOut): PoseOut {
  for (let i = 0; i < XYZ; i++) {
    out.position[i] = p.position[i];
    out.forward[i] = p.forward[i];
    out.up[i] = p.up[i];
  }
  return out;
}

export const port = (pose: ShipPose, out?: Out3): Vec3 =>
  cross(pose.up, pose.forward, out);

export function inFrame(pose: ShipPose, v: Vec3, out?: Out3): Vec3 {
  const u = pose.up,
    f = pose.forward;
  return put(
    out,
    v[0] * (u[1] * f[2] - u[2] * f[1]) +
      v[1] * (u[2] * f[0] - u[0] * f[2]) +
      v[2] * (u[0] * f[1] - u[1] * f[0]),
    v[0] * u[0] + v[1] * u[1] + v[2] * u[2],
    v[0] * f[0] + v[1] * f[1] + v[2] * f[2]
  );
}
