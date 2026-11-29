import type { Look } from '../render/snapshot.ts';
import type { PoseOut, ShipPose } from '../sim/pose.ts';
import { sinking } from './sinking.ts';

interface Wreck {
  id: number;
  look: Look;
  pose: ShipPose;
  time: number;
  side: number;
}

export function createWrecks() {
  let wrecks: Wreck[] = [];
  const wreckAt = (w: Wreck, now: number, out?: PoseOut) =>
    sinking(w.pose, now - w.time, w.side, out);
  return {
    clear() {
      wrecks = [];
    },
    sank(w: Wreck) {
      wrecks.push(w);
    },
    settle(now: number) {
      while (wrecks.length && !wreckAt(wrecks[0], now)) wrecks.shift();
    },
    draw(
      now: number,
      n: number,
      slot: (n: number, id: number, look: Look) => { pose: PoseOut }
    ): number {
      for (const w of wrecks)
        if (wreckAt(w, now, slot(n, w.id, w.look).pose)) n++;
      return n;
    },
    poseOf(id: number, now: () => number): ShipPose | null {
      for (const w of wrecks) if (w.id === id) return wreckAt(w, now());
      return null;
    },
  };
}
