import type { Role } from '../../career/commands.ts';
import type { SeatView, TeamView } from '../../career/views/team.ts';
import { pressable, twoTap, twoTapFace } from '../widgets/button.ts';
import {
  CARD,
  LARGE,
  cardEmpty,
  cardFront,
  cardLarge,
  type Actions,
} from '../widgets/card.ts';
import { growFrom, shrinkBack } from './enlarge.ts';
import { portrait } from '../draw/gull.ts';
import { FAINT, MOTION, SPACE, TYPE } from '../base/tokens.ts';
import { figure, glyph, r2, slip, svgNode } from '../draw/ink.ts';
import { ROLE, least } from '../draw/stat-names.ts';
import { spyglass } from '../draw/marks.ts';
import { sheet } from '../widgets/sheet.ts';
import { piece, placed, screen } from '../base/page.ts';
import { measured, word } from '../draw/word.ts';
import type { LobbyCalls } from './calls.ts';
import { grouped } from '../base/number-text.ts';
import { hold, type Clocked } from '../base/hold.ts';
import { trace } from '../base/trace.ts';

const PAD = SPACE.pad;
export const SHEET = { w: 648, h: CARD.h + 2 * PAD } as const;
const GAP = (SHEET.w - 2 * PAD - 3 * CARD.w) / 2;
const TAB = { h: 26, join: 3, inset: 6, glass: 30 } as const;
const FAN = {
  size: 30,
  frame: 3,
  spread: 18,
  least: 12,
  tilt: 7,
  room: 248,
} as const;
const LIFT = TAB.h;

const cardX = (i: number) => PAD + i * (CARD.w + GAP);

const tabTop = LIFT - TAB.h + TAB.join;

function scoutTab(on: boolean) {
  const x = TAB.inset,
    cy = tabTop + TAB.h / 2,
    gx = x + PAD / 2 + TAB.glass / 2;
  if (!on)
    return (
      `<g id="scout" opacity="${FAINT + 0.2}">` +
      slip(x, tabTop, TAB.glass + PAD, TAB.h + TAB.join, { rule: false }) +
      `<g opacity="${FAINT + 0.2}">${spyglass(gx, cy, TAB.glass)}</g>` +
      '</g>'
    );
  const said = measured('Scouting', TYPE.word, { weight: 600 }),
    w = PAD / 2 + TAB.glass + SPACE.hair + said + PAD;
  return (
    `<g id="scout" data-guide="scout">${slip(x, tabTop, w, TAB.h + TAB.join, { rule: false })}` +
    spyglass(gx, cy, TAB.glass) +
    word(gx + TAB.glass / 2 + SPACE.hair, cy, 'Scouting', TYPE.word, {
      anchor: 'start',
      weight: 600,
    }) +
    '</g>'
  );
}

function candidates(
  role: Role,
  portraits: readonly number[],
  at: number,
  roles: number
) {
  const { size, frame, tilt, room } = FAN,
    card = size + 2 * frame,
    pad = SPACE.gap - 2,
    share = (room - (roles - 1) * SPACE.gap) / roles,
    spread = Math.max(
      FAN.least,
      Math.min(FAN.spread, (share - 2 * pad - card) / 2)
    ),
    n = portraits.length,
    mark = least(ROLE[role].glyph),
    said = measured('Candidates', TYPE.small, { weight: 600 }),
    w = Math.ceil(Math.max(said, card + 2 * spread) + 2 * pad),
    mid = w / 2,
    wordY = pad + TYPE.small / 2,
    fanY = wordY + TYPE.small / 2 + SPACE.hair + card / 2,
    markY = fanY + card / 2 + 2 + mark / 2,
    h = Math.round(markY + mark / 2 + pad),
    { after, stagger } = MOTION.deal,
    early = after + at * stagger,
    late = early + MOTION.fan.after;
  let fan = '';
  for (const [back, seed] of [...portraits].reverse().entries()) {
    const off = n - 1 - back - (n - 1) / 2,
      cx = mid + off * spread,
      cy = fanY + Math.abs(off) * 2,
      turn = r2(off * tilt);
    fan +=
      `<g transform="rotate(${turn} ${r2(cx)} ${r2(cy)})">` +
      `<g class="fan" style="--r:${-turn}deg;--x:${r2(-off * spread)}px;animation-delay:${late}ms">` +
      slip(cx - card / 2, cy - card / 2, card, card, { rule: false }) +
      `<g transform="translate(${r2(cx - size / 2)} ${r2(cy - size / 2)})">${portrait(seed, size)}</g></g></g>`;
  }
  return {
    w,
    h,
    svg:
      `<g class="arrive" style="animation-delay:${early}ms"><g id="deal-${role}" data-guide="deal">` +
      slip(0, 0, w, h) +
      word(mid, wordY, 'Candidates', TYPE.small, { weight: 600 }) +
      fan +
      glyph(ROLE[role].glyph, mid, markY, mark) +
      '</g></g>',
  };
}

