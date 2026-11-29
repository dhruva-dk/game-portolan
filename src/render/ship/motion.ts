import {
  copyPose,
  inFrame,
  poseOut,
  type PoseOut,
  type ShipPose,
} from '../../sim/pose.ts';
import {
  distance,
  length,
  put,
  type Out3,
  type Vec3,
} from '../../math/sphere.ts';
import { clamp } from '../../math/scalar.ts';
import { BRACED, trim, underWay } from '../../sim/read.ts';
import {
  EASE,
  MOST_ACCEL,
  MOST_SPINNING,
  JUMP,
  HAUL,
  QUARTER,
  STIR,
  FILLS,
} from './tuning.ts';

const G = 9.81;

export interface Motion {
  pose: PoseOut;
  velocity: Out3;
  accel: Out3;
  spin: Out3;
  spinning: Out3;
}

interface Feeling {
  weight: Vec3;
  spin: Vec3;
  spinning: Vec3;
}
export interface FeelingOut {
  weight: Out3;
  spin: Out3;
  spinning: Out3;
}

export const motionOut = (): Motion => ({
  pose: poseOut(),
  velocity: [0, 0, 0],
  accel: [0, 0, 0],
  spin: [0, 0, 0],
  spinning: [0, 0, 0],
});

const eased = (from: number, to: number, k: number): number =>
  from + (to + from * -1) * k;

export function moved(
  was: Motion | null,
  pose: ShipPose,
  dt: number,
  out: Motion = motionOut()
): Motion {
  if (!was || dt <= 0 || distance(was.pose.position, pose.position) > JUMP) {
    const v = was && dt <= 0 ? was.velocity : null;
    put(out.velocity, v ? v[0] : 0, v ? v[1] : 0, v ? v[2] : 0);
    put(out.accel, 0, 0, 0);
    put(out.spin, 0, 0, 0);
    put(out.spinning, 0, 0, 0);
    copyPose(pose, out.pose);
    return out;
  }
  const a = was.pose,
    b = pose,
    k = 1 - Math.exp(-dt / EASE),
    r = 1 / dt;
  const wv = was.velocity,
    vx = eased(wv[0], (b.position[0] + a.position[0] * -1) * r, k),
    vy = eased(wv[1], (b.position[1] + a.position[1] * -1) * r, k),
    vz = eased(wv[2], (b.position[2] + a.position[2] * -1) * r, k);
  let gx = (vx + wv[0] * -1) * r,
    gy = (vy + wv[1] * -1) * r,
    gz = (vz + wv[2] * -1) * r;
  const lg = Math.sqrt(gx * gx + gy * gy + gz * gz);
  if (lg > MOST_ACCEL) {
    const c = MOST_ACCEL / lg;
    gx = gx * c;
    gy = gy * c;
    gz = gz * c;
  }
  const wa = was.accel;
  put(out.accel, eased(wa[0], gx, k), eased(wa[1], gy, k), eased(wa[2], gz, k));
  const [af0, af1, af2] = a.forward,
    [bf0, bf1, bf2] = b.forward,
    [au0, au1, au2] = a.up,
    [bu0, bu1, bu2] = b.up;
  const pa0 = au1 * af2 - au2 * af1,
    pa1 = au2 * af0 - au0 * af2,
    pa2 = au0 * af1 - au1 * af0,
    pb0 = bu1 * bf2 - bu2 * bf1,
    pb1 = bu2 * bf0 - bu0 * bf2,
    pb2 = bu0 * bf1 - bu1 * bf0;
  const h = 1 / (2 * dt);
  const tx =
      (af1 * bf2 -
        af2 * bf1 +
        (au1 * bu2 - au2 * bu1) +
        (pa1 * pb2 - pa2 * pb1)) *
      h,
    ty =
      (af2 * bf0 -
        af0 * bf2 +
        (au2 * bu0 - au0 * bu2) +
        (pa2 * pb0 - pa0 * pb2)) *
      h,
    tz =
      (af0 * bf1 -
        af1 * bf0 +
        (au0 * bu1 - au1 * bu0) +
        (pa0 * pb1 - pa1 * pb0)) *
      h;
  const ws = was.spin,
    sx = eased(ws[0], tx, k),
    sy = eased(ws[1], ty, k),
    sz = eased(ws[2], tz, k);
  let nx = (sx + ws[0] * -1) * r,
    ny = (sy + ws[1] * -1) * r,
    nz = (sz + ws[2] * -1) * r;
  const ln = Math.sqrt(nx * nx + ny * ny + nz * nz);
  if (ln > MOST_SPINNING) {
    const c = MOST_SPINNING / ln;
    nx = nx * c;
    ny = ny * c;
    nz = nz * c;
  }
  const wn = was.spinning;
  put(
    out.spinning,
    eased(wn[0], nx, k),
    eased(wn[1], ny, k),
    eased(wn[2], nz, k)
  );
  put(out.velocity, vx, vy, vz);
  put(out.spin, sx, sy, sz);
  copyPose(pose, out.pose);
  return out;
}

export function feeling(m: Motion, out?: FeelingOut): Feeling {
  const [px, py, pz] = m.pose.position,
    l = 1 / Math.sqrt(px * px + py * py + pz * pz),
    g = m.accel;
  const weight: Vec3 = [
    px * l * -G + g[0] * -1,
    py * l * -G + g[1] * -1,
    pz * l * -G + g[2] * -1,
  ];
  const w = inFrame(m.pose, weight, out?.weight),
    s = inFrame(m.pose, m.spin, out?.spin);
  const spinning = inFrame(m.pose, m.spinning, out?.spinning);
  return out ?? { weight: w, spin: s, spinning };
}

export const hauled = (
  brace: number,
  wind: Vec3,
  speed: number,
  dt: number
): number =>
  brace + clamp(trim(wind, speed, brace) - brace, -HAUL * dt, HAUL * dt);

export function filling(
  wind: Vec3,
  speed: number,
  brace: number,
  out?: Out3
): Vec3 {
  const a = (brace / BRACED) * QUARTER,
    most = Math.hypot(length(wind), FILLS * speed);
  const gx = most * Math.sin(a) + wind[0] * -STIR,
    gy = 0 + wind[1] * -STIR,
    gz = most * Math.cos(a) + wind[2] * -STIR,
    u = underWay(speed);
  return put(
    out,
    wind[0] * STIR + gx * u,
    wind[1] * STIR + gy * u,
    wind[2] * STIR + gz * u
  );
}
