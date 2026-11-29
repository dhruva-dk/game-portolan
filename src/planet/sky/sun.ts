import {
  add,
  dot,
  frameAt,
  normalize,
  put,
  scale,
  transport,
  type Out3,
  type Vec3,
} from '../../math/sphere.ts';

const NOON = 12;
const HALF_DAY = 12;

const LATITUDE = (10 * Math.PI) / 180;
const DECLINATION = (23.44 * Math.PI) / 180;

export interface SunPlaces {
  anchor: Vec3;
  origin: Vec3;
}

export const sunPlaces = (start: Vec3, heart: Vec3): SunPlaces => ({
  anchor: start,
  origin: scale(normalize(heart), -1),
});

export function sunInSky(hours: number, out?: Out3): Vec3 {
  const h = ((hours - NOON) / HALF_DAY) * Math.PI;
  const sl = Math.sin(LATITUDE),
    cl = Math.cos(LATITUDE),
    sd = Math.sin(DECLINATION),
    cd = Math.cos(DECLINATION);
  return put(
    out,
    -cd * Math.sin(h),
    sl * sd + cl * cd * Math.cos(h),
    cl * sd - sl * cd * Math.cos(h)
  );
}

const inFrame = (p: Vec3, a: Vec3): Vec3 => {
  const f = frameAt(p);
  return add(add(scale(f.east, a[0]), f.up, a[1]), f.north, a[2]);
};

export function sunAtOrigin(
  places: SunPlaces,
  hours: number,
  out?: Out3
): Vec3 {
  return carry(
    inFrame(places.anchor, sunInSky(hours)),
    places.anchor,
    places.origin,
    out
  );
}

function carry(s: Vec3, from: Vec3, to: Vec3, out?: Out3): Vec3 {
  const a = normalize(from),
    b = normalize(to),
    y = dot(s, a);
  return normalize(add(transport(add(s, a, -y), a, b), b, y), out);
}

export function sunAt(
  places: SunPlaces,
  hours: number,
  p: Vec3,
  out?: Out3
): Vec3 {
  return carry(sunAtOrigin(places, hours), places.origin, p, out);
}
