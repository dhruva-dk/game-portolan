import type { Look } from '../render/snapshot.ts';
import type { Vec3 } from '../math/sphere.ts';
import { hold, type Clocked } from '../ui/base/hold.ts';
import { now } from '../ui/base/clock.ts';
import { MOTION } from '../ui/base/tokens.ts';

const PAPER_LIFT: Vec3 = [0.86, 0.8, 0.68];

const mix = (a: Vec3, b: Vec3, t: number): Vec3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

const eased = (t: number) => 1 - (1 - t) ** 3;

const inked = (t: number) =>
  t < 0.5 ? 1 - eased(t * 2) : eased((t - 0.5) * 2);

const same = (a: Look, b: Look) =>
  a.pattern === b.pattern &&
  a.emblem === b.emblem &&
  a.paint.every((c, i) => c === b.paint[i]) &&
  a.sail.every((c, i) => c === b.sail[i]);

export interface Tween {
  readonly from: Look;
  readonly sails: number;
  readonly start: number;
}

export interface Painting {
  readonly shown: Look;
  readonly to: Look;
  readonly tween: Tween | null;
  readonly frames: boolean;
}

export type PaintEvent = {
  readonly type: 'Paint';
  readonly look: Look;
  readonly again: boolean;
  readonly at: number;
};

export const unpainted = (first: Look): Painting => ({
  shown: first,
  to: first,
  tween: null,
  frames: false,
});

export function lookAt(from: Look, look: Look, sails: number, t: number) {
  const e = eased(t),
    lift = Math.sin(Math.PI * t) * MOTION.repaint.lift;
  return {
    paint: mix(mix(from.paint, look.paint, e), PAPER_LIFT, lift),
    sail: mix(mix(from.sail, look.sail, e), PAPER_LIFT, lift * sails),
    pattern: t < 0.5 ? from.pattern : look.pattern,
    emblem: t < 0.5 ? from.emblem : look.emblem,
    ink: from.emblem === look.emblem ? 1 : inked(t),
  };
}

export function painted(s: Painting, e: PaintEvent | Clocked): Painting {
  switch (e.type) {
    case 'Paint':
      return !e.again && same(e.look, s.to)
        ? s
        : {
            ...s,
            to: e.look,
            tween: { from: s.shown, sails: e.again ? 0 : 0.5, start: e.at },
            frames: true,
          };
    case 'Frame': {
      const tw = s.tween;
      if (!tw) return s;
      const ms = MOTION.repaint.ms,
        t = ms > 0 ? Math.min(1, (e.at - tw.start) / ms) : 1;
      return {
        ...s,
        shown: lookAt(tw.from, s.to, tw.sails, t),
        tween: t < 1 ? tw : null,
        frames: t < 1,
      };
    }
    default:
      return s;
  }
}

export function painter(
  paint: (look: Look) => void,
  first: Look
): (look: Look, again?: boolean) => void {
  const held = hold<Painting, PaintEvent>(
    unpainted(first),
    painted,
    (was, s) => {
      if (s.shown !== was.shown) paint(s.shown);
    }
  );
  return (look, again = false) =>
    held.send({ type: 'Paint', look, again, at: now() });
}
