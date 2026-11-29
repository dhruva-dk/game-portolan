import { flat, type Hull } from '../../src/planet/sea/swell.ts';
import { navGridFrom } from '../../src/sim/nav-grid.ts';
import {
  measureWaters,
  watersFrom,
  type Ground,
  type Waters,
} from '../../src/sim/depths.ts';
import type { Vec3 } from '../../src/math/sphere.ts';

export function watersAt(ground: Ground, sea: Hull = flat): Waters {
  const s = measureWaters((p: Vec3) => -ground.height(p));
  return watersFrom(ground, { chart: navGridFrom(s), water: s.water }, sea);
}
