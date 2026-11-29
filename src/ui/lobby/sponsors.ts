import type {
  OfferCard,
  SponsorCard,
  SponsorsView,
} from '../../career/views/sponsors.ts';
import { pressable } from '../widgets/button.ts';
import { emblemAt, shieldOutline } from '../draw/emblem.ts';
import { grouped } from '../base/number-text.ts';
import { FAINT, MOTION, SPACE, TYPE } from '../base/tokens.ts';
import { BRASS, INK, WASH, figure, glyph, r2, svgNode } from '../draw/ink.ts';
import { least } from '../draw/stat-names.ts';
import { laurel } from '../draw/marks.ts';
import {
  PENNANT,
  RIGGED,
  clothTop,
  cloth,
  emptyCloth,
  footTop,
  knots,
  rig,
  sponsorCloth,
} from '../draw/pennant.ts';
import { seal } from '../draw/seal.ts';
import { sheet } from '../widgets/sheet.ts';
import { hold, type Clocked } from '../base/hold.ts';
import { piece, placed, screen, show as reveal, reflow } from '../base/page.ts';
import { measured, label } from '../draw/word.ts';
import type { LobbyCalls } from './calls.ts';
import { SHEET } from './team.ts';

const SMALL = 0.7;
const PAD = SPACE.pad;
const ROW = { slots: 2, offers: 184 } as const;
const COLUMN = (SHEET.w - 2 * PAD) / 3;
const SEAL = { r: 11, inset: 17 } as const;
const LINE = { gap: 13.5, room: PENNANT.w - 2 * PAD } as const;

const big = (n: number) => Math.ceil(n / SMALL);
const columnX = (i: number) => PAD + (i + 0.5) * COLUMN;
const middle = RIGGED.w / 2;

const SIZES = {
  emblem: 32,
  coin: big(least('coin')),
  goal: big(least('part.gun')),
  ship: big(least('ship')) + 6,
  fee: TYPE.figure,
  bonus: TYPE.figure - 3,
  name: TYPE.name,
} as const;

function lines(name: string): string[] {
  if (measured(name, SIZES.name, { weight: 600 }) <= LINE.room) return [name];
  const words = name.split(' ');
  let best = [name],
    worst = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' '),
      b = words.slice(i).join(' ');
    const w = Math.max(
      measured(a, SIZES.name, { weight: 600 }),
      measured(b, SIZES.name, { weight: 600 })
    );
    if (w < worst) [best, worst] = [[a, b], w];
  }
  return best;
}

function goal(card: SponsorCard, x: number, y: number): [string, number] {
  const g = SIZES.goal,
    fig =
      card.figure === null ? '' : `${card.figure}${card.percent ? '%' : ''}`,
    figW = fig ? measured(fig, SIZES.bonus, { italic: true, weight: 600 }) : 0;
  if (card.objective === 'bothAfloat') {
    const s = SIZES.ship,
      w = s * 1.9;
    return [
      glyph('ship', x + s / 2, y + 1, s) +
        glyph('ship', x + w - s / 2, y - 2, s),
      w,
    ];
  }
  if (card.objective === 'place') {
    const r = g * 0.44,
      edge = r * 0.45;
    return [
      `<g opacity=".9">${laurel(x + edge + r, y, r)}</g>` +
        figure(x + edge + r, y + 0.5, fig, SIZES.bonus - 3, { weight: 600 }),
      2 * (r + edge),
    ];
  }
  const name = card.objective === 'sinkings' ? 'part.gun' : 'territory';
  return [
    glyph(name, x + g / 2, y, g) +
      figure(x + g + SPACE.hair, y, fig, SIZES.bonus, {
        anchor: 'start',
        weight: 600,
      }),
    g + SPACE.hair + figW,
  ];
}

