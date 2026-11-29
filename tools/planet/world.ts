import { SEED } from '../../src/planet/world.ts';
import { type Waters } from '../../src/sim/depths.ts';
import { watersAt } from '../sim/waters.ts';
import { landOf, planetOf } from '../../src/planet/land/land.ts';
import type { Planet } from '../../src/planet/land/planet.ts';
import type { Vec3 } from '../../src/math/sphere.ts';

export interface World {
  seed: number;
  planet: Planet;
  depth: (p: Vec3) => number;
  waters: Waters;
  ms: number;
}

export const KEPT = 4;

const made = new Map<number, World>();

export const keptWorlds = (): number[] => [...made.keys()];

export function worldOf(seed: number = SEED): World {
  const kept = made.get(seed);
  if (kept) {
    made.delete(seed);
    made.set(seed, kept);
    return kept;
  }
  for (const old of made.keys()) {
    if (made.size < KEPT) break;
    made.delete(old);
  }
  const t = performance.now();
  const planet = planetOf(seed, landOf(seed));
  const depth = (p: Vec3) => -planet.height(p);
  const waters = watersAt(planet);
  const w = { seed, planet, depth, waters, ms: performance.now() - t };
  made.set(seed, w);
  return w;
}
