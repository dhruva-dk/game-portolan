import { IDLE_SHIP } from '../../src/app/idle-ship.ts';
import type { Livery } from '../../src/livery/livery.ts';
import {
  add,
  along,
  cross,
  dot,
  frameAt,
  normalize,
  scale,
  type Vec3,
} from '../../src/math/sphere.ts';
import { lookOf } from '../../src/play/livery-look.ts';
import { rivalLivery } from '../play/rival-livery.ts';
import type { DressedShip } from '../play/debug.ts';
import { degrees, number, params } from './params.ts';

export function demoShips(
  south: Vec3,
  most: number,
  seed: number,
  livery: Livery
): DressedShip[] {
  const others: DressedShip[] = [];
  const ships = Math.min(number('ships', 0), most),
    { up, north } = frameAt(south),
    way = number('way', 0);
  const pack = params().has('pack');
  for (let i = 0; i < ships; i++) {
    const row = Math.floor(i / 10),
      col = (i % 10) - 4.5;
    const out = pack
        ? 40 + 40 * row
        : ([30, 60, 100, 150][i] ?? 150 + (i - 3) * 40),
      side = pack
        ? col * (12 + 4 * row)
        : i < 4
          ? [0, -12, 25, -40][i]
          : (i % 2 ? 1 : -1) * 30 * i;
    const p = along(along(up, north, out).p, cross(north, up), side).p,
      u = normalize(p);
    const t = normalize(add(north, u, -dot(north, u))),
      heading =
        [1.9, -0.6, 2.8, 0.9][i % 4] + i - number('heading', 0) * degrees;
    const forward = add(
      scale(t, Math.cos(heading)),
      cross(u, t),
      Math.sin(heading)
    );
    others.push({
      at: u,
      heading: forward,
      look: lookOf(rivalLivery(seed, i + 1, livery)),
      fixedHelm:
        way > 0 ? { course: null, throttle: way / IDLE_SHIP.topSpeed } : null,
    });
  }
  return others;
}