function filled(card: SponsorCard, o: { sealed: boolean; fresh: boolean }) {
  const colors = sponsorCloth(card.sponsor),
    [dye, mark] = colors,
    top = clothTop;
  const named = lines(card.name),
    nameY = top + PENNANT.band + 24,
    names = named
      .map((line, i) =>
        label(
          middle,
          nameY + (i - (named.length - 1) / 2) * LINE.gap,
          line,
          SIZES.name
        )
      )
      .join('');
  const fee = grouped(card.fee),
    feeW =
      SIZES.coin +
      SPACE.hair +
      measured(fee, SIZES.fee, { italic: true, weight: 600 }),
    feeY = top + 81,
    feeX = middle - feeW / 2;
  const rowY = top + 107,
    bonus = grouped(card.bonus),
    bonusW =
      SIZES.coin +
      SPACE.hair +
      measured(bonus, SIZES.bonus, { italic: true, weight: 600 });
  const probe = goal(card, 0, 0)[1],
    joint = 14,
    rowW = probe + joint + bonusW,
    x0 = middle - rowW / 2,
    [goalSvg] = goal(card, x0, rowY),
    bx = x0 + probe + joint;
  const chevron = `<path d="M${r2(bx - joint + 4)} ${rowY - 4}l4 4-4 4" fill="none" stroke="${INK.iron}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" opacity=".55"/>`;
  const body =
    emblemAt(
      card.emblem,
      [mark, dye],
      middle,
      top + PENNANT.band - 3,
      SIZES.emblem
    ) +
    names +
    '<g data-guide="fee">' +
    glyph('coin', feeX + SIZES.coin / 2, feeY, SIZES.coin) +
    figure(feeX + feeW, feeY, fee, SIZES.fee, { anchor: 'end', weight: 600 }) +
    '</g>' +
    `<g data-guide="goal-${card.objective}">${goalSvg}</g>` +
    chevron +
    glyph('coin', bx + SIZES.coin / 2, rowY, SIZES.coin) +
    figure(bx + bonusW, rowY, bonus, SIZES.bonus, {
      anchor: 'end',
      weight: 600,
    }) +
    `<g class="${o.fresh ? 'tied' : ''}">${knots(middle, footTop + 10, card.racesLeft, mark)}</g>`;
  const sealed = o.sealed
    ? `<g class="${o.fresh ? 'landing' : 'still'}">${seal(PENNANT.reach + PENNANT.w - SEAL.inset, top + PENNANT.band, SEAL.r)}</g>`
    : '';
  return (
    rig() +
    `<g class="furl" style="transform-origin:${middle}px ${top}px">${cloth(colors, body)}${sealed}</g>`
  );
}

const hollow = () =>
  rig(true) +
  `<g data-guide="hollow">${emptyCloth()}</g>` +
  `<g opacity=".3">${shieldOutline(middle, clothTop + PENNANT.band - 3, SIZES.emblem)}</g>`;

function ground() {
  const w = SHEET.w,
    rope = (y: number, sag: number) =>
      `<path d="M6 ${y}Q${w / 2} ${y + sag} ${w - 6} ${y}" fill="none" stroke="${INK.sepia}" stroke-width="1.6"/>` +
      `<path d="M6 ${y}Q${w / 2} ${y + sag} ${w - 6} ${y}" fill="none" stroke="${WASH.ochre}" stroke-width=".6" stroke-dasharray="1.6 2.2"/>` +
      [6, w - 6]
        .map(
          (x) =>
            `<circle cx="${x}" cy="${y}" r="3.4" fill="${BRASS}" stroke="${INK.iron}" stroke-width=".8"/>`
        )
        .join('');
  const hook = (x: number, y: number) =>
    `<path d="M${x} ${y - 1}v4.5a2.6 2.6 0 1 0 2.6 2.6" fill="none" stroke="${BRASS}" stroke-width="1.5" stroke-linecap="round"/>`;
  return (
    sheet(0, 0, w, SHEET.h, { seed: 37 }) +
    rope(ROW.slots + 1, 0) +
    rope(ROW.offers + 1, 2) +
    [0, 1, 2].map((i) => hook(columnX(i), ROW.offers + 2)).join('')
  );
}

function idle() {
  const y = ROW.offers + (SHEET.h - ROW.offers) / 2 + SPACE.gap,
    size = least('hourglass') + 10;
  return glyph('hourglass', SHEET.w / 2, y, size, { opacity: FAINT });
}

type Flight = {
  readonly sponsor: number;
  readonly from: number;
  readonly slot: number;
};

type Answer =
  | {
      readonly to: 'refuse offer' | 'refuse slot' | 'sway slot';
      readonly i: number;
    }
  | { readonly to: 'beckon' };

export interface Sponsoring {
  readonly view: SponsorsView | null;
  readonly before: readonly number[];
  readonly lifted: number | null;
  readonly flight: Flight | null;
  readonly flown: Flight | null;
  readonly slots: readonly string[];
  readonly offers: readonly string[];
  readonly shows: number;
  readonly opening: boolean;
  readonly stirs: number;
  readonly bare: boolean;
  readonly answer: Answer | null;
  readonly asked: { readonly offer: number; readonly slot: number } | null;
}

export type SponsorsEvent =
  | { readonly type: 'Show'; readonly view: SponsorsView }
  | { readonly type: 'Open' }
  | { readonly type: 'Reset' }
  | { readonly type: 'Offer'; readonly i: number }
  | { readonly type: 'Slot'; readonly i: number }
  | { readonly type: 'Refused'; readonly slot: number };

const EMPTY = ['', '', ''] as const;

export const unsponsored: Sponsoring = {
  view: null,
  before: [],
  lifted: null,
  flight: null,
  flown: null,
  slots: EMPTY,
  offers: EMPTY,
  shows: 0,
  opening: false,
  stirs: 0,
  bare: true,
  answer: null,
  asked: null,
};

