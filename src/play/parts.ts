import type { ShipPose } from '../sim/pose.ts';
import type { Vec3 } from '../math/sphere.ts';
import { NO_LOG, sankNoted, unblasted, type Log } from './deeds.ts';
import { UNDRESSED, undressed, type Dressing } from './dressing.ts';
import type { Teammate } from './teammate.ts';
import type { Held } from './territory-changes.ts';
import { NO_WRECKS, sank, type Wrecks } from './wrecks.ts';

export interface PlayParts {
  readonly dressing: Dressing;
  readonly wrecks: Wrecks;
  readonly log: Log;
  readonly territorial: Held | null;
  readonly teammate: Teammate | null;
  readonly anchored: boolean;
  readonly generation: number;
}

export const IDLE_PARTS: PlayParts = {
  dressing: UNDRESSED,
  wrecks: NO_WRECKS,
  log: NO_LOG,
  territorial: null,
  teammate: null,
  anchored: true,
  generation: 0,
};

export const cleared = (p: PlayParts, lobby: boolean): PlayParts => ({
  ...p,
  dressing: undressed(p.dressing),
  wrecks: NO_WRECKS,
  log: unblasted(p.log),
  generation: p.generation + 1,
  anchored: lobby,
  teammate: null,
});

export function sunkInto(
  p: PlayParts,
  sunk: { id: number; by: number | null; at: Vec3; pose: ShipPose },
  time: number,
  side: number
): PlayParts {
  const { id, by, at, pose } = sunk,
    log = sankNoted(p.log, id, by, at),
    look = p.dressing.looks.get(id);
  return {
    ...p,
    log,
    wrecks: look ? sank(p.wrecks, { id, look, pose, time, side }) : p.wrecks,
  };
}
