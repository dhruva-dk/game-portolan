import { tick, timeFrom } from './clock.ts';

const LONGEST = 0.1;
const SETTLE_SLICE = 12;
const FRAME_MS = 1000 / 60;

type Loop = (() => void) | null;

export interface FrameHost {
  now(): number;
  frame(run: () => void): number;
  unframe(id: number): void;
  wake(run: () => void, ms: number): number;
  unwake(id: number): void;
  hidden(): boolean;
  onVisibility(change: () => void): void;
}

export type Frames = {
  each(step: ((dt: number) => void) | null): void;
  drive(renderer: { setAnimationLoop(loop: Loop): unknown }): void;
  next(): Promise<void>;
};

export const pageHost: FrameHost = {
  now: () => performance.now(),
  frame: (run) => requestAnimationFrame(run),
  unframe: (id) => cancelAnimationFrame(id),
  wake: (run, ms) => window.setTimeout(run, ms),
  unwake: (id) => window.clearTimeout(id),
  hidden: () => document.hidden,
  onVisibility: (change) =>
    document.addEventListener('visibilitychange', change),
};

export function createFrames(host: FrameHost): Frames {
  timeFrom(host.now);
  let last = host.now(),
    step: ((dt: number) => void) | null = null,
    waiting: (() => void)[] = [],
    away = 0;
  const frame = () => {
    const now = host.now();
    tick(now);
    const dt = Math.min((now - last) / 1000, LONGEST);
    last = now;
    const woken = waiting;
    waiting = [];
    for (const wake of woken) wake();
    step?.(dt);
  };
  const beat = () => {
    away = host.wake(beat, FRAME_MS);
    tick(host.now());
  };
  const shown = () => {
    host.unwake(away);
    away = 0;
    if (host.hidden()) away = host.wake(beat, FRAME_MS);
  };
  host.onVisibility(shown);
  shown();
  let page = host.frame(function pump() {
    page = host.frame(pump);
    frame();
  });
  return {
    each(next) {
      step = next;
    },
    drive(renderer) {
      host.unframe(page);
      renderer.setAnimationLoop(frame);
    },
    next: () => new Promise((wake) => waiting.push(wake)),
  };
}

export function settleSlice(): () => boolean {
  const until = performance.now() + SETTLE_SLICE;
  return () => performance.now() < until;
}

export function stopwatch(): () => number {
  const from = performance.now();
  return () => performance.now() - from;
}
