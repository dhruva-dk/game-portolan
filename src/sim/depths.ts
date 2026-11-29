import { navGridFrom, measureDepths, type NavGrid } from './route.ts';
import { spawnPoints, type SpawnPoints, type Spawn } from './spawn.ts';
import type { Depth } from './grounding.ts';
import type { Planet, Rise } from '../planet/land/planet.ts';
import type { Vec3 } from '../math/sphere.ts';
import { flat, type Hull } from '../planet/sea/swell.ts';

export interface Soundings {
  chart: NavGrid;
  water: SpawnPoints;
}

export interface Berthed {
  match: number;
  spawns: readonly Spawn[];
}

export interface Waters extends Soundings {
  depth: Depth;
  rises: readonly Rise[];
  sea: Hull;
  berthed?: Berthed;
}

export type Ground = Pick<Planet, 'height' | 'rises'>;

export function sounded(depth: Depth) {
  const { open, clear } = measureDepths(depth);
  return { open, clear, water: spawnPoints(depth) };
}

export const watered = (
  ground: Ground,
  soundings: Soundings,
  sea: Hull = flat
): Waters => ({
  ...soundings,
  depth: (p: Vec3) => -ground.height(p),
  rises: ground.rises,
  sea,
});

export function watersAt(ground: Ground, sea: Hull = flat): Waters {
  const s = sounded((p: Vec3) => -ground.height(p));
  return watered(ground, { chart: navGridFrom(s), water: s.water }, sea);
}
