import { tick, timeFrom } from '../ui/base/clock.ts';

const LONGEST = 0.1;
const SETTLE_SLICE = 12;

type Loop = (() => void) | null;

export type Frames = {
  each(step: ((dt: number) => void) | null): void;
  drive(renderer: { setAnimationLoop(loop: Loop): unknown }): void;
  next(): Promise<void>;
};

export function createFrames(): Frames {
  timeFrom(() => performance.now());
  let last = performance.now(),
    step: ((dt: number) => void) | null = null,
    waiting: (() => void)[] = [];
  const frame = () => {
    const now = performance.now();
    tick(now);
    const dt = Math.min((now - last) / 1000, LONGEST);
    last = now;
    const woken = waiting;
    waiting = [];
    for (const wake of woken) wake();
    step?.(dt);
  };
  let page = requestAnimationFrame(function pump() {
    page = requestAnimationFrame(pump);
    frame();
  });
  return {
    each(next) {
      step = next;
    },
    drive(renderer) {
      cancelAnimationFrame(page);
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