const slotKey = (card: SponsorCard | null) =>
  card ? `${card.sponsor}:${card.racesLeft}` : 'empty';

function sponsorsShown(s: Sponsoring, v: SponsorsView): Sponsoring {
  const flight = s.flight,
    fresh = v.slots.findIndex(
      (card, i) =>
        !!card && flight?.slot === i && flight.sponsor === card.sponsor
    );
  const lifted =
    s.lifted !== null && !v.offers.some((o) => o.sponsor === s.lifted)
      ? null
      : s.lifted;
  return {
    ...s,
    view: v,
    before: s.view?.offers.map((o) => o.sponsor) ?? [],
    lifted,
    flight: fresh >= 0 ? null : flight,
    flown: fresh >= 0 ? flight : null,
    slots: v.slots.map(slotKey),
    offers: EMPTY.map((_, i) => {
      const card = v.offers[i];
      return card ? JSON.stringify(card) : '';
    }),
    shows: s.shows + 1,
    opening: s.view === null,
    stirs: s.stirs + 1,
    bare: v.offers.length === 0,
  };
}

function slotTapped(s: Sponsoring, i: number): Sponsoring {
  const v = s.view;
  if (!v) return s;
  const lifted = s.lifted,
    offer =
      lifted === null ? -1 : v.offers.findIndex((o) => o.sponsor === lifted);
  if (v.slots[i] !== null)
    return {
      ...s,
      answer: { to: offer >= 0 ? 'refuse slot' : 'sway slot', i },
    };
  if (offer < 0)
    return {
      ...s,
      answer:
        v.offers.length === 0 ? { to: 'refuse slot', i } : { to: 'beckon' },
    };
  return {
    ...s,
    flight: { sponsor: v.offers[offer].sponsor, from: offer, slot: i },
    lifted: null,
    asked: { offer, slot: i },
  };
}

export function sponsored(
  s: Sponsoring,
  e: SponsorsEvent | Clocked
): Sponsoring {
  switch (e.type) {
    case 'Show':
      return sponsorsShown(s, e.view);
    case 'Open':
      return { ...s, lifted: null, flight: null, slots: EMPTY, view: null };
    case 'Reset':
      return { ...s, lifted: null, flight: null };
    case 'Offer': {
      const card = s.view?.offers[e.i];
      if (!card) return s;
      if (!card.signable)
        return { ...s, answer: { to: 'refuse offer', i: e.i } };
      return {
        ...s,
        lifted: s.lifted === card.sponsor ? null : card.sponsor,
        stirs: s.stirs + 1,
      };
    }
    case 'Slot':
      return slotTapped(s, e.i);
    case 'Refused':
      return {
        ...s,
        flight: null,
        answer: { to: 'refuse slot', i: e.slot },
        stirs: s.stirs + 1,
      };
    default:
      return s;
  }
}

export interface Sponsors {
  readonly el: HTMLElement;
  open(): void;
  show(v: SponsorsView): void;
  reset(): void;
}

