import { now } from '../base/clock.ts';
import { still } from '../base/still.ts';
import { onFired } from '../base/tap-gate.ts';
import { loop } from '../base/timers.ts';
import { trace } from '../base/trace.ts';
import { createSaid, nowhere, type Anchor } from './bubble-host.ts';
import {
  guided,
  showing,
  startGuide,
  type GuideEvent,
  type GuideState,
  type Line,
  type Look,
} from './guide-state.ts';

export function createGuide(o: {
  host: HTMLElement;
  mark(key: string): void;
  linger?: boolean;
}) {
  let state = startGuide({ linger: o.linger }),
    anchor: Anchor = nowhere,
    looking = false;
  const said = createSaid(o.host, () => send({ type: 'Tapped', at: now() }));

  const look: Look = (at) => {
    const by = anchor(at);
    return by === null ? null : still(by.el) ? 'still' : 'moving';
  };

  function draw(was: GuideState['up'], looked: boolean) {
    const up = state.up;
    if (up === null) {
      if (was !== null) said.say(null, null);
      return;
    }
    if (up !== was || looked) said.say(up.line, anchor(up.line.at));
  }

  function watch() {
    if (looking || state.next === null) return;
    looking = true;
    loop((at) => {
      if (state.next !== null && at >= state.next)
        send({ type: 'Ticked', at, look });
      looking = state.next !== null;
      return looking;
    });
  }

  function send(e: GuideEvent) {
    if (e.type === 'Heard' && e.screen !== state.screen)
      trace('guide', `hears ${e.screen}`);
    const was = state.up,
      next = guided(state, e);
    state = next.state;
    if (next.marked !== null) o.mark(next.marked);
    draw(was, e.type === 'Ticked');
    watch();
  }

  onFired((name) => send({ type: 'Acted', name, at: now() }));

  return {
    hear(
      on: string,
      heard: readonly Line[],
      seen: readonly string[],
      at: Anchor
    ) {
      anchor = at;
      send({ type: 'Heard', screen: on, lines: heard, seen, at: now() });
    },
    acted(name: string) {
      send({ type: 'Acted', name, at: now() });
    },
    replay() {
      send({ type: 'Replay', at: now(), look });
    },
    get showing() {
      return showing(state);
    },
  };
}

export type Guide = ReturnType<typeof createGuide>;
