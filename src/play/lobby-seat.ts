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
  type Framing,
  type Orbit,
  type Side,
} from './lobby-camera.ts';
import { PARTS, type Focus, type PartType } from './tuning.ts';

interface Staging {
  framing: Readonly<Framing>;
  focus?: string | null;
}

export function createLobbySeat(
  ground: (p: Vec3) => number,
  rise: (p: Vec3, time: number) => number
) {
  let berth: Eye | null = null,
    floorAt = 0;
  const orbit: Orbit = { ...REST },
    berthed = eyeOut(),
    floor = (p: Vec3) => Math.max(ground(p), rise(p, floorAt));
  let wanted: Readonly<Framing> = WHOLE,
    part: PartType | null = null;
  const framing: Framing = { center: [0, 0], size: 1 },
    seat: { orbit: Orbit; focus: Focus; side: Side } = {
      orbit,
      focus: { ...LOOSE },
      side: 1,
    };
  const reframe = () => {
    framing.center[0] = wanted.center[0];
    framing.center[1] = wanted.center[1];
    framing.size = wanted.size;
  };

  return {
    reset() {
      Object.assign(orbit, REST);
      berth = null;
      wanted = WHOLE;
      part = null;
      Object.assign(seat.focus, LOOSE);
      reframe();
    },
    stage(to: Staging | null, eased = false) {
      const cut = wanted === WHOLE && !eased;
      wanted = to?.framing ?? WHOLE;
      part = PARTS.find((p) => p === to?.focus) ?? null;
      if (cut) reframe();
    },
    side(side: Side) {
      seat.side = side;
    },
    step(
      pose: ShipPose,
      look: { x: number; y: number; held: boolean },
      dt: number,
      clock: number
    ) {
      dragged(orbit, look, orbit);
      if (!look.held) relaxed(orbit, dt, orbit);
      focused(seat.focus, part ? LOBBY_FOCI[part] : LOOSE, dt);
      floorAt = clock;
      framed(framing, wanted, dt);
      berthed.center[0] = framing.center[0];
      berthed.center[1] = framing.center[1];
      berthed.size = framing.size;
      berth = lobbyEye(pose, seat, floorAt, floor, berthed);
    },
    eye(pose: ShipPose, clock: number, shaken: (eye: Eye) => Eye): Eye {
      return berth ?? shaken(lobbyEye(pose, seat, clock, ground, berthed));
    },
  };
}
