import { berths, type SpawnPoints } from '../sim/spawn.ts';
import { measureWaters } from '../sim/depths.ts';
import { planetOf, type Land } from '../planet/land/land.ts';
import type { Vec3 } from '../math/sphere.ts';

let kept: { water: SpawnPoints; depth: (p: Vec3) => number } | null = null;

self.onmessage = (
  e: MessageEvent<
    { seed: number; land: Land } | { match: number; count: number }
  >
) => {
  if ('match' in e.data) {
    const { match, count } = e.data;
    const dealt = kept ? berths(kept.water, match, count, kept.depth) : [];
    const spawns = Float64Array.from(
      dealt.flatMap((b) => [...b.at, ...b.heading])
    );
    self.postMessage({ match, spawns }, { transfer: [spawns.buffer] });
    return;
  }
  const planet = planetOf(e.data.seed, e.data.land);
  const depth = (p: Vec3) => -planet.height(p);
  const { open, clear, water } = measureWaters(depth);
  kept = { water, depth };
  const points = Float64Array.from(water.points.flat());
  self.postMessage(
    { open, clear, berths: points },
    { transfer: [open.buffer, clear.buffer, points.buffer] }
  );
};
