import { LOBBY_FOCI } from './tuning.ts';
import type { Vec3 } from '../math/sphere.ts';
import type { ShipPose } from '../sim/pose.ts';
import type { Eye } from '../render/snapshot.ts';
import {
  LOOSE,
  REST,
  WHOLE,
  dragged,
  eyeOut,
  focused,
  framed,
  lobbyEye,
  relaxed,
  type EyeOut,
  type Framing,
  type Orbit,
  type Side,
} from './lobby-camera.ts';
import { PARTS, type Focus, type PartType } from './tuning.ts';

export interface Staging {
  framing: Readonly<Framing>;
  focus?: string | null;
}

export interface LobbySeat {
  readonly ground: (p: Vec3) => number;
  readonly floor: (p: Vec3) => number;
  readonly orbit: Orbit;
  readonly into: EyeOut;
  readonly framing: Framing;
  readonly seat: { orbit: Orbit; focus: Focus; side: Side };
  stepped: Eye | null;
  floorAt: number;
  wanted: Readonly<Framing>;
  part: PartType | null;
}

export function lobbySeatOf(
  ground: (p: Vec3) => number,
  rise: (p: Vec3, time: number) => number
): LobbySeat {
  const orbit: Orbit = { ...REST };
  const ls: LobbySeat = {
    ground,
    floor: (p) => Math.max(ground(p), rise(p, ls.floorAt)),
    orbit,
    into: eyeOut(),
    framing: { center: [0, 0], size: 1 },
    seat: { orbit, focus: { ...LOOSE }, side: 1 },
    stepped: null,
    floorAt: 0,
    wanted: WHOLE,
    part: null,
  };
  return ls;
}

function reframe(ls: LobbySeat) {
  ls.framing.center[0] = ls.wanted.center[0];
  ls.framing.center[1] = ls.wanted.center[1];
  ls.framing.size = ls.wanted.size;
}

export function resetSeat(ls: LobbySeat) {
  Object.assign(ls.orbit, REST);
  ls.stepped = null;
  ls.wanted = WHOLE;
  ls.part = null;
  Object.assign(ls.seat.focus, LOOSE);
  reframe(ls);
}

export function stageSeat(ls: LobbySeat, to: Staging | null, eased = false) {
  const cut = ls.wanted === WHOLE && !eased;
  ls.wanted = to?.framing ?? WHOLE;
  ls.part = PARTS.find((p) => p === to?.focus) ?? null;
  if (cut) reframe(ls);
}

export function stepSeat(
  ls: LobbySeat,
  pose: ShipPose,
  look: { x: number; y: number; held: boolean },
  dt: number,
  clock: number
) {
  const { orbit, seat, framing, into } = ls;
  dragged(orbit, look, orbit);
  if (!look.held) relaxed(orbit, dt, orbit);
  focused(seat.focus, ls.part ? LOBBY_FOCI[ls.part] : LOOSE, dt);
  ls.floorAt = clock;
  framed(framing, ls.wanted, dt);
  into.center[0] = framing.center[0];
  into.center[1] = framing.center[1];
  into.size = framing.size;
  ls.stepped = lobbyEye(pose, seat, ls.floorAt, ls.floor, into);
}

export const seatEye = (
  ls: LobbySeat,
  pose: ShipPose,
  clock: number,
  shaken: (eye: Eye) => Eye
): Eye =>
  ls.stepped ?? shaken(lobbyEye(pose, ls.seat, clock, ls.ground, ls.into));
