import { MOTION } from '../base/tokens.ts';

export type Line = {
  key: string;
  at: string;
  says: string;
  closes: string | null;
};

export type Look = (at: string) => 'still' | 'moving' | null;

export type GuideState = {
  readonly screen: string | null;
  readonly lines: readonly Line[];
  readonly known: readonly string[];
  readonly up: { readonly line: Line; readonly since: number } | null;
  readonly rest: number;
  readonly replayed: number;
  readonly next: number | null;
  readonly linger: boolean;
};

export type GuideEvent =
  | {
      type: 'Heard';
      screen: string;
      lines: readonly Line[];
      seen: readonly string[];
      at: number;
    }
  | { type: 'Acted'; name: string | null; at: number }
  | { type: 'Tapped'; at: number }
  | { type: 'Ticked'; at: number; look: Look }
  | { type: 'Replay'; at: number; look: Look };

type Guided = { state: GuideState; marked: string | null };

const { chain, linger } = MOTION.guide;

export const startGuide = (o: { linger?: boolean } = {}): GuideState => ({
  screen: null,
  lines: [],
  known: [],
  up: null,
  rest: 0,
  replayed: 0,
  next: null,
  linger: o.linger ?? false,
});

export const showing = (s: GuideState) => s.up?.line.key ?? null;

const due = (s: GuideState) =>
  s.lines.some((line) => !s.known.includes(line.key));

export const waiting = (s: GuideState) => s.up !== null || due(s);

const beat = (due: number, at: number) =>
  due + chain * (Math.floor(Math.max(0, at - due) / chain) + 1);

const hushed = (s: GuideState, at: number): GuideState =>
  s.up === null ? s : { ...s, up: null, rest: at + chain, next: at + chain };

function closed(s: GuideState, at: number): Guided {
  if (s.up === null) return { state: s, marked: null };
  const key = s.up.line.key;
  const fresh = !s.known.includes(key);
  const known = fresh ? [...s.known, key] : s.known;
  return { state: hushed({ ...s, known }, at), marked: fresh ? key : null };
}

const closes = (s: GuideState, name: string | null) => {
  const by = s.up?.line.closes ?? null;
  return (
    name !== null && by !== null && (name === by || name.startsWith(`${by}-`))
  );
};

function looked(s: GuideState, at: number, look: Look): Guided {
  const up = s.up;
  if (up !== null) {
    const there = look(up.line.at) !== null;
    const heard = s.lines.some((line) => line.key === up.line.key);
    if (!there || !heard) return { state: hushed(s, at), marked: null };
    if (s.linger && at - up.since >= linger) return closed(s, at);
    return { state: s, marked: null };
  }
  if (at < s.rest) return { state: s, marked: null };
  const line = s.lines.find(
    (line) => !s.known.includes(line.key) && look(line.at) === 'still'
  );
  const state = line ? { ...s, up: { line, since: at } } : s;
  return { state, marked: null };
}

export function guided(s: GuideState, e: GuideEvent): Guided {
  switch (e.type) {
    case 'Heard': {
      const moved = e.screen !== s.screen;
      const heard: GuideState = {
        ...s,
        screen: e.screen,
        replayed: moved ? 0 : s.replayed,
        up: moved ? null : s.up,
        known: e.seen,
        lines: e.lines,
      };
      const next = heard.next ?? (waiting(heard) ? e.at + chain : null);
      return { state: { ...heard, next }, marked: null };
    }
    case 'Acted':
      return closes(s, e.name) ? closed(s, e.at) : { state: s, marked: null };
    case 'Tapped':
      return closed(s, e.at);
    case 'Ticked': {
      const seen = looked({ ...s, next: null }, e.at, e.look);
      const next =
        seen.state.next ??
        (waiting(seen.state) ? beat(s.next ?? e.at, e.at) : null);
      return { state: { ...seen.state, next }, marked: seen.marked };
    }
    case 'Replay': {
      if (s.up !== null) return closed(s, e.at);
      const shown = s.lines.filter((line) => e.look(line.at) !== null);
      if (shown.length === 0) return { state: s, marked: null };
      const line = shown[s.replayed % shown.length];
      return {
        state: {
          ...s,
          replayed: s.replayed + 1,
          up: { line, since: e.at },
          next: s.next ?? e.at + chain,
        },
        marked: null,
      };
    }
  }
}