function actions(seat: SeatView, at: Actions) {
  if (!seat.renew || !seat.release) return '';
  const h = at.h,
    y = at.y,
    label = TYPE.word + 1,
    renewW = Math.ceil(measured('Renew', label, { weight: 600 }) + 2 * PAD),
    rx = at.x + renewW + SPACE.gap,
    releaseW = at.w - renewW - SPACE.gap,
    mid = rx + releaseW / 2,
    cy = y + h / 2;
  const cost = grouped(seat.release.cost),
    size = TYPE.name,
    coin = least('coin'),
    costW = measured(cost, size, { italic: true, weight: 600 }),
    amount = coin + SPACE.hair + costW,
    ax = mid - amount / 2,
    line = SPACE.gap;
  const idle =
    word(mid, cy - line, 'Release', label, { weight: 600 }) +
    glyph('coin', ax + coin / 2, cy + line, coin) +
    figure(ax + amount, cy + line, cost, size, { anchor: 'end', weight: 600 });
  return (
    `<g id="renew" data-guide="renew"${seat.renew.faint ? ` opacity="${FAINT + 0.1}"` : ''}>` +
    slip(at.x, y, renewW, h) +
    word(at.x + renewW / 2, cy, 'Renew', label, { weight: 600 }) +
    '</g>' +
    twoTapFace('release', rx, y, releaseW, h, idle)
  );
}

const faceOf = (seat: SeatView, i: number) =>
  seat.card ? cardFront(seat.card, 3 + i * 7) : cardEmpty(seat.role, 3 + i * 7);

const dealsKey = (v: TeamView) =>
  v.seats
    .filter((seat) => seat.deal.length > 0)
    .map((seat) => `${seat.role}${seat.deal}`)
    .join('|');

const largeKey = (v: TeamView, role: Role | null, fallback: string) => {
  const seat = role ? v.seats.find((s) => s.role === role) : undefined;
  return seat?.card ? JSON.stringify(seat) : fallback;
};

export interface Teaming {
  readonly view: TeamView | null;
  readonly faces: readonly string[];
  readonly tabs: readonly string[];
  readonly scouted: number;
  readonly seated: readonly number[] | null;
  readonly deals: string | null;
  readonly large: string;
  readonly enlarged: Role | null;
  readonly grows: number;
  readonly shrinks: number;
  readonly shrunk: Role | null;
  readonly instant: boolean;
}

export type TeamEvent =
  | {
      readonly type: 'Show';
      readonly view: TeamView;
      readonly want: Role | null;
    }
  | { readonly type: 'Reset' };

export const unteamed: Teaming = {
  view: null,
  faces: [],
  tabs: [],
  scouted: -1,
  seated: null,
  deals: null,
  large: '',
  enlarged: null,
  grows: 0,
  shrinks: 0,
  shrunk: null,
  instant: false,
};

