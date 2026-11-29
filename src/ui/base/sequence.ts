import { now } from './clock.ts';
import { hold, type Clocked, type Waits } from './hold.ts';
import { block } from './tap-gate.ts';
import { trace } from './trace.ts';

export type Beat = { ms: number; show?: () => void };

export interface Playing {
  readonly shown: number;
  readonly waits: Waits;
  readonly ended: 'played' | 'skipped' | null;
}

export type PlayEvent =
  | { readonly type: 'Go'; readonly at: number }
  | { readonly type: 'Skip' };

export const unplayed: Playing = { shown: 0, waits: {}, ended: null };

export function played(
  s: Playing,
  e: PlayEvent | Clocked,
  name: string,
  ms: readonly number[]
): Playing {
  if (s.ended !== null) return s;
  if (e.type === 'Skip')
    return { shown: ms.length, waits: {}, ended: 'skipped' };
  if (e.type === 'Frame' || (e.type === 'Woke' && e.name !== name)) return s;
  let shown = s.shown;
  while (shown < ms.length) {
    const wait = ms[shown++];
    if (wait > 0) return { shown, waits: { [name]: e.at + wait }, ended: null };
  }
  return { shown, waits: {}, ended: 'played' };
}

export function play(name: string, beats: readonly Beat[]): Promise<void> {
  return new Promise((done) => {
    const ms = beats.map((b) => b.ms);
    const release = block(() => held.send({ type: 'Skip' }));
    const held = hold<Playing, PlayEvent>(
      unplayed,
      (s, e) => played(s, e, name, ms),
      (was, s) => {
        if (s.ended === 'skipped') trace('show', `${name} skipped to its end`);
        for (let i = was.shown; i < s.shown; i++) beats[i].show?.();
        if (s.ended === null) return;
        if (s.ended === 'played') trace('show', `${name} played`);
        release();
        done();
      }
    );
    held.send({ type: 'Go', at: now() });
  });
}
