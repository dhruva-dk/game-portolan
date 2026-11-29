import { onFired } from '../base/tap-gate.ts';
import { MOTION } from '../base/tokens.ts';
import { createSaid, still, type Anchor, type Beside } from './bubble-host.ts';
import { trace } from '../base/trace.ts';

export type Line = {
  key: string;
  at: string;
  says: string;
  closes: string | null;
};

export function createUncle(o: {
  host: HTMLElement;
  mark(key: string): void;
  linger?: boolean;
}) {
  let known = new Set<string>();
  let screen: string | null = null,
    lines: readonly Line[] = [],
    anchor: Anchor = () => null,
    up: Line | null = null,
    since = 0,
    rest = 0,
    replayed = 0,
    timer = 0;
  const said = createSaid(o.host, () => close(true));
  const now = () => performance.now();

  const soon = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(tick, MOTION.uncle.chain);
  };

  const after = () => {
    rest = now() + MOTION.uncle.chain;
    soon();
  };

  const due = () => lines.some((line) => !known.has(line.key));

  function tick() {
    timer = 0;
    show();
    if (up || due()) soon();
  }

  function hush() {
    if (!up) return;
    up = null;
    said.say(null, null);
    after();
  }

  function close(marked: boolean) {
    if (!up) return;
    const was = up;
    if (marked && !known.has(was.key)) {
      known.add(was.key);
      o.mark(was.key);
    }
    hush();
  }

  function open(line: Line, by: Beside) {
    up = line;
    since = now();
    said.say(line, by);
  }

  function hold() {
    if (!up) return;
    const by = anchor(up.at),
      key = up.key;
    if (by === null || !lines.some((line) => line.key === key)) hush();
    else if (o.linger && now() - since >= MOTION.uncle.linger) close(true);
    else said.say(up, by);
  }

  function show() {
    if (up) return hold();
    if (now() < rest) return;
    for (const line of lines) {
      if (known.has(line.key)) continue;
      const by = anchor(line.at);
      if (by && still(by.el)) return open(line, by);
    }
  }

  const closing = (name: string) =>
    up !== null &&
    up.closes !== null &&
    (name === up.closes || name.startsWith(`${up.closes}-`));

  onFired((name) => {
    if (name !== null && closing(name)) close(true);
  });

  return {
    hear(
      on: string,
      heard: readonly Line[],
      seen: readonly string[],
      at: Anchor
    ) {
      if (on !== screen) {
        trace('uncle', `hears ${on}`);
        screen = on;
        replayed = 0;
        if (up) {
          up = null;
          said.say(null, null);
        }
      }
      known = new Set(seen);
      lines = heard;
      anchor = at;
      if (timer === 0 && (up || due())) soon();
    },
    acted(name: string) {
      if (closing(name)) close(true);
    },
    replay() {
      if (up) return close(true);
      const shown = lines.filter((line) => anchor(line.at) !== null);
      if (shown.length === 0) return;
      const line = shown[replayed++ % shown.length],
        by = anchor(line.at);
      if (by) open(line, by);
    },
    get showing() {
      return up?.key ?? null;
    },
  };
}

export type Uncle = ReturnType<typeof createUncle>;
