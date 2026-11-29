import { now } from '../base/clock.ts';
import { hold, type Clocked } from '../base/hold.ts';
import { still } from '../base/still.ts';
import { onFired } from '../base/tap-gate.ts';
import { trace } from '../base/trace.ts';
import {
  beckon,
  bubbleIn,
  empty,
  foldBubble,
  glow,
  measured,
  nowhere,
  openBubble,
  placeOn,
  sameSpot,
  type Anchor,
  type Beside,
  type Box,
} from './bubble-host.ts';
import {
  guided,
  showing,
  startGuide,
  type GuideState,
  type Line,
  type Look,
} from './guide-state.ts';

export interface Guide {
  hear(
    on: string,
    heard: readonly Line[],
    seen: readonly string[],
    at: Anchor
  ): void;
  acted(name: string): void;
  replay(): void;
  readonly showing: string | null;
}

export type Sight = {
  readonly by: Beside;
  readonly box: Box;
  readonly still: boolean;
};

export type Sights = ReadonlyMap<string, Sight | null>;

export type Said = {
  readonly key: string;
  readonly says: string;
  readonly by: Beside;
  readonly box: Box | null;
  readonly lit: number;
  readonly t: number;
};

export type Guiding = {
  readonly guide: GuideState;
  readonly anchor: Anchor;
  readonly said: Said | null;
  readonly going: Said | null;
  readonly marked: { readonly key: string } | null;
  readonly frames: boolean;
};

export type GuidingEvent =
  | {
      type: 'Heard';
      screen: string;
      lines: readonly Line[];
      seen: readonly string[];
      at: number;
      anchor: Anchor;
    }
  | { type: 'Acted'; name: string | null; at: number }
  | { type: 'Tapped'; at: number }
  | { type: 'Replay'; at: number; sights: Sights }
  | { type: 'Looked'; at: number; sights: Sights | null; box: Box | null };

export const unguided = (o: { linger?: boolean } = {}): Guiding => ({
  guide: startGuide(o),
  anchor: nowhere,
  said: null,
  going: null,
  marked: null,
  frames: false,
});

const lookOf =
  (sights: Sights): Look =>
  (at) => {
    const sight = sights.get(at) ?? null;
    return sight === null ? null : sight.still ? 'still' : 'moving';
  };

const due = (g: GuideState, at: number) => g.next !== null && at >= g.next;

export const looking = (g: GuideState, at: number): readonly string[] =>
  !due(g, at)
    ? []
    : g.up !== null
      ? [g.up.line.at]
      : g.lines.filter((l) => !g.known.includes(l.key)).map((l) => l.at);

export const replaying = (g: GuideState): readonly string[] =>
  g.up !== null ? [] : g.lines.map((l) => l.at);

function bubbled(
  s: Guiding,
  guide: GuideState,
  at: number,
  sights: Sights | null,
  looked: boolean
): Pick<Guiding, 'said' | 'going'> {
  const up = guide.up,
    was = s.guide.up;
  if (up === null)
    return was === null || s.said === null ? s : { said: null, going: s.said };
  if (up === was && !looked) return s;
  const sight = sights?.get(up.line.at) ?? null;
  if (
    s.said !== null &&
    s.said.key === up.line.key &&
    sight?.by.el === s.said.by.el
  )
    return s;
  const going = s.said ?? s.going;
  if (sight === null) return { said: null, going };
  return {
    going,
    said: {
      key: up.line.key,
      says: up.line.says,
      by: sight.by,
      box: empty(sight.box) ? null : sight.box,
      lit: at,
      t: at,
    },
  };
}

function placed(said: Said | null, box: Box | null, at: number) {
  if (said === null) return null;
  const moved =
    box !== null &&
    !empty(box) &&
    (said.box === null || !sameSpot(said.box, box));
  return { ...said, box: moved ? box : said.box, t: at };
}