export function createSponsors(calls: LobbyCalls): Sponsors {
  const el = screen();
  const body = piece(el, 'bottom center', false, true);
  body.style.width = `${SHEET.w}px`;
  body.style.height = `${SHEET.h}px`;
  placed(body, 0, 0, SHEET.w, SHEET.h).append(
    svgNode(SHEET.w, SHEET.h, ground())
  );
  const quiet = placed(body, 0, 0, SHEET.w, SHEET.h);
  quiet.append(svgNode(SHEET.w, SHEET.h, idle()));

  const hang = (i: number, y: number, scale: number) => {
    const w = RIGGED.w * scale,
      h = RIGGED.h * scale,
      at = placed(body, columnX(i) - w / 2, y, w, h);
    at.className = 'pennant';
    const inner = placed(at, 0, 0, RIGGED.w, RIGGED.h);
    inner.style.transformOrigin = '0 0';
    inner.style.transform = scale === 1 ? '' : `scale(${scale})`;
    return { at, inner };
  };
  const slots = [0, 1, 2].map((i) => hang(i, ROW.slots, 1));
  const offers = [0, 1, 2].map((i) => hang(i, ROW.offers, SMALL));

  const restart = (node: HTMLElement, ...names: string[]) => {
    node.classList.remove(...names);
    reflow(node);
    node.classList.add(...names);
  };

  function swing(node: HTMLElement, i: number, delay = 0, angle = 1) {
    node.style.setProperty(
      '--a',
      `${r2(MOTION.sway.swing * angle * (i % 2 ? -1 : 1))}deg`
    );
    node.style.setProperty('--d', `${delay}ms`);
    restart(node, 'swing');
  }

  function waiting(view: SponsorsView | null, lifted: number | null) {
    const open = (view?.open.length ?? 0) > 0;
    for (const [i, { at }] of offers.entries()) {
      const card = view?.offers[i];
      const breezy = !!card && card.signable && lifted !== card.sponsor;
      at.classList.toggle('breeze', breezy);
      at.classList.toggle('lifted', !!card && lifted === card.sponsor);
    }
    for (const [i, { at }] of slots.entries())
      at.classList.toggle(
        'inviting',
        open && lifted !== null && view?.slots[i] === null
      );
  }

  function drawSlot(
    i: number,
    card: SponsorCard | null,
    flown: Flight | null,
    opening: boolean
  ) {
    const { at, inner } = slots[i];
    const fresh = !!card && flown?.slot === i;
    inner.replaceChildren(
      svgNode(
        RIGGED.w,
        RIGGED.h,
        card ? filled(card, { sealed: true, fresh }) : hollow()
      )
    );
    at.dataset.tap = `slot-${i}`;
    if (fresh && flown && card) {
      const from = flown.from;
      const dx = columnX(from) - columnX(i),
        dy = ROW.offers - ROW.slots;
      at.style.setProperty('--fx', `${r2(dx)}px`);
      at.style.setProperty('--fy', `${r2(dy)}px`);
      at.style.setProperty('--fs', `${SMALL}`);
      at.classList.remove('swing');
      restart(at, 'flown');
      at.addEventListener(
        'animationend',
        (e) => {
          if (e.target !== at) return;
          at.classList.remove('flown');
          swing(at, i, 0, 0.8);
        },
        { once: true }
      );
    } else if (opening) swing(at, i, i * MOTION.sway.stagger);
  }

  function drawOffer(
    i: number,
    card: OfferCard | null,
    drew: boolean,
    was: number,
    opening: boolean
  ) {
    const { at, inner } = offers[i];
    if (drew)
      inner.replaceChildren(
        ...(card
          ? [
              svgNode(
                RIGGED.w,
                RIGGED.h,
                `<g opacity="${card.signable ? 1 : FAINT + 0.18}">${filled(card, { sealed: false, fresh: false })}</g>`
              ),
            ]
          : [])
      );
    reveal(at, card !== null);
    if (!card || (!drew && !opening)) return;
    if (was >= 0 && was !== i) {
      at.style.setProperty('--x', `${r2(columnX(was) - columnX(i))}px`);
      restart(at, 'glide');
    } else if (was < 0 || opening)
      swing(at, i, (opening ? 3 + i : i) * MOTION.sway.stagger, 0.7);
  }

  function answer(a: Answer, v: SponsorsView | null) {
    if (a.to === 'refuse offer') restart(offers[a.i].at, 'refuse');
    else if (a.to === 'refuse slot') restart(slots[a.i].at, 'refuse');
    else if (a.to === 'sway slot') swing(slots[a.i].at, a.i, 0, 0.6);
    else
      for (const [k, { at }] of offers.entries())
        if (k < (v?.offers.length ?? 0))
          swing(at, k, k * MOTION.sway.stagger, 1.2);
  }

  const draw = (was: Sponsoring, s: Sponsoring) => {
    const v = s.view;
    if (s.shows !== was.shows && v) {
      for (const [i, card] of v.slots.entries())
        if (s.slots[i] !== was.slots[i] || s.flown?.slot === i)
          drawSlot(i, card, s.flown, s.opening);
      for (const i of [0, 1, 2]) {
        const card = v.offers[i] ?? null;
        drawOffer(
          i,
          card,
          s.offers[i] !== was.offers[i],
          card ? s.before.indexOf(card.sponsor) : -1,
          s.opening
        );
      }
    }
    if (s.answer !== was.answer && s.answer) answer(s.answer, v);
    if (s.stirs !== was.stirs) waiting(v, s.lifted);
    if (s.bare !== was.bare) {
      quiet.hidden = !s.bare;
      if (s.bare && !s.opening) restart(quiet, 'arrive');
    }
    if (s.asked !== was.asked && s.asked) {
      const refused = calls.send({
        type: 'SignSponsor',
        team: 0,
        offer: s.asked.offer,
        slot: s.asked.slot,
      });
      if (refused !== null) held.send({ type: 'Refused', slot: s.asked.slot });
    }
  };

  const held = hold<Sponsoring, SponsorsEvent>(unsponsored, sponsored, draw);

  for (const [i, { at }] of slots.entries())
    pressable(at, () => held.send({ type: 'Slot', i }), `slot-${i}`);
  for (const [i, { at }] of offers.entries())
    pressable(at, () => held.send({ type: 'Offer', i }), `offer-${i}`);

  return {
    el,
    open: () => held.send({ type: 'Open' }),
    show: (view) => held.send({ type: 'Show', view }),
    reset: () => held.send({ type: 'Reset' }),
  };
}
