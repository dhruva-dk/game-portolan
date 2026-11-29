import type { Sighter } from '../sim/step.ts';
import { STEP } from '../../src/sim/fixed-step.ts';
import { SHIP } from '../../src/sim/tuning.ts';
import { CHASE_CAMERA } from '../../src/play/tuning.ts';
import type { Sight } from '../../src/sim/sight.ts';
import type { Seen } from '../../src/sim/bot/bot.ts';
import { random } from '../../src/math/random.ts';
import {
  add,
  cross,
  normalize,
  place,
  toward,
  type Vec3,
} from '../../src/math/sphere.ts';

export const THUMBS = {
  steady: { lag: 0.2, wander: 0.04 },
  sloppy: { lag: 0.3, wander: 0.07 },
} as const;
export type Thumb = keyof typeof THUMBS;
const isThumb = (name: string): name is Thumb => name in THUMBS;

export function thumbNamed(name: string): Thumb {
  if (!isThumb(name))
    throw new Error(`no thumb "${name}" (${Object.keys(THUMBS).join(', ')})`);
  return name;
}
const EVERY: readonly [number, number] = [0.4, 1.0],
  FOLLOW = 3;

interface Thumbing {
  readonly wander: number;
  readonly lagged: number;
  readonly draw: () => number;
  readonly seen: Vec3[];
  foeId: number;
  off: [number, number];
  to: [number, number];
  t: number;
}

function sighted(th: Thumbing, own: Seen, foe: Seen | null): Sight {
  const { draw, seen, wander: WANDER } = th;
  const deck = place(own.ship.at, CHASE_CAMERA.focus);
  if (!foe) {
    th.foeId = -1;
    seen.length = 0;
    return { from: deck, dir: own.ship.heading };
  }
  if (foe.id !== th.foeId) {
    th.foeId = foe.id;
    seen.length = 0;
  }
  seen.push(foe.ship.at);
  if (seen.length > th.lagged) seen.shift();
  const mark = place(seen[0], SHIP.rig / 2);
  th.t -= STEP;
  if (th.t <= 0) {
    th.t = EVERY[0] + (EVERY[1] - EVERY[0]) * draw();
    const a = 2 * Math.PI * draw(),
      r = WANDER * Math.sqrt(draw());
    th.to = [r * Math.cos(a), r * Math.sin(a)];
  }
  const { off, to } = th;
  const k = Math.min(1, FOLLOW * STEP);
  th.off = [off[0] + (to[0] - off[0]) * k, off[1] + (to[1] - off[1]) * k];
  const up = own.ship.at,
    ahead = toward(up, seen[0]) ?? own.ship.heading,
    right = cross(ahead, up);
  const look = normalize(add(mark, deck, -1)),
    eye = add(
      add(deck, right, CHASE_CAMERA.shoulder),
      look,
      -CHASE_CAMERA.boom
    );
  const on = normalize(add(mark, eye, -1)),
    across = normalize(cross(on, normalize(eye))),
    lift = cross(across, on);
  return {
    from: eye,
    dir: normalize(add(add(on, across, th.off[0]), lift, th.off[1])),
  };
}

export function standIn(seed: number, thumb: Thumb = 'steady'): Sighter {
  const { lag: LAG, wander } = THUMBS[thumb];
  const th: Thumbing = {
    wander,
    lagged: Math.max(1, Math.round(LAG / STEP)),
    draw: random(seed >>> 0),
    seen: [],
    foeId: -1,
    off: [0, 0],
    to: [0, 0],
    t: 0,
  };
  return (own, foe) => sighted(th, own, foe);
}
