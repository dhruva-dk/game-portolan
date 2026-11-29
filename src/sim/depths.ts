import { navGridFrom, measureDepths, type NavGrid } from './route.ts';
import { spawnPoints, type SpawnPoints, type Spawn } from './spawn.ts';
import type { Depth } from './grounding.ts';
export { navGridFrom } from './route.ts';
export { spawnsFor, type Spawn, type SpawnPoints } from './spawn.ts';
import type { Planet, Rise } from '../planet/land/planet.ts';
import type { Vec3 } from '../math/sphere.ts';
import { flat, type Hull } from '../planet/sea/swell.ts';

export interface WaterCharts {
  chart: NavGrid;
  water: SpawnPoints;
}

export interface MatchSpawns {
  match: number;
  spawns: readonly Spawn[];
}

export interface Waters extends WaterCharts {
  depth: Depth;
  rises: readonly Rise[];
  sea: Hull;
  dealt?: MatchSpawns;
}

export type Ground = Pick<Planet, 'height' | 'rises'>;

export function measureWaters(depth: Depth) {
  const { open, clear } = measureDepths(depth);
  return { open, clear, water: spawnPoints(depth) };
}

export const watersFrom = (
  ground: Ground,
  charts: WaterCharts,
  sea: Hull = flat
): Waters => ({
  ...charts,
  depth: (p: Vec3) => -ground.height(p),
  rises: ground.rises,
  sea,
});

export function watersAt(ground: Ground, sea: Hull = flat): Waters {
  const s = measureWaters((p: Vec3) => -ground.height(p));
  return watersFrom(ground, { chart: navGridFrom(s), water: s.water }, sea);
}
