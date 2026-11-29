import type { CardView } from '../../career/views/card.ts';
import type {
  SheetCard,
  SheetSeat,
  TeamSheetView,
} from '../../career/views/opponents.ts';
import { now } from '../base/clock.ts';
import { hold, type Clocked } from '../base/hold.ts';
import { pressable } from '../widgets/button.ts';
import {
  CANDIDATE,
  CARD,
  cardCandidate,
  cardFront,
  framed,
  paper,
  starRow,
  type Candidacy,
} from '../widgets/card.ts';
import { emblemAt, liveryColors } from '../draw/emblem.ts';
import { growFrom, shrinkBack } from './enlarge.ts';
import { MOTION, SIZE, SPACE, TYPE } from '../base/tokens.ts';
import { INK, figure, glyph, r2, svgNode } from '../draw/ink.ts';
import { ROLE, STAT, least } from '../draw/stat-names.ts';
import { laurel } from '../draw/marks.ts';
import { LEVELS, rangeBar } from '../draw/rangebar.ts';
import { sheet } from '../widgets/sheet.ts';
import { placed, reflow } from '../base/page.ts';
import { whenStill } from '../base/still.ts';
import { fitted, label, word } from '../draw/word.ts';
import {
  actionRow,
  bindActs,
  resolvedAt,
  resolvedFace,
  type Acting,
  type Resolving,
} from './candidate.ts';
import type { LobbyCalls } from './calls.ts';

const PAD = SPACE.pad - 2;
const GAP = SPACE.gap;
export const TEAM_SHEET = { w: 648 - 352 - GAP, h: 360 } as const;
const SIDE = TEAM_SHEET;
const CLOSE = { x: SIDE.w - 6, y: 6, room: 2 * SIZE.close - 8 } as const;

const HEAD = { h: 28, emblem: 24, wreath: 12 } as const;
const LINE = least('part.sails');
const SHIP = {
  top: PAD + HEAD.h + 6,
  glyph: LINE,
  bar: 7,
  gun: least('weapon.cannon'),
} as const;
const SMALL = {
  w: (SIDE.w - 2 * PAD - GAP) / 2,
  h: 62,
  shot: 34,
  gap: 6,
} as const;
const CARDS = { top: SHIP.top + 7 * LINE + 8 } as const;
const ACT = { h: 40 } as const;
const BIG = {
  x: (SIDE.w - CARD.w) / 2,
  y: PAD + HEAD.h + 6,
  w: CARD.w,
  h: CARD.h,
} as const;

const columnX = (slot: number) => {
  const left = PAD + SHIP.glyph + 6,
    w = (SIDE.w - PAD - left - GAP) / 2;
  return { x: left + slot * (w + GAP), w };
};

const smallAt = (i: number) => ({
  x: PAD + (i % 2) * (SMALL.w + GAP),
  y: CARDS.top + Math.floor(i / 2) * (SMALL.h + SMALL.gap),
});

function header(v: TeamSheetView, closable: boolean) {
  const cy = PAD + HEAD.h / 2,
    wreathX = SIDE.w - PAD - HEAD.wreath - 4 - (closable ? CLOSE.room : 0),
    nameX = PAD + HEAD.emblem + 6,
    room = wreathX - HEAD.wreath * 1.3 - nameX - 4;
  return (
    emblemAt(
      v.emblem,
      liveryColors(v.livery),
      PAD + HEAD.emblem / 2 + 2,
      cy,
      HEAD.emblem
    ) +
    label(nameX, cy, v.name, fitted(v.name, TYPE.name + 2, room), {
      anchor: 'start',
    }) +
    laurel(wreathX, cy + 1, HEAD.wreath) +
    figure(wreathX, cy + 0.5, v.place, v.place >= 10 ? 12 : 14, {
      weight: 700,
    }) +
    `<path d="M${PAD + 2} ${PAD + HEAD.h + 1}H${SIDE.w - PAD - 2}" stroke="${INK.iron}" stroke-width=".6" opacity=".4"/>`
  );
}

