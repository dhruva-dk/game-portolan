import type { CardView } from '../../career/views/card.ts';
import type { CandidateView, DealView } from '../../career/views/deal.ts';
import { pressable } from '../widgets/button.ts';
import {
  CANDIDATE,
  LARGE,
  cardCandidate,
  cardLarge,
  type Candidacy,
} from '../widgets/card.ts';
import { growFrom, shrinkBack } from './enlarge.ts';
import { MOTION, SPACE } from '../base/tokens.ts';
import { r2, svgNode } from '../draw/ink.ts';
import { sheet } from '../widgets/sheet.ts';
import { piece, placed, screen } from '../base/page.ts';
import type { LobbyCalls } from './calls.ts';
import { SHEET } from './team.ts';
import {
  actionRow,
  bindActs,
  resolvedAt,
  resolvedFace,
  type Acting,
  type Resolving,
} from './candidate.ts';
import { now } from '../base/clock.ts';
import { hold, type Clocked } from '../base/hold.ts';
import { trace } from '../base/trace.ts';

const PAD = SPACE.pad;
const GAP = SPACE.pad;

const ROW = { h: SHEET.h - 2 * PAD - CANDIDATE.h - SPACE.gap };
const COLUMN = CANDIDATE.h + SPACE.gap + ROW.h;
const DEALT = { rise: 150 } as const;

const slotX = (i: number, n: number) =>
  (SHEET.w - n * CANDIDATE.w - (n - 1) * GAP) / 2 + i * (CANDIDATE.w + GAP);

const candidacy = (c: CandidateView, holder: CardView | null): Candidacy => ({
  pinned: c.pinned,
  rival: c.rival,
  holder: holder ? holder.stats.map((s) => s.value.lo) : null,
});

const acting = (c: CandidateView): Acting => ({
  report: c.report,
  approach: c.approach,
  negotiate: c.negotiate,
});

const largeKeyOf = (c: CandidateView, holder: CardView | null) =>
  JSON.stringify([c, holder]);

export interface Resolve extends Resolving {
  readonly i: number;
  readonly c: CandidateView;
}

export interface Dealing {
  readonly view: DealView | null;
  readonly hand: string;
  readonly builds: number;
  readonly dealt: boolean;
  readonly dealing: boolean;
  readonly showing: number | null;
  readonly large: string;
  readonly keeps: number;
  readonly grows: number;
  readonly growAt: number;
  readonly shrinks: number;
  readonly shrunk: number | null;
  readonly instant: boolean;
  readonly resolves: readonly Resolve[];
  readonly frames: boolean;
  readonly stamped: readonly number[] | null;
}

export type DealEvent =
  | {
      readonly type: 'Show';
      readonly view: DealView;
      readonly want: number | null;
      readonly at: number;
    }
  | { readonly type: 'Open' };

export const undealt: Dealing = {
  view: null,
  hand: '',
  builds: 0,
  dealt: false,
  dealing: false,
  showing: null,
  large: '',
  keeps: 0,
  grows: 0,
  growAt: -1,
  shrinks: 0,
  shrunk: null,
  instant: false,
  resolves: [],
  frames: false,
  stamped: null,
};

const shrunk = (s: Dealing, instant: boolean): Dealing =>
  s.showing === null
    ? s
    : {
        ...s,
        showing: null,
        shrinks: s.shrinks + 1,
        shrunk: s.showing,
        instant,
      };

function largeOf(s: Dealing, v: DealView): string {
  const c = v.candidates.find((c) => c.card.person === s.showing);
  return c ? largeKeyOf(c, v.holder) : s.large;
}

function shown(
  s: Dealing,
  v: DealView,
  want: number | null,
  at: number
): Dealing {
  const before = s.view?.role === v.role ? s.view : null,
    hand = JSON.stringify(v),
    built = hand !== s.hand,
    was = s.showing,
    found = v.candidates.findIndex((c) => c.card.person === want);
  const base: Dealing = {
    ...s,
    view: v,
    hand,
    builds: built ? s.builds + 1 : s.builds,
    dealt: built ? s.dealing : s.dealt,
    dealing: false,
    resolves: built ? [] : s.resolves,
  };
  const placed = ((): Dealing => {
    if (was !== null && was === want)
      return { ...base, keeps: s.keeps + 1, large: largeOf(base, v) };
    const gone = !v.candidates.some((c) => c.card.person === was);
    const small = shrunk(base, want !== null || gone);
    if (want === null || found < 0) return small;
    const grown = {
      ...small,
      showing: want,
      grows: s.grows + 1,
      growAt: found,
    };
    return { ...grown, large: largeOf(grown, v) };
  })();
  const fresh: Resolve[] = [],
    stamped: number[] = [];
  for (const [i, c] of v.candidates.entries()) {
    const was = before?.candidates.find((b) => b.card.person === c.card.person);
    if (!was) continue;
    if (!was.exact && c.exact)
      fresh.push({ i, c, from: was.card, to: c.card, start: at, t: 0 });
    if (!was.pinned && c.pinned) stamped.push(i);
  }
  const resolves = [
    ...placed.resolves.filter((r) => !fresh.some((f) => f.i === r.i)),
    ...fresh,
  ];
  return {
    ...placed,
    resolves,
    frames: resolves.some((r) => r.t < 1),
    stamped: stamped.length > 0 ? stamped : null,
  };
}

export function dealt(s: Dealing, e: DealEvent | Clocked): Dealing {
  switch (e.type) {
    case 'Show':
      return shown(s, e.view, e.want, e.at);
    case 'Open':
      return { ...shrunk(s, true), view: null, dealing: true, hand: '' };
    case 'Frame': {
      if (!s.frames) return s;
      const resolves = s.resolves.map((r) =>
        r.t < 1 ? { ...r, ...resolvedAt(r, e.at) } : r
      );
      return { ...s, resolves, frames: resolves.some((r) => r.t < 1) };
    }
    default:
      return s;
  }
}

