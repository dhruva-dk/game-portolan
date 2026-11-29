import { now } from './clock.ts';
import { hold, type Clocked } from './hold.ts';

export type Count = {
  id: string;
  at: number;
  ms: number;
  before: string;
  value(k: number): string;
  attr?: string;
};

export const eased = (k: number) => 1 - (1 - k) ** 3;

export const counted = (
  id: string,
  at: number,
  ms: number,
  from: number,
  to: number,
  shown: (n: number) => string
): Count => ({
  id,
  at,
  ms,
  before: shown(from),
  value: (k) => shown(Math.round(from + (to - from) * eased(k))),
});

export const morphed = (
  id: string,
  attr: string,
  at: number,
  ms: number,
  shown: (k: number) => string
): Count => ({
  id,
  attr,
  at,
  ms,
  before: shown(0),
  value: (k) => shown(eased(k)),
});

export interface Ticking {
  readonly counts: readonly Count[];
  readonly start: number;
  readonly ks: readonly number[];
  readonly frames: boolean;
  readonly runs: number;
  readonly finished: number;
  readonly settled: number;
}

export type TickEvent =
  | {
      readonly type: 'Run';
      readonly counts: readonly Count[];
      readonly at: number;
    }
  | { readonly type: 'Finish' };

export const unticked: Ticking = {
  counts: [],
  start: 0,
  ks: [],
  frames: false,
  runs: 0,
  finished: 0,
  settled: 0,
};

export function ticked(s: Ticking, e: TickEvent | Clocked): Ticking {
  switch (e.type) {
    case 'Run':
      return {
        ...s,
        counts: e.counts,
        start: e.at,
        ks: e.counts.map(() => -1),
        frames: true,
        runs: s.runs + 1,
      };
    case 'Finish':
      return {
        ...s,
        ks: s.counts.map(() => 1),
        frames: false,
        finished: s.finished + 1,
      };
    case 'Frame': {
      if (!s.frames) return s;
      const t = e.at - s.start;
      const ks = s.counts.map((c) =>
        t < c.at ? -1 : Math.min(1, (t - c.at) / c.ms)
      );
      const live = ks.some((k) => k < 1);
      return {
        ...s,
        ks,
        frames: live,
        settled: live ? s.settled : s.settled + 1,
      };
    }
    default:
      return s;
  }
}

export interface Ticker {
  run(next: Count[]): void;
  finish(): void;
}

export function createTicker(
  host: () => Element | null,
  settled: () => void = () => undefined
): Ticker {
  const set = (c: Count, text: string) => {
    const node = host()?.querySelector(`#${c.id}`);
    if (!node) return;
    if (c.attr === undefined) {
      if (node.textContent !== text) node.textContent = text;
      return;
    }
    if (node.getAttribute(c.attr) !== text) node.setAttribute(c.attr, text);
  };
  const shown = (c: Count, k: number) => (k < 0 ? c.before : c.value(k));
  const held = hold<Ticking, TickEvent>(unticked, ticked, (was, s) => {
    if (s.runs !== was.runs) s.counts.forEach((c) => set(c, c.before));
    else if (s.finished !== was.finished)
      s.counts.forEach((c) => set(c, c.value(1)));
    else s.counts.forEach((c, i) => set(c, shown(c, s.ks[i])));
    if (s.settled !== was.settled) settled();
  });
  return {
    run: (counts) => held.send({ type: 'Run', counts, at: now() }),
    finish: () => held.send({ type: 'Finish' }),
  };
}
