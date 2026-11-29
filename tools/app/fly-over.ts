import {
  R,
  add,
  cross,
  dot,
  frameAt,
  normalize,
  scale,
  type Vec3,
} from '../../src/math/sphere.ts';
import type { DressedShip } from '../play/debug.ts';
import type {
  Eye,
  ShipDraw,
  Snapshot,
  StormDraw,
} from '../../src/render/snapshot.ts';
import { KINDS } from '../../src/sim/gun-kinds.ts';
import { createStorm } from '../../src/sim/storm.ts';
import { createFly } from './fly.ts';
import { asked, damage, degrees, kindOf, number, params } from './params.ts';
import { demoShips } from './demo-ships.ts';
import type { Plan, Stage } from './plan.ts';
import { RACE_STORM } from './race-setup.ts';
import { FLEET_SIZE } from '../../src/sim/tuning.ts';

interface Flown {
  readonly fly: (dt: number) => Eye;
  readonly storm: (seconds: number) => StormDraw;
  readonly ships: ShipDraw[];
  clock: number;
}

function flown(f: Flown, dt: number): Snapshot {
  const eye = f.fly(dt);
  f.clock += dt;
  return {
    eye,
    clock: f.clock,
    storm: f.storm(f.clock),
    ships: f.ships,
    own: null,
    balls: [],
    loot: [],
    blasts: [],
  };
}

function flyer(
  element: HTMLElement,
  start: Vec3,
  others: readonly DressedShip[],
  storm: (seconds: number) => StormDraw
) {
  const cap = storm(0),
    c = cap.center,
    out = normalize(add(start, c, -dot(start, c))),
    a = cap.radius - number('wall', 0) / R;
  const over = params().has('wall')
    ? add(scale(c, Math.cos(a)), out, Math.sin(a))
    : start;
  const away = add(scale(out, Math.cos(a)), c, -Math.sin(a)),
    { north, east } = frameAt(over);
  const fly = createFly(element, {
    lat: params().has('lat') ? number('lat', 0) * degrees : Math.asin(over[1]),
    lon: params().has('lon')
      ? number('lon', 0) * degrees
      : Math.atan2(-over[2], over[0]),
    height: number('alt', 10),
    bearing:
      number('yaw', 0) * degrees +
      (params().has('wall')
        ? Math.atan2(dot(away, east), dot(away, north))
        : 0),
    pitch: number('look', -6) * degrees,
  });
  const kind = params().get('kind'),
    armed = (i: number, o: DressedShip): ShipDraw['gun'] =>
      kind === null
        ? null
        : {
            kind: kind === 'all' ? KINDS[i % KINDS.length] : kindOf(kind),
            aim: normalize(add(o.heading, cross(o.heading, o.at), 0.6)),
          };
  const ships: ShipDraw[] = others.map((o, i) => ({
    id: i,
    pose: { position: scale(o.at, R), forward: o.heading, up: o.at },
    look: o.look,
    velocity: scale(o.heading, number('way', 0)),
    afloat: true,
    gun: armed(i, o),
    wear: damage?.wear ?? 0,
  }));
  const f: Flown = { fly, storm, ships, clock: 0 };
  return (dt: number): Snapshot => flown(f, dt);
}

export const room = () => Math.max(FLEET_SIZE.most, number('ships', 0) + 1);

export function flyOver(setup: Plan['setup']): Plan {
  return {
    kind: 'sea',
    setup,
    run({ stage: s }: { stage: Stage }, cover) {
      void s.ready.then(() => cover.show(false));
      const closing = createStorm(
        s.world.seed,
        (p) => -s.world.planet.height(p),
        RACE_STORM
      );
      s.draw(
        flyer(
          s.canvas,
          s.start.at,
          demoShips(s.start.at, room(), s.world.seed, asked),
          (t) => closing(setup.hold ?? t)
        )
      );
    },
  };
}
