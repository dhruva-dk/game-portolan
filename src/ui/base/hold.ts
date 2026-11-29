import { now } from './clock.ts';
import { cancel, later, loop } from './timers.ts';

export type Waits = Readonly<Record<string, number>>;

export type Held = object & {
  readonly waits?: Waits;
  readonly frames?: boolean;
};

export type Woke = {
  readonly type: 'Woke';
  readonly name: string;
  readonly at: number;
};
export type Framed = { readonly type: 'Frame'; readonly at: number };
export type Clocked = Woke | Framed;

export interface Hold<S, E> {
  send(event: E): void;
  readonly state: S;
}

const NONE: Waits = {};

export function hold<S extends Held, E>(
  start: S,
  reduce: (state: S, event: E | Clocked) => S,
  draw: (before: S, after: S) => void,
  sense: (event: Clocked, state: S) => E | Clocked = (event) => event
): Hold<S, E> {
  let state = start,
    busy = false,
    framing = false;
  const queue: (E | Clocked)[] = [];
  const timers = new Map<string, { at: number; id: number }>();

  function sync() {
    const waits = state.waits ?? NONE;
    for (const [name, t] of timers)
      if (waits[name] !== t.at) {
        timers.delete(name);
        cancel(t.id);
      }
    for (const [name, at] of Object.entries(waits)) {
      if (timers.has(name)) continue;
      const id = later(name, at - now(), () => {
        timers.delete(name);
        send(sense({ type: 'Woke', name, at: now() }, state));
      });
      timers.set(name, { at, id });
    }
    if (state.frames !== true || framing) return;
    framing = true;
    loop((at) => {
      if (state.frames === true) send(sense({ type: 'Frame', at }, state));
      framing = state.frames === true;
      return framing;
    });
  }

  function send(event: E | Clocked) {
    queue.push(event);
    if (busy) return;
    busy = true;
    try {
      for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
        const before = state;
        state = reduce(before, next);
        if (state !== before) draw(before, state);
        sync();
      }
    } finally {
      busy = false;
      queue.length = 0;
    }
  }

  sync();
  return {
    send,
    get state() {
      return state;
    },
  };
}
