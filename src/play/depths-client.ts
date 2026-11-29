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

interface Desk {
  readonly worker: Worker;
  readonly asked: Map<string, (spawns: Spawn[]) => void>;
  readonly dealing: Map<string, Promise<MatchSpawns>>;
}

const vec = (b: Float64Array, i: number): Vec3 => [b[i], b[i + 1], b[i + 2]];

const keyOf = (match: number, count: number): string => `${match}/${count}`;

function dealOn(
  desk: Desk,
  match: number,
  count: number
): Promise<MatchSpawns> {
  const key = keyOf(match, count),
    known = desk.dealing.get(key);
  if (known) return known;
  const dealt = new Promise<MatchSpawns>((resolve) => {
    desk.asked.set(key, (spawns) => resolve({ match, spawns }));
    const ask: DepthAsk = { match, count };
    desk.worker.postMessage(ask);
  });
  desk.dealing.set(key, dealt);
  return dealt;
}

function spawned(
  desk: Desk,
  {
    match,
    count,
    spawns: b,
  }: { match: number; count: number; spawns: Float64Array }
): void {
  const key = keyOf(match, count);
  const spawn = (_: unknown, i: number): Spawn => ({
    at: vec(b, SPAWN_WORDS * i),
    heading: vec(b, SPAWN_WORDS * i + XYZ),
  });
  desk.asked.get(key)?.(Array.from({ length: b.length / SPAWN_WORDS }, spawn));
  desk.asked.delete(key);
}

export function watersOf(
  seed: number,
  land: Land
): Promise<{ waters: WaterCharts; deal: Dealer }> {
  const worker = new Worker(new URL('./depths-worker.ts', import.meta.url), {
    type: 'module',
  });
  const desk: Desk = { worker, asked: new Map(), dealing: new Map() };
  const deal: Dealer = (match, count) => dealOn(desk, match, count);
  return new Promise((resolve, reject) => {
    worker.onmessage = (e: MessageEvent<DepthAnswer>) => {
      if ('match' in e.data) {
        spawned(desk, e.data);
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
