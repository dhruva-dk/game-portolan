import type { Vec3 } from '../../src/math/sphere.ts';

export function fromLatLon(lat: number, lon: number): Vec3 {
  return [
    Math.cos(lat) * Math.cos(lon),
    Math.sin(lat),
    -Math.cos(lat) * Math.sin(lon),
  ];
}
