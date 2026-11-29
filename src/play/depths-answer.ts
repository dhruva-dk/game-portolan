import { spawnsFor, measureWaters, type SpawnPoints } from '../sim/depths.ts';
import { planetOf, type Land } from '../planet/land/land.ts';
import type { Vec3 } from '../math/sphere.ts';

export type DepthAsk =
  | { seed: number; land: Land }
  | { match: number; count: number };

export type DepthAnswer =
  | { open: Uint8Array; clear: Uint8Array; points: Float64Array }
  | { match: number; count: number; spawns: Float64Array };

export interface Measured {
  readonly water: SpawnPoints;
  readonly depth: (p: Vec3) => number;
}

export function depthAnswer(
  waters: Measured | null,
  asked: DepthAsk
): { waters: Measured | null; reply: DepthAnswer; transfer: Transferable[] } {
  if ('match' in asked) {
    const { match, count } = asked;
    const dealt = waters
      ? spawnsFor(waters.water, match, count, waters.depth)
      : [];
    const spawns = Float64Array.from(
      dealt.flatMap((b) => [...b.at, ...b.heading])
    );
    return {
      waters,
      reply: { match, count, spawns },
      transfer: [spawns.buffer],
    };
  }
  const planet = planetOf(asked.seed, asked.land);
  const depth = (p: Vec3) => -planet.height(p);
  const { open, clear, water } = measureWaters(depth);
  const points = Float64Array.from(water.points.flat());
  return {
    waters: { water, depth },
    reply: { open, clear, points },
    transfer: [open.buffer, clear.buffer, points.buffer],
  };
}
