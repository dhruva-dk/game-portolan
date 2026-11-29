import { block } from './tap-gate.ts';
import { cancel, later } from './timers.ts';
import { trace } from './trace.ts';

export type Beat = { ms: number; show?: () => void };

export function play(name: string, beats: readonly Beat[]): Promise<void> {
  return new Promise((done) => {
    let at = 0,
      timer: number | undefined;
    const release = block(skip);
    function end() {
      release();
      done();
    }
    function next() {
      timer = undefined;
      const beat = beats[at++];
      if (!beat) {
        trace('show', `${name} played`);
        end();
        return;
      }
      beat.show?.();
      if (beat.ms > 0) timer = later(name, beat.ms, next);
      else next();
    }
    function skip() {
      cancel(timer, 'a tap');
      trace('show', `${name} skipped to its end`);
      while (at < beats.length) beats[at++].show?.();
      end();
    }
    next();
  });
}
