import { MOTION } from '../base/tokens.ts';

export type Scroll = {
  y: number;
  v: number;
  tween: { from: number; to: number; at: number } | null;
};

type Sample = { dy: number; ms: number };

const LONGEST_FRAME = 48;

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
