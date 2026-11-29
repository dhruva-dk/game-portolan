type Timer = { id: number; at: number; act: (now: number) => void };

type ClockState = {
  now: number;
  frame: number;
  issued: number;
  timers: readonly Timer[];
};

export const STOPPED: ClockState = { now: 0, frame: 0, issued: 0, timers: [] };

const NEXT_FRAME = -Infinity;

export function scheduled(
  state: ClockState,
  ms: number | null,
  act: Timer['act'],
  from: number = state.now
): { state: ClockState; id: number } {
  const id = state.issued + 1,
    at = ms === null ? NEXT_FRAME : Math.max(state.now, from) + Math.max(0, ms);
  return {
    id,
    state: { ...state, issued: id, timers: [...state.timers, { id, at, act }] },
  };
}

export function dropped(state: ClockState, id: number): ClockState {
  const timers = state.timers.filter((t) => t.id !== id);
  return timers.length === state.timers.length ? state : { ...state, timers };
}

export function advanced(
  state: ClockState,
  now: number
): { state: ClockState; due: readonly Timer[] } {
  const at = Math.max(state.now, now),
    due: Timer[] = [],
    waiting: Timer[] = [];
  for (const t of state.timers) (t.at <= at ? due : waiting).push(t);
  due.sort((a, b) => a.at - b.at || a.id - b.id);
  return {
    due,
    state: { ...state, now: at, frame: state.frame + 1, timers: waiting },
  };
}

let state = STOPPED,
  firing: Set<number> | null = null,
  source: (() => number) | null = null;

export function timeFrom(read: () => number): void {
  source = read;
}

export const now = (): number =>
  source === null ? state.now : Math.max(state.now, source());

export const frame = (): number => state.frame;

export const waiting = (): number => state.timers.length;

export function after(ms: number, act: () => void): number {
  const next = scheduled(state, ms, act, now());
  state = next.state;
  return next.id;
}

export function nextFrame(act: (now: number) => void): number {
  const next = scheduled(state, null, act);
  state = next.state;
  return next.id;
}

export function drop(id: number | undefined): boolean {
  if (id === undefined) return false;
  if (firing?.delete(id)) return true;
  const next = dropped(state, id);
  if (next === state) return false;
  state = next;
  return true;
}

export function tick(at: number): void {
  const next = advanced(state, at);
  state = next.state;
  const live = (firing = new Set(next.due.map((t) => t.id)));
  for (const t of next.due) {
    if (!live.delete(t.id)) continue;
    try {
      t.act(state.now);
    } catch (thrown) {
      queueMicrotask(() => {
        throw thrown;
      });
    }
  }
  firing = null;
}

export function resetClock(): void {
  state = STOPPED;
  firing = null;
  source = null;
}
