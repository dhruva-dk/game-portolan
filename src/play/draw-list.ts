import type { GunKind } from '../sim/gun-kinds.ts';
import { poseOut, type PoseOut } from '../sim/pose.ts';
import type { Ball } from '../sim/read.ts';
import type { BallDraw, Look, ShipDraw } from '../render/snapshot.ts';
import { add, put, type Out3, type Vec3 } from '../math/sphere.ts';

interface Drawing extends ShipDraw {
  pose: PoseOut;
  velocity: Out3;
  held: { kind: GunKind; aim: Vec3 };
}
interface Flight extends BallDraw {
  at: Out3;
}

export interface DrawList {
  readonly ships: Drawing[];
  readonly slots: Drawing[];
  readonly flying: Flight[];
  readonly flights: Flight[];
}

export const drawListOf = (): DrawList => ({
  ships: [],
  slots: [],
  flying: [],
  flights: [],
});

export function slotOf(
  dl: DrawList,
  n: number,
  id: number,
  look: Look,
  afloat: boolean
): Drawing {
  const d =
    (dl.ships[n] =
    dl.slots[n] ??=
      {
        id,
        pose: poseOut(),
        look,
        velocity: [0, 0, 0],
        afloat,
        gun: null,
        wear: 0,
        held: { kind: 'cannon', aim: [0, 0, 1] },
      });
  d.id = id;
  d.look = look;
  d.afloat = afloat;
  put(d.velocity, 0, 0, 0);
  d.gun = null;
  d.wear = 0;
  return d;
}

export function armedWith(
  d: Drawing,
  gun: { kind: GunKind },
  aim: Vec3
): ShipDraw['gun'] {
  d.held.kind = gun.kind;
  d.held.aim = aim;
  return d.held;
}

export function shipsDrawn(dl: DrawList, n: number): readonly ShipDraw[] {
  dl.ships.length = n;
  return dl.ships;
}

export function ballsDrawn(
  dl: DrawList,
  all: readonly Ball[],
  seconds: number
): readonly BallDraw[] {
  const { flying, flights } = dl;
  for (let i = 0; i < all.length; i++) {
    const b = all[i],
      d = (flights[i] ??= { at: [0, 0, 0], way: b.v, gun: b.kind, to: b.to });
    add(b.p, b.v, seconds, d.at);
    d.way = b.v;
    d.gun = b.kind;
    d.to = b.to;
    flying[i] = d;
  }
  flying.length = all.length;
  return flying;
}
