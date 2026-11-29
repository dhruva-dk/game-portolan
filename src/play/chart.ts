import type { Vec3 } from '../math/sphere.ts';

export interface Chart {
  name: string;
  points: Float32Array;
  runs: Uint32Array;
  land: Float32Array;
  start: Vec3;
}

export interface PlanetMarks {
  places: readonly [Vec3, Vec3];
  storm: { center: Vec3; radius: number };
}