const teamShrunk = (s: Teaming, instant: boolean): Teaming =>
  s.enlarged === null
    ? s
    : {
        ...s,
        enlarged: null,
        shrinks: s.shrinks + 1,
        shrunk: s.enlarged,
        instant,
      };

function teamShown(s: Teaming, v: TeamView, want: Role | null): Teaming {
  const sat = s.view?.seats.map((seat) => seat.card?.person ?? null) ?? null;
  const seated: number[] = [];
  for (const [i, seat] of v.seats.entries()) {
    const now = seat.card?.person ?? null;
    if (sat !== null && now !== null && now !== sat[i]) seated.push(i);
  }
  const base: Teaming = {
    ...s,
    view: v,
    faces: v.seats.map(faceOf),
    tabs: v.seats.map((seat) => scoutTab(seat.scouting)),
    scouted: s.view?.seats.findIndex((seat) => seat.scouting) ?? -1,
    seated: seated.length > 0 ? seated : null,
    deals: dealsKey(v),
  };
  if (want === s.enlarged)
    return { ...base, large: largeKey(v, s.enlarged, s.large) };
  const small = teamShrunk(base, want !== null);
  if (!want) return small;
  return {
    ...small,
    enlarged: want,
    grows: s.grows + 1,
    large: largeKey(v, want, s.large),
  };
}

export function teamed(s: Teaming, e: TeamEvent | Clocked): Teaming {
  switch (e.type) {
    case 'Show':
      return teamShown(s, e.view, e.want);
    case 'Reset':
      return { ...teamShrunk(s, true), deals: null };
    default:
      return s;
  }
}

export interface Team {
  readonly el: HTMLElement;
  show(v: TeamView, want: Role | null): void;
  reset(): void;
}