function stepped(
  s: Guiding,
  e: GuidingEvent,
  guide: GuideState,
  marked: string | null,
  sights: Sights | null,
  looked: boolean
): Guiding {
  const { said, going } = bubbled(s, guide, e.at, sights, looked);
  const next: Guiding = {
    ...s,
    guide,
    said,
    going,
    marked: marked === null ? s.marked : { key: marked },
    anchor: e.type === 'Heard' ? e.anchor : s.anchor,
  };
  const frames = guide.next !== null || said !== null;
  return { ...next, frames };
}

export function guiding(s: Guiding, e: GuidingEvent | Clocked): Guiding {
  switch (e.type) {
    case 'Heard':
    case 'Acted':
    case 'Tapped': {
      const r = guided(s.guide, e);
      if (r.state === s.guide && r.marked === null && e.type !== 'Heard')
        return s;
      return stepped(s, e, r.state, r.marked, null, false);
    }
    case 'Replay': {
      const r = guided(s.guide, { ...e, look: lookOf(e.sights) });
      if (r.state === s.guide && r.marked === null) return s;
      return stepped(s, e, r.state, r.marked, e.sights, false);
    }
    case 'Looked': {
      const moved = placed(s.said, e.box, e.at);
      const lit = moved === null ? s : { ...s, said: moved };
      if (!due(s.guide, e.at)) return lit;
      const sights = e.sights ?? new Map<string, Sight | null>();
      const r = guided(s.guide, {
        type: 'Ticked',
        at: e.at,
        look: lookOf(sights),
      });
      return stepped(lit, e, r.state, r.marked, sights, true);
    }
    default:
      return s;
  }
}

function sightsOf(anchor: Anchor, ats: readonly string[]): Sights {
  return new Map(
    ats.map((at) => {
      const by = anchor(at);
      return [
        at,
        by === null ? null : { by, box: measured(by.el), still: still(by.el) },
      ] as const;
    })
  );
}

export function createGuide(o: {
  host: HTMLElement;
  mark(key: string): void;
  linger?: boolean;
}): Guide {
  const tapped = () => held.send({ type: 'Tapped', at: now() });

  const draw = (a: Guiding, b: Guiding) => {
    if (b.guide.screen !== a.guide.screen)
      trace('guide', `hears ${b.guide.screen}`);
    if (b.marked !== a.marked && b.marked !== null) o.mark(b.marked.key);
    const going = b.going;
    if (going !== a.going && going !== null) {
      const el = bubbleIn(o.host);
      if (el && going.box !== null && going.box !== a.said?.box)
        placeOn(el, going.says, going.by, going.box, a.said?.box != null);
      foldBubble(el, going.key, going.by);
    }
    const said = b.said;
    if (said === null) return;
    if (a.said === null || going !== a.going) {
      const el = openBubble(o.host, said.key, tapped);
      if (said.box !== null) placeOn(el, said.says, said.by, said.box, false);
      beckon(said.by.el);
      return;
    }
    const el = bubbleIn(o.host);
    if (el && said.box !== null && said.box !== a.said.box)
      placeOn(el, said.says, said.by, said.box, a.said.box !== null);
    if (said.t !== a.said.t) glow(said.by.el, said.t - said.lit);
  };

  const held = hold<Guiding, GuidingEvent>(
    unguided({ linger: o.linger }),
    guiding,
    draw,
    (e, s) =>
      e.type === 'Frame'
        ? {
            type: 'Looked',
            at: e.at,
            sights: due(s.guide, e.at)
              ? sightsOf(s.anchor, looking(s.guide, e.at))
              : null,
            box: s.said === null ? null : measured(s.said.by.el),
          }
        : e
  );

  onFired((name) => held.send({ type: 'Acted', name, at: now() }));

  return {
    hear(on, heard, seen, at) {
      held.send({
        type: 'Heard',
        screen: on,
        lines: heard,
        seen,
        at: now(),
        anchor: at,
      });
    },
    acted(name) {
      held.send({ type: 'Acted', name, at: now() });
    },
    replay() {
      const s = held.state;
      held.send({
        type: 'Replay',
        at: now(),
        sights: sightsOf(s.anchor, replaying(s.guide)),
      });
    },
    get showing() {
      return showing(held.state.guide);
    },
  };
}
