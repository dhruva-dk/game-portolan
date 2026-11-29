import { now } from '../base/clock.ts';
import { createTicker, type Count } from '../base/count-up.ts';
import { hold, type Clocked, type Waits } from '../base/hold.ts';
import { placed, reflow } from '../base/page.ts';
import { whenStill } from '../base/still.ts';

const REST = 'landed rest';

const finished = (el: Element) =>
  el.getAnimations({ subtree: true }).forEach((a) => a.finish());

export interface Page {
  readonly w: number;
  readonly h: number;
  readonly art: Node;
  readonly counts: readonly Count[];
}

export interface Landed {
  readonly pages: number;
  readonly page: Page | null;
  readonly on: boolean;
  readonly done: boolean;
  readonly moving: number;
  readonly waits: Waits;
  readonly finished: number;
  readonly lifted: number;
  readonly cleared: number;
}

export type LandEvent =
  | {
      readonly type: 'Land';
      readonly page: Page;
      readonly rest: number;
      readonly at: number;
    }
  | { readonly type: 'Ended'; readonly page: number }
  | { readonly type: 'Finish' }
  | { readonly type: 'Clear' }
  | { readonly type: 'Lift' };

export const unlanded: Landed = {
  pages: 0,
  page: null,
  on: false,
  done: true,
  moving: 0,
  waits: {},
  finished: 0,
  lifted: 0,
  cleared: 0,
};

const lifted = (l: Landed): Landed => ({
  ...l,
  on: false,
  waits: {},
  lifted: l.on ? l.lifted + 1 : l.lifted,
});

const ended = (l: Landed, page: number): Landed => {
  if (page !== l.pages || !l.on) return l;
  const moving = l.moving - 1;
  return { ...l, moving, done: moving === 0 ? true : l.done };
};

const finishedOf = (l: Landed): Landed => ({
  ...l,
  waits: {},
  done: true,
  finished: l.finished + 1,
});

export function landed(l: Landed, e: LandEvent | Clocked): Landed {
  switch (e.type) {
    case 'Land':
      return {
        ...lifted(l),
        pages: l.pages + 1,
        page: e.page,
        on: true,
        done: false,
        moving: 3,
        waits: { [REST]: e.at + e.rest },
      };
    case 'Ended':
      return ended(l, e.page);
    case 'Woke':
      return e.name === REST ? ended({ ...l, waits: {} }, l.pages) : l;
    case 'Finish':
      return finishedOf(l);
    case 'Clear': {
      const done = finishedOf(l);
      return { ...done, on: false, cleared: l.on ? l.cleared + 1 : l.cleared };
    }
    case 'Lift':
      return lifted(l);
    default:
      return l;
  }
}

export interface Landing {
  readonly node: Element | null;
  readonly done: boolean;
  land(
    w: number,
    h: number,
    page: Node,
    counts: Count[],
    rest: number
  ): Element;
  finish(): void;
  clear(): void;
  lift(): void;
}

export function createLanding(
  body: HTMLElement,
  leaves: 'tossed' | 'leafed'
): Landing {
  const current = () =>
    Array.from(body.children).find((c) => c.classList.contains('landed')) ??
    null;
  const ticker = createTicker(current, () =>
    held.send({ type: 'Ended', page: held.state.pages })
  );

  const draw = (was: Landed, l: Landed) => {
    if (l.lifted !== was.lifted) {
      const old = current();
      if (old) {
        finished(old);
        old.classList.remove('landed');
        reflow(old);
        old.classList.add(leaves);
        whenStill(old, () => old.remove(), { subtree: true });
      }
    }
    if (l.finished !== was.finished) {
      const node = current();
      if (node) finished(node);
      ticker.finish();
    }
    if (l.cleared !== was.cleared) current()?.remove();
    if (l.pages !== was.pages && l.page) {
      const { w, h, art, counts } = l.page;
      body.style.width = `${w}px`;
      body.style.height = `${h}px`;
      const next = placed(body, 0, 0, w, h);
      next.append(art);
      next.classList.add('landed');
      const page = l.pages;
      ticker.run([...counts]);
      whenStill(next, () => held.send({ type: 'Ended', page }), {
        subtree: true,
      });
    }
  };

  const held = hold<Landed, LandEvent>(unlanded, landed, draw);

  return {
    get node() {
      return held.state.on ? current() : null;
    },
    get done() {
      return held.state.done;
    },
    land(w, h, art, counts, rest) {
      held.send({ type: 'Land', page: { w, h, art, counts }, rest, at: now() });
      const node = current();
      if (!node) throw new Error('a landed page is drawn');
      return node;
    },
    finish: () => held.send({ type: 'Finish' }),
    clear: () => held.send({ type: 'Clear' }),
    lift: () => held.send({ type: 'Lift' }),
  };
}