function ships(v: TeamSheetView) {
  let s = '';
  const lines = v.ships[0]?.lines ?? [];
  for (const [i, row] of lines.entries()) {
    const cy = SHIP.top + LINE * (i + 0.5);
    s += glyph(STAT[row.line].glyph, PAD + LINE / 2, cy, LINE);
    if (i > 0)
      s += `<path d="M${PAD} ${r2(SHIP.top + LINE * i)}H${SIDE.w - PAD}" stroke="${INK.iron}" stroke-width=".4" opacity=".14"/>`;
  }
  for (const [slot, ship] of v.ships.entries()) {
    const col = columnX(slot),
      bw = col.w - SHIP.gun - 4;
    for (const [i, row] of ship.lines.entries()) {
      const cy = SHIP.top + LINE * (i + 0.5);
      s +=
        `<g class="drawn" style="--d:${(slot * 7 + i) * MOTION.drawn.stagger}ms">` +
        rangeBar(col.x, cy, bw, SHIP.bar, {
          scale: LEVELS,
          lo: row.level.lo,
          hi: row.level.hi,
          notches: 4,
        }) +
        '</g>' +
        `<path class="ticked-in" style="--d:${(slot * 7 + i) * MOTION.drawn.stagger}ms" d="M${r2(col.x + 1.4 + ((bw - 2.8) * row.yours) / 100)} ${r2(cy - SHIP.bar / 2 - 2.5)}v${SHIP.bar + 5}" stroke="${INK.iron}" stroke-width="1.8" stroke-linecap="round"/>`;
      if (row.line === 'gun')
        s += glyph(
          `weapon.${ship.gun}`,
          col.x + col.w - SHIP.gun / 2,
          cy,
          SHIP.gun
        );
    }
  }
  return s;
}

const seatRole = (seat: SheetSeat) => ROLE[seat];

function small(c: SheetCard, i: number) {
  const { w, h, shot } = SMALL,
    seed = 11 + i * 7;
  if (c.helm)
    return (
      paper(w, h, seed) +
      glyph('role.owner', w / 2 - 22, h / 2, least('role.owner') + 8) +
      word(w / 2 + 6, h / 2, ROLE.owner.word, TYPE.word + 1, {
        anchor: 'start',
        weight: 600,
      })
    );
  if (!c.card)
    return (
      paper(w, h, seed, true) +
      glyph(seatRole(c.seat).glyph, w / 2 - 20, h / 2, least('role.driver'), {
        opacity: 0.5,
      }) +
      word(w / 2 - 4, h / 2, seatRole(c.seat).word, TYPE.word, {
        anchor: 'start',
        opacity: 0.55,
      })
    );
  const face = c.card,
    right = 6 + shot + 6,
    g = least('role.driver'),
    starX = right + (w - 4 - right) / 2;
  return (
    paper(w, h, seed) +
    label(6, 12, face.name, fitted(face.name, TYPE.word + 1, w - 12), {
      anchor: 'start',
    }) +
    framed(face, 9, 22, shot - 6) +
    starRow(starX, 30, face.stars) +
    glyph(ROLE[face.role].glyph, right + g / 2, 48, g) +
    word(right + g + 3, 48.5, ROLE[face.role].word, TYPE.small, {
      anchor: 'start',
    }) +
    (c.pinned ? glyph('pin', w - 9, 9, 16) : '')
  );
}

const candidacy = (c: SheetCard): Candidacy => ({
  pinned: c.pinned,
  rival: c.rival,
  holder: c.holder,
});

const acting = (c: SheetCard): Acting => ({
  report: c.report,
  approach: c.approach,
  negotiate: null,
});

const enlargeable = (c: SheetCard) => c.card !== null;

export type SheetShown = { view: TeamSheetView; enlarged: number | null };

const keyOf = (c: SheetCard) => JSON.stringify(c);

export interface Sheeted {
  readonly view: TeamSheetView | null;
  readonly enlarged: number | null;
  readonly builds: number;
  readonly over: boolean;
  readonly opened: boolean;
  readonly aways: number;
  readonly how: 'swap-out' | 'swap-away';
  readonly resets: number;
  readonly smalls: readonly string[];
  readonly large: string;
  readonly grows: number;
  readonly shrinks: number;
  readonly instant: boolean;
  readonly resolve: (Resolving & { readonly card: SheetCard }) | null;
  readonly frames: boolean;
  readonly stamps: number;
}

export type SheetEvent =
  | {
      readonly type: 'Show';
      readonly next: SheetShown | null;
      readonly at: number;
    }
  | { readonly type: 'Reset' };

export const unsheeted: Sheeted = {
  view: null,
  enlarged: null,
  builds: 0,
  over: false,
  opened: false,
  aways: 0,
  how: 'swap-out',
  resets: 0,
  smalls: [],
  large: '',
  grows: 0,
  shrinks: 0,
  instant: false,
  resolve: null,
  frames: false,
  stamps: 0,
};

const still = { resolve: null, frames: false } as const;

