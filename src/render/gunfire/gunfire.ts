import { uniform } from 'three/tsl';
import type { Light } from '../sky/light.ts';
import type { BallDraw, ShipDraw } from '../snapshot.ts';
import type { Eye } from '../view/view.ts';
import type { Vec3 } from '../../math/sphere.ts';
import { createBalls } from './balls.ts';
import { createMarks } from './marks.ts';
import {
  createPuffs,
  puffShot,
  puffSink,
  puffSplash,
  puffStrike,
  puffsDrawn,
  puffsWorn,
} from './puffs.ts';
import type { GunKind } from '../../sim/gun-kinds.ts';

export function createGunfire(light: Light) {
  const now = uniform(0);
  const pixel = uniform(0);
  const balls = createBalls(pixel),
    marks = createMarks(pixel, now),
    puffs = createPuffs(light, now);

  return {
    meshes: [...balls.meshes, marks.mesh, puffs.mesh],
    shot: (time: number, from: Vec3, dir: Vec3, gun: GunKind) =>
      puffShot(puffs, time, from, dir, gun),
    splash: (time: number, at: Vec3, land: boolean, gun: GunKind) =>
      puffSplash(puffs, time, at, land, gun),
    strike: (
      time: number,
      at: Vec3,
      ram: boolean,
      shield: boolean,
      broke: boolean
    ) => puffStrike(puffs, time, at, ram, shield, broke),
    sink: (time: number, at: Vec3) => puffSink(puffs, time, at),
    draw(
      time: number,
      flying: readonly BallDraw[],
      ships: readonly ShipDraw[],
      eye: Vec3
    ) {
      now.value = time;
      puffsWorn(puffs, time, ships, eye);
      const n = balls.draw(flying);
      marks.draw(flying, n);
      puffsDrawn(puffs, time, flying, n);
    },
    update(eye: Readonly<Eye>) {
      pixel.value = eye.pixel;
    },
  };
}
