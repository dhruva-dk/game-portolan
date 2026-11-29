import {
  type MatchSpawns,
  navGridFrom,
  type Spawn,
  type WaterCharts,
} from '../sim/depths.ts';
import type { Land } from '../planet/land/land.ts';
import type { DepthAnswer, DepthAsk } from './depths-answer.ts';
import type { Vec3 } from '../math/sphere.ts';
import { XYZ } from '../math/sphere.ts';

const SPAWN_WORDS = 6;

export type Dealer = (match: number, count: number) => Promise<MatchSpawns>;

export function watersOf(
  seed: number,
  land: Land
): Promise<{ waters: WaterCharts; deal: Dealer }> {
  const worker = new Worker(new URL('./depths-worker.ts', import.meta.url), {
    type: 'module',
  });
  const asked = new Map<number, (spawns: Spawn[]) => void>(),
    dealing = new Map<string, Promise<MatchSpawns>>();
  const deal: Dealer = (match, count) => {
    const key = `${match}/${count}`,
      known = dealing.get(key);
    if (known) return known;
    const dealt = new Promise<MatchSpawns>((resolve) => {
      asked.set(match, (spawns) => resolve({ match, spawns }));
      const ask: DepthAsk = { match, count };
      worker.postMessage(ask);
    });
    dealing.set(key, dealt);
    return dealt;
  };
  const vec = (b: Float64Array, i: number): Vec3 => [b[i], b[i + 1], b[i + 2]];
  return new Promise((resolve, reject) => {
    worker.onmessage = (e: MessageEvent<DepthAnswer>) => {
      if ('match' in e.data) {
        const { match, spawns: b } = e.data;
        const spawn = (_: unknown, i: number): Spawn => ({
          at: vec(b, SPAWN_WORDS * i),
          heading: vec(b, SPAWN_WORDS * i + XYZ),
        });
        asked.get(match)?.(
          Array.from({ length: b.length / SPAWN_WORDS }, spawn)
        );
        asked.delete(match);
        return;
      }
      const b = e.data.points,
        points = Array.from({ length: b.length / XYZ }, (_, i) =>
          vec(b, XYZ * i)
        );
      resolve({
        waters: { chart: navGridFrom(e.data), water: { points } },
        deal,
      });
    };
    worker.onerror = (e) => reject(new Error(e.message));
    const ask: DepthAsk = { seed, land };
    worker.postMessage(ask);
  });
}