function opened(s: Sheeted, v: TeamSheetView, i: number | null): Sheeted {
  const over = s.view !== null;
  const built: Sheeted = {
    ...s,
    ...still,
    view: v,
    enlarged: i,
    builds: s.builds + 1,
    over,
    opened: i !== null,
    aways: over ? s.aways + 1 : s.aways,
    how: 'swap-out',
    smalls: v.cards.map(keyOf),
    large: '',
  };
  const c = i === null ? undefined : v.cards[i];
  return c?.card ? { ...built, large: keyOf(c) } : built;
}

function updated(
  s: Sheeted,
  before: TeamSheetView,
  v: TeamSheetView,
  enlarged: number | null,
  at: number
): Sheeted {
  const n: Sheeted = { ...s, view: v, smalls: v.cards.map(keyOf) };
  if (s.enlarged !== null && enlarged === null)
    return {
      ...n,
      ...still,
      enlarged: null,
      shrinks: s.shrinks + 1,
      instant: !v.cards[s.enlarged]?.card,
    };
  if (enlarged !== null && s.enlarged !== enlarged) {
    const c = v.cards[enlarged];
    return {
      ...n,
      enlarged,
      grows: s.grows + 1,
      large: c?.card ? keyOf(c) : s.large,
    };
  }
  if (s.enlarged === null) return n;
  const was = before.cards[s.enlarged],
    card = v.cards[s.enlarged];
  if (!card?.card) return n;
  const resolves = !!was?.card && !was.exact && card.exact;
  return {
    ...n,
    large: keyOf(card),
    ...(resolves && was?.card
      ? {
          resolve: { from: was.card, to: card.card, start: at, t: 0, card },
          frames: true,
        }
      : {}),
    stamps: was && !was.pinned && card.pinned ? s.stamps + 1 : s.stamps,
  };
}

export function sheeted(s: Sheeted, e: SheetEvent | Clocked): Sheeted {
  switch (e.type) {
    case 'Show': {
      const next = e.next;
      if (next === null)
        return s.view === null
          ? s
          : {
              ...s,
              ...still,
              view: null,
              enlarged: null,
              aways: s.aways + 1,
              how: 'swap-away',
            };
      if (s.view?.team === next.view.team)
        return updated(s, s.view, next.view, next.enlarged, e.at);
      return opened(s, next.view, next.enlarged);
    }
    case 'Reset':
      return s.view === null
        ? s
        : { ...s, ...still, view: null, enlarged: null, resets: s.resets + 1 };
    case 'Frame': {
      if (!s.resolve) return s;
      const resolve = { ...resolvedAt(s.resolve, e.at), card: s.resolve.card };
      return { ...s, resolve, frames: resolve.t < 1 };
    }
    default:
      return s;
  }
}

export interface TeamSheet {
  team(): number | null;
  show(next: SheetShown | null): void;
  reset(): void;
}

