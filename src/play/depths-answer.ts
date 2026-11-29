import { berths, measureWaters, type SpawnPoints } from '../sim/depths.ts';
import { planetOf, type Land } from '../planet/land/land.ts';
import type { Vec3 } from '../math/sphere.ts';

export type Sounding =
  | { seed: number; land: Land }
  | { match: number; count: number };

export type Sounded =
  | { open: Uint8Array; clear: Uint8Array; berths: Float64Array }
  | { match: number; spawns: Float64Array };

export function sounder(): (asked: Sounding) => {
  reply: Sounded;
  transfer: Transferable[];
} {
  let kept: { water: SpawnPoints; depth: (p: Vec3) => number } | null = null;
  return (asked) => {
    if ('match' in asked) {
      const { match, count } = asked;
      const dealt = kept ? berths(kept.water, match, count, kept.depth) : [];
      const spawns = Float64Array.from(
        dealt.flatMap((b) => [...b.at, ...b.heading])
      );
      return { reply: { match, spawns }, transfer: [spawns.buffer] };
    }
    const planet = planetOf(asked.seed, asked.land);
    const depth = (p: Vec3) => -planet.height(p);
    const { open, clear, water } = measureWaters(depth);
    kept = { water, depth };
    const points = Float64Array.from(water.points.flat());
    return {
      reply: { open, clear, berths: points },
      transfer: [open.buffer, clear.buffer, points.buffer],
    };
  };
}
