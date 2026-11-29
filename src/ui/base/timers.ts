import { after, drop, nextFrame, now } from './clock.ts';
import { trace, watch } from './trace.ts';

const pending = new Map<number, string>();

watch('timers', () => [...pending.values()]);

export function later(name: string, ms: number, act: () => void): number {
  const id = after(ms, () => {
    pending.delete(id);
    trace('timer', `fire ${name}`);
    act();
  });
  pending.set(id, name);
  trace('timer', `set ${name}`, { ms: Math.round(ms) });
  return id;
}

export function cancel(id: number | undefined, by?: string): void {
  if (id === undefined) return;
  drop(id);
  const name = pending.get(id);
  if (name === undefined) return;
  pending.delete(id);
  trace('timer', `clear ${name}`, by === undefined ? undefined : { by });
}

export const wait = (name: string, ms: number): Promise<void> =>
  new Promise((done) => later(name, ms, done));

export function loop(step: (at: number) => boolean): () => void {
  let id = 0;
  const run = (at: number) => {
    id = step(at) ? nextFrame(run) : 0;
  };
  id = nextFrame(run);
  return () => {
    drop(id);
    id = 0;
  };
}

export function tween(ms: number, step: (t: number) => void): () => void {
  const from = now();
  return loop((at) => {
    const t = ms > 0 ? Math.min(1, (at - from) / ms) : 1;
    step(t);
    return t < 1;
  });
}
