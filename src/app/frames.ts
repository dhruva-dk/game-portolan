import { tick } from '../ui/base/clock.ts';

const LONGEST = 0.1;

type Loop = (() => void) | null;

export type Frames = {
  each(step: ((dt: number) => void) | null): void;
  drive(renderer: { setAnimationLoop(loop: Loop): unknown }): void;
};

export function createFrames(): Frames {
  let last = performance.now(),
    step: ((dt: number) => void) | null = null;
  const frame = () => {
    const now = performance.now();
    tick(now);
    const dt = Math.min((now - last) / 1000, LONGEST);
    last = now;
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
  };
}

export function budget(ms: number): () => boolean {
  const until = performance.now() + ms;
  return () => performance.now() < until;
}

export function stopwatch(): () => number {
  const from = performance.now();
  return () => performance.now() - from;
}