export interface Deal {
  readonly el: HTMLElement;
  show(v: DealView, want: number | null): void;
  open(): void;
}

export function createDeal(calls: LobbyCalls): Deal {
  const el = screen();
  el.hidden = true;
  const body = piece(el, 'bottom center', false, true);
  body.style.width = `${SHEET.w}px`;
  body.style.height = `${SHEET.h}px`;
  const ground = placed(body, 0, 0, SHEET.w, SHEET.h);
  const paper = svgNode(
    SHEET.w,
    SHEET.h,
    sheet(0, 0, SHEET.w, SHEET.h, { seed: 31 })
  );
  ground.append(paper);
  const hand = placed(body, 0, 0, SHEET.w, SHEET.h);
  const large = placed(body, PAD, PAD, LARGE.w, LARGE.h);
  large.hidden = true;

  const columns = () =>
    Array.from(hand.children).filter(
      (c): c is HTMLElement => c instanceof HTMLElement
    );
  const enlarging = { large, under: columns };

  function bindActsOf(svg: SVGSVGElement, c: CandidateView, tag: string) {
    bindActs(svg, acting(c), c.card.person, tag, calls);
  }

  const art = (
    c: CandidateView,
    face: CardView,
    i: number,
    holder: CardView | null
  ) => cardCandidate(face, candidacy(c, holder), 7 + i * 5);

  function column(c: CandidateView, i: number, v: DealView, dealing: boolean) {
    const x = slotX(i, v.candidates.length),
      col = placed(hand, x, PAD, CANDIDATE.w, COLUMN);
    const svg = svgNode(
      CANDIDATE.w,
      COLUMN,
      `<g id="card"><g class="art">${art(c, c.card, i, v.holder)}</g></g>` +
        actionRow(acting(c), `${i}`, {
          x: 0,
          y: CANDIDATE.h + SPACE.gap,
          w: CANDIDATE.w,
          h: ROW.h,
        })
    );
    col.append(svg);
    pressable(
      svg.querySelector<SVGElement>('#card'),
      () => calls.enlarge(c.card.person),
      `candidate-${i}`
    );
    bindActsOf(svg, c, `${i}`);
    if (dealing) {
      const { after, stagger } = MOTION.deal;
      col.classList.add('dealt');
      col.style.setProperty('--x', `${r2(-x)}px`);
      col.style.setProperty('--y', `${-DEALT.rise}px`);
      col.style.animationDelay = `${after + i * stagger}ms`;
    }
    return col;
  }

  const largeArt = (c: CandidateView, face: CardView, v: DealView) =>
    cardLarge(face, 41, candidacy(c, v.holder));

  function drawLarge(c: CandidateView, v: DealView) {
    const drawn = largeArt(c, c.card, v);
    const svg = svgNode(
      LARGE.w,
      LARGE.h,
      `<g id="large"><g class="art">${drawn.svg}</g></g>` +
        actionRow(acting(c), 'large', drawn.actions)
    );
    large.replaceChildren(svg);
    pressable(
      svg.querySelector<SVGElement>('#large'),
      () => calls.enlarge(null),
      'large'
    );
    bindActsOf(svg, c, 'large');
  }

  const draw = (was: Dealing, s: Dealing) => {
    const v = s.view;
    if (s.builds !== was.builds && v) {
      hand.replaceChildren(
        ...v.candidates.map((c, i) => column(c, i, v, s.dealt))
      );
      trace('draw', `deal ${v.role} columns rebuilt`, {
        candidates: v.candidates.map((c) => c.card.person),
      });
    }
    if (s.shrinks !== was.shrinks) {
      trace('screen', `deal shrink ${s.shrunk}${s.instant ? ' instant' : ''}`);
      shrinkBack(enlarging, CANDIDATE.w, s.instant);
    }
    if (s.grows !== was.grows) trace('screen', `deal enlarge ${s.growAt}`);
    const on = v?.candidates.find((c) => c.card.person === s.showing);
    if (s.large !== was.large && on && v) drawLarge(on, v);
    if (s.keeps !== was.keeps)
      for (const c of columns()) {
        c.style.opacity = '0';
        c.style.pointerEvents = 'none';
      }
    if (s.grows !== was.grows) {
      const n = v?.candidates.length ?? 3;
      growFrom(
        enlarging,
        { x: slotX(s.growAt, n) + CANDIDATE.w / 2 - PAD, y: CANDIDATE.h / 2 },
        CANDIDATE.w
      );
    }
    if (v)
      for (const r of s.resolves) {
        const old = was.resolves.find((w) => w.i === r.i);
        if (!old || old.start !== r.start || old === r) continue;
        const face = resolvedFace(r);
        const small = columns()[r.i]?.querySelector('#card .art');
        if (small) small.innerHTML = art(r.c, face, r.i, v.holder);
        if (s.showing === r.c.card.person) {
          const big = large.querySelector('#large .art');
          if (big) big.innerHTML = largeArt(r.c, face, v).svg;
        }
      }
    if (s.stamped !== was.stamped && s.stamped)
      for (const i of s.stamped) {
        const c = v?.candidates[i];
        for (const host of [
          columns()[i],
          c && s.showing === c.card.person ? large : null,
        ])
          host?.querySelector('#pin')?.classList.add('stamp');
      }
  };

  const held = hold<Dealing, DealEvent>(undealt, dealt, draw);

  return {
    el,
    show: (view, want) => held.send({ type: 'Show', view, want, at: now() }),
    open: () => held.send({ type: 'Open' }),
  };
}