export function createTeamSheet(
  calls: LobbyCalls,
  host: HTMLElement,
  o: { closable?: boolean } = {}
): TeamSheet {
  const closable = o.closable ?? false;
  function largeArt(c: SheetCard, face: CardView) {
    if (c.report === null) return cardFront(face, 43);
    return cardCandidate(face, candidacy(c), 43);
  }

  const current = () =>
    Array.from(host.children).findLast(
      (c): c is HTMLElement =>
        c instanceof HTMLElement &&
        !c.classList.contains('swap-out') &&
        !c.classList.contains('swap-away')
    ) ?? null;
  const parts = (node: HTMLElement) => {
    const kids = Array.from(node.children).filter(
      (c): c is HTMLElement => c instanceof HTMLElement
    );
    const large = kids[kids.length - 1];
    return { under: kids.slice(0, -1), smalls: kids.slice(1, -1), large };
  };

  function drawLarge(large: HTMLElement, c: SheetCard) {
    const card = c.card;
    if (!card) return;
    const acts = c.report !== null,
      h = acts ? CANDIDATE.h + GAP + ACT.h : CARD.h;
    const svg = svgNode(
      CARD.w,
      h,
      `<g id="large"><g class="art">${largeArt(c, card)}</g></g>` +
        (acts
          ? actionRow(acting(c), 'large', {
              x: 0,
              y: CANDIDATE.h + GAP,
              w: CANDIDATE.w,
              h: ACT.h,
            })
          : '')
    );
    large.replaceChildren(svg);
    large.style.height = `${h}px`;
    pressable(
      svg.querySelector<SVGElement>('#large'),
      () => calls.enlarge(null),
      'large'
    );
    if (acts) bindActs(svg, acting(c), card.person, 'large', calls);
  }

  function drawSmall(
    host: HTMLElement,
    c: SheetCard,
    i: number,
    dealing: boolean
  ) {
    const svg = svgNode(
      SMALL.w,
      SMALL.h,
      `<g id="small-${c.seat}"${c.helm ? ' data-guide="owner"' : ''}>${small(c, i)}</g>`
    );
    host.replaceChildren(svg);
    if (enlargeable(c))
      pressable(
        svg.querySelector<SVGElement>(`#small-${c.seat}`),
        () => calls.enlarge(i),
        `card-${c.seat}`
      );
    host.classList.remove('dealt');
    if (!dealing) return;
    const at = smallAt(i),
      { after, stagger } = MOTION.deal;
    reflow(host);
    host.classList.add('dealt');
    host.style.setProperty('--x', `${r2(PAD - at.x)}px`);
    host.style.setProperty('--y', `${r2(PAD - at.y)}px`);
    host.style.animationDelay = `${after + MOTION.swap.after + i * stagger}ms`;
  }

  function build(v: TeamSheetView, over: boolean) {
    const node = placed(host, 0, 0, SIDE.w, SIDE.h);
    node.append(
      svgNode(
        SIDE.w,
        SIDE.h,
        sheet(0, 0, SIDE.w, SIDE.h, {
          seed: 41 + v.team,
          ...(closable ? { close: 'sheet-close' } : {}),
        }) + header(v, closable)
      )
    );
    pressable(
      node.querySelector<SVGElement>('#sheet-close'),
      () => calls.close(),
      'close'
    );
    const lines = placed(node, 0, 0, SIDE.w, SIDE.h);
    lines.append(
      svgNode(SIDE.w, SIDE.h, `<g data-guide="columns">${ships(v)}</g>`)
    );
    const smalls = v.cards.map((_, i) => {
      const at = smallAt(i);
      return placed(node, at.x, at.y, SMALL.w, SMALL.h);
    });
    const large = placed(node, BIG.x, BIG.y, BIG.w, BIG.h);
    large.hidden = true;
    v.cards.forEach((c, i) => drawSmall(smalls[i], c, i, true));
    node.classList.add('swap-in');
    if (over) node.style.setProperty('--d', `${MOTION.swap.after}ms`);
    host.hidden = false;
  }

  function away(node: HTMLElement, how: 'swap-out' | 'swap-away') {
    node.inert = true;
    node.classList.remove('swap-in');
    node.classList.add(how);
    whenStill(node, () => node.remove(), { subtree: true });
  }

  const draw = (was: Sheeted, s: Sheeted) => {
    if (s.aways !== was.aways) {
      const old = current();
      if (old) away(old, s.how);
    }
    if (s.resets !== was.resets) current()?.remove();
    const built = s.builds !== was.builds;
    if (built && s.view) build(s.view, s.over);
    const node = current(),
      v = s.view;
    if (!node || !v) return;
    const p = parts(node),
      on = s.enlarged === null ? undefined : v.cards[s.enlarged];
    if (!built)
      v.cards.forEach((c, i) => {
        if (s.smalls[i] !== was.smalls[i]) drawSmall(p.smalls[i], c, i, false);
      });
    if (on && s.large !== '' && (built || s.large !== was.large))
      drawLarge(p.large, on);
    if (built && s.opened) {
      p.large.hidden = false;
      for (const u of p.under) {
        u.style.opacity = '0';
        u.style.pointerEvents = 'none';
      }
    }
    const enlarging = { large: p.large, under: () => p.under };
    if (s.grows !== was.grows && s.enlarged !== null) {
      const at = smallAt(s.enlarged);
      growFrom(
        enlarging,
        { x: at.x + SMALL.w / 2 - BIG.x, y: at.y + SMALL.h / 2 - BIG.y },
        SMALL.w
      );
    }
    if (s.shrinks !== was.shrinks) shrinkBack(enlarging, SMALL.w, s.instant);
    const r = s.resolve;
    if (r && r !== was.resolve && r.start === was.resolve?.start) {
      const art = p.large.querySelector('#large .art');
      if (art) art.innerHTML = largeArt(r.card, resolvedFace(r));
    }
    if (s.stamps !== was.stamps)
      p.large.querySelector('#pin')?.classList.add('stamp');
  };

  const held = hold<Sheeted, SheetEvent>(unsheeted, sheeted, draw);

  return {
    team: () => held.state.view?.team ?? null,
    show: (next) => held.send({ type: 'Show', next, at: now() }),
    reset: () => held.send({ type: 'Reset' }),
  };
}
