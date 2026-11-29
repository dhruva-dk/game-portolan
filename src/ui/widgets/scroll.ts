import { MOTION, SPACE } from '../base/tokens.ts';
import { dragged } from '../base/touch.ts';
import type { Clocked, Waits } from '../base/hold.ts';

export type Scroll = {
  y: number;
  v: number;
  tween: { from: number; to: number; at: number } | null;
};

type Sample = { dy: number; ms: number };

const LONGEST_FRAME = 48;

export const EDGE = SPACE.gap;

const THUMB_TIMER = 'list thumb';

const easeOut = (t: number) => 1 - (1 - t) ** 3;

export function coasted(
  s: Scroll,
  at: number,
  frame: number,
  most: number
): Scroll {
  const { glide, bounce, settle, rest, to } = MOTION.list;
  const dt = Math.min(LONGEST_FRAME, frame);
  let { y, v, tween } = s;
  if (tween) {
    const t = Math.min(1, (at - tween.at) / to.ms);
    y = tween.from + (tween.to - tween.from) * easeOut(t);
    if (t >= 1) tween = null;
    return { y, v, tween };
  }
  const out = y < 0 ? y : y > most ? y - most : 0;
  if (out !== 0 && Math.abs(v) > rest) {
    v *= Math.exp(-dt / bounce);
    y += v * dt;
  } else if (out !== 0) {
    v = 0;
    const target = out < 0 ? 0 : most;
    y = target + (y - target) * Math.exp(-dt / settle);
    if (Math.abs(y - target) < 0.2) y = target;
  } else if (Math.abs(v) > rest) {
    v *= Math.exp(-dt / glide);
    y += v * dt;
  } else v = 0;
  return { y, v, tween };
}

export const resting = (s: Scroll, most: number) =>
  !s.tween && s.v === 0 && s.y >= 0 && s.y <= most;

const stretched = (over: number, h: number) =>
  Math.sign(over) *
  (1 - 1 / ((Math.abs(over) * MOTION.list.rubber) / h + 1)) *
  h;

export const pulled = (raw: number, most: number, h: number) =>
  raw < 0
    ? stretched(raw, h)
    : raw > most
      ? most + stretched(raw - most, h)
      : raw;

export function flung(samples: readonly Sample[], idle: number): number {
  const span = samples.reduce((a, s) => a + s.ms, 0);
  return idle > MOTION.list.sampled * 16 || span === 0
    ? 0
    : samples.reduce((a, s) => a + s.dy, 0) / span;
}

type Press = {
  readonly id: number;
  readonly moving: boolean;
  readonly x: number;
  readonly y: number;
  readonly at: number;
  readonly samples: readonly Sample[];
};

export type ListState<R = HTMLElement> = Readonly<Scroll> & {
  readonly h: number;
  readonly row: number;
  readonly rows: readonly R[] | null;
  readonly raw: number;
  readonly press: Press | null;
  readonly then: number;
  readonly thumb: boolean;
  readonly frames: boolean;
  readonly waits: Waits;
};

type Point = { id: number; x: number; y: number; stamp: number };

export type ListEvent<R = HTMLElement> =
  | { type: 'Show'; rows: readonly R[] }
  | ({ type: 'Down' } & Point)
  | ({ type: 'Move'; k: number } & Point)
  | { type: 'Lift'; id: number; stamp: number; at: number }
  | { type: 'Wheel'; dy: number; k: number; at: number }
  | { type: 'To'; index: number; instant: boolean; at: number };

export const unscrolled = <R>(h: number, row: number): ListState<R> => ({
  h,
  row,
  rows: null,
  y: 0,
  raw: 0,
  v: 0,
  tween: null,
  press: null,
  then: 0,
  thumb: false,
  frames: false,
  waits: {},
});

const length = <R>(s: ListState<R>) => (s.rows?.length ?? 0) * s.row + 2 * EDGE;

export const mostOf = <R>(s: ListState<R>) => Math.max(0, length(s) - s.h);

const bounded = <R>(s: ListState<R>, at: number) =>
  Math.min(mostOf(s), Math.max(0, at));

const stopped = <R>(s: ListState<R>): ListState<R> => ({
  ...s,
  frames: false,
  tween: null,
  v: 0,
});

const running = <R>(s: ListState<R>, at: number): ListState<R> =>
  s.frames ? s : { ...s, frames: true, then: at };

const unrested = (waits: Waits): Waits =>
  Object.fromEntries(
    Object.entries(waits).filter(([name]) => name !== THUMB_TIMER)
  );

const woken = <R>(s: ListState<R>): ListState<R> => ({
  ...s,
  thumb: length(s) > s.h || s.thumb,
  waits: unrested(s.waits),
});

const lingering = <R>(s: ListState<R>, at: number): ListState<R> => ({
  ...s,
  waits: { ...s.waits, [THUMB_TIMER]: at + MOTION.list.thumb.linger },
});

export function scrolled<R>(
  s: ListState<R>,
  e: ListEvent<R> | Clocked
): ListState<R> {
  switch (e.type) {
    case 'Show': {
      const shown = { ...s, rows: e.rows };
      return s.press?.moving || s.frames
        ? shown
        : { ...shown, y: bounded(shown, s.y) };
    }
    case 'Down':
      if (s.press) return s;
      return {
        ...stopped(s),
        raw: s.y,
        press: {
          id: e.id,
          moving: false,
          x: e.x,
          y: e.y,
          at: e.stamp,
          samples: [],
        },
      };
    case 'Move': {
      const p = s.press;
      if (!p || e.id !== p.id) return s;
      if (!p.moving)
        return dragged(p.x, p.y, e.x, e.y)
          ? { ...s, press: { ...p, moving: true, x: e.x, y: e.y, at: e.stamp } }
          : s;
      const dy = (e.y - p.y) / e.k,
        raw = s.raw - dy;
      return woken({
        ...s,
        raw,
        y: pulled(raw, mostOf(s), s.h),
        press: {
          ...p,
          x: e.x,
          y: e.y,
          at: e.stamp,
          samples: [
            ...p.samples,
            { dy: -dy, ms: Math.max(1, e.stamp - p.at) },
          ].slice(-MOTION.list.sampled),
        },
      });
    }
    case 'Lift': {
      const p = s.press;
      if (!p || e.id !== p.id) return s;
      const lifted = { ...s, press: null };
      if (!p.moving) return lingering(lifted, e.at);
      return running({ ...lifted, v: flung(p.samples, e.stamp - p.at) }, e.at);
    }
    case 'Wheel':
      return lingering(
        woken({ ...stopped(s), y: bounded(s, s.y + e.dy / e.k) }),
        e.at
      );
    case 'To': {
      const target = bounded(s, EDGE + e.index * s.row - (s.h - s.row) / 2),
        still = stopped(s);
      if (e.instant) return { ...still, y: target };
      return running(
        woken({ ...still, tween: { from: s.y, to: target, at: e.at } }),
        e.at
      );
    }
    case 'Frame': {
      if (!s.frames) return s;
      const most = mostOf(s),
        next = coasted(s, e.at, e.at - s.then, most),
        moved = { ...s, ...next, then: e.at };
      return resting(next, most)
        ? lingering({ ...moved, frames: false }, e.at)
        : moved;
    }
    case 'Woke':
      return e.name === THUMB_TIMER
        ? { ...s, thumb: false, waits: unrested(s.waits) }
        : s;
  }
}
