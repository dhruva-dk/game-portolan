import { spawnsFor, measureWaters, type SpawnPoints } from '../sim/depths.ts';
import { planetOf, type Land } from '../planet/land/land.ts';
import type { Vec3 } from '../math/sphere.ts';

export type DepthAsk =
  | { seed: number; land: Land }
  | { match: number; count: number };

export type DepthAnswer =
  | { open: Uint8Array; clear: Uint8Array; points: Float64Array }
  | { match: number; spawns: Float64Array };

export function depthAnswers(): (asked: DepthAsk) => {
  reply: DepthAnswer;
  transfer: Transferable[];
} {
  let kept: { water: SpawnPoints; depth: (p: Vec3) => number } | null = null;
  return (asked) => {
    if ('match' in asked) {
      const { match, count } = asked;
      const dealt = kept ? spawnsFor(kept.water, match, count, kept.depth) : [];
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
      reply: { open, clear, points },
      transfer: [open.buffer, clear.buffer, points.buffer],
    };
  };
}