export function createTeam(calls: LobbyCalls): Team {
  const el = screen();
  el.hidden = true;
  const body = piece(el, 'bottom center', false, true);
  body.style.width = `${SHEET.w}px`;
  body.style.height = `${SHEET.h}px`;
  body.dataset.guide = 'seats';
  const ground = placed(body, 0, 0, SHEET.w, SHEET.h);
  ground.append(
    svgNode(SHEET.w, SHEET.h, sheet(0, 0, SHEET.w, SHEET.h, { seed: 29 }))
  );
  const cards = [0, 1, 2].map((i) =>
    placed(body, cardX(i), PAD, CARD.w, CARD.h)
  );
  const fans = [0, 1, 2].map((i) =>
    placed(body, cardX(i), PAD - LIFT, CARD.w, LIFT + TAB.join)
  );
  const large = placed(body, PAD, PAD, LARGE.w, LARGE.h);
  const deals = piece(el, 'top left', false, true);
  large.hidden = true;

  function seated(card: HTMLElement) {
    card.classList.add('seated');
    card.addEventListener(
      'animationend',
      () => card.classList.remove('seated'),
      { once: true }
    );
  }

  function drawCard(i: number, seat: SeatView, face: string) {
    trace('draw', `team card ${seat.role} rebuilt`);
    const svg = svgNode(CARD.w, CARD.h, `<g id="card">${face}</g>`);
    cards[i].replaceChildren(svg);
    if (seat.card)
      pressable(
        svg.querySelector<SVGElement>('#card'),
        () => calls.enlarge(seat.role),
        `card-${seat.role}`
      );
  }

  function drawTab(i: number, seat: SeatView, was: number, tab: string) {
    const left = seat.scouting && was >= 0 && was !== i,
      handed = !seat.scouting && was === i,
      drawn = left
        ? `<g class="glide" style="--x:${r2(cardX(was) - cardX(i))}px">${tab}</g>`
        : handed
          ? `<g class="pop">${tab}</g>`
          : tab;
    const tabs = svgNode(CARD.w, LIFT + TAB.join, drawn);
    fans[i].replaceChildren(tabs);
    tabs
      .querySelectorAll('.glide, .pop')
      .forEach((moving) =>
        moving.addEventListener(
          'animationend',
          () => moving.classList.remove('glide', 'pop'),
          { once: true }
        )
      );
    const scout = tabs.querySelector<SVGElement>('#scout');
    pressable(
      scout,
      seat.scouting
        ? () => undefined
        : () => calls.send({ type: 'SetScoutSeat', team: 0, role: seat.role }),
      `scout-${seat.role}`
    );
  }

  function drawDeals(v: TeamView, key: string) {
    const waiting = v.seats.filter((seat) => seat.deal.length > 0);
    const piles = waiting.reduce(
      (at, seat, i) => {
        const one = candidates(seat.role, seat.deal, i, waiting.length);
        return {
          x: at.x + one.w + SPACE.gap,
          h: Math.max(at.h, one.h),
          svg: at.svg + `<g transform="translate(${at.x} 0)">${one.svg}</g>`,
        };
      },
      { x: 0, h: 0, svg: '' }
    );
    const svg = svgNode(
      Math.max(1, piles.x - SPACE.gap),
      Math.max(1, piles.h),
      piles.svg
    );
    deals.replaceChildren(svg);
    deals.hidden = waiting.length === 0;
    trace('draw', 'team deal pile rebuilt', { piles: key });
    for (const seat of waiting)
      pressable(
        svg.querySelector<SVGElement>(`#deal-${seat.role}`),
        () => calls.open('deal', { role: seat.role }),
        `deal-${seat.role}`
      );
  }

  function drawLarge(seat: SeatView) {
    const card = seat.card;
    if (!card) return;
    const drawn = cardLarge(card, 41);
    const svg = svgNode(
      LARGE.w,
      LARGE.h,
      `<g id="large">${drawn.svg}</g>` + actions(seat, drawn.actions)
    );
    large.replaceChildren(svg);
    pressable(
      svg.querySelector<SVGElement>('#large'),
      () => calls.enlarge(null),
      'large'
    );
    const person = card.person;
    if (person !== null && seat.renew && !seat.renew.faint)
      pressable(
        svg.querySelector<SVGElement>('#renew'),
        () => calls.open('negotiation', { person }),
        'renew'
      );
    if (person !== null && seat.release)
      twoTap(
        svg.querySelector<SVGElement>('#release'),
        () => calls.send({ type: 'Release', team: 0, person }),
        'release'
      );
  }

  const enlarging = { large, under: () => [...cards, ...fans, deals] };

  const draw = (was: Teaming, s: Teaming) => {
    const v = s.view;
    if (v && v !== was.view) {
      for (const [i, seat] of v.seats.entries()) {
        if (s.faces[i] !== was.faces[i]) drawCard(i, seat, s.faces[i]);
        if (s.tabs[i] !== was.tabs[i]) drawTab(i, seat, s.scouted, s.tabs[i]);
        if (s.seated !== was.seated && s.seated?.includes(i)) seated(cards[i]);
      }
      if (s.deals !== null && s.deals !== was.deals) drawDeals(v, s.deals);
    }
    if (s.shrinks !== was.shrinks) {
      trace('screen', `team shrink ${s.shrunk}${s.instant ? ' instant' : ''}`);
      shrinkBack(enlarging, CARD.w, s.instant);
    }
    if (s.grows !== was.grows) trace('screen', `team enlarge ${s.enlarged}`);
    const seat = v?.seats.find((seat) => seat.role === s.enlarged);
    if (s.large !== was.large && seat) drawLarge(seat);
    if (s.grows !== was.grows) {
      const i = v?.seats.findIndex((seat) => seat.role === s.enlarged) ?? 0;
      growFrom(
        enlarging,
        { x: cardX(i) + CARD.w / 2 - PAD, y: CARD.h / 2 },
        CARD.w
      );
    }
  };

  const held = hold<Teaming, TeamEvent>(unteamed, teamed, draw);

  return {
    el,
    show: (view, want) => held.send({ type: 'Show', view, want }),
    reset: () => held.send({ type: 'Reset' }),
  };
}
