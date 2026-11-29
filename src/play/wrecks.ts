import type { Look } from '../render/snapshot.ts';
import type { PoseOut, ShipPose } from '../sim/pose.ts';
import { sinking } from './sinking.ts';

interface Wreck {
  readonly id: number;
  readonly look: Look;
  readonly pose: ShipPose;
  readonly time: number;
  readonly side: number;
}

export type Wrecks = readonly Wreck[];

export const NO_WRECKS: Wrecks = [];

const wreckAt = (w: Wreck, now: number, out?: PoseOut) =>
  sinking(w.pose, now - w.time, w.side, out);

export const sank = (wrecks: Wrecks, w: Wreck): Wrecks => [...wrecks, w];

export function settled(wrecks: Wrecks, now: number): Wrecks {
  let gone = 0;
  while (gone < wrecks.length && !wreckAt(wrecks[gone], now)) gone++;
  return gone === 0 ? wrecks : wrecks.slice(gone);
}

export function drawWrecks(
  wrecks: Wrecks,
  now: number,
  n: number,
  slot: (n: number, id: number, look: Look) => { pose: PoseOut }
): number {
  for (const w of wrecks) if (wreckAt(w, now, slot(n, w.id, w.look).pose)) n++;
  return n;
}

export function wreckPose(
  wrecks: Wrecks,
  id: number,
  now: number
): ShipPose | null {
  for (const w of wrecks) if (w.id === id) return wreckAt(w, now);
  return null;
}
