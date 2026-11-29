import {
  LOBBY_BUTTONS,
  type LobbyButton,
  type LobbyView,
} from '../../career/views/lobby.ts';
import { guideFace } from '../widgets/speech-bubble.ts';
import {
  bound,
  closeButton,
  pressable,
  ribbon,
  roundButton,
} from '../widgets/button.ts';
import { gullHead } from '../draw/gull.ts';
import { FAINT, MOTION, ONWARD, SIZE, SPACE, TYPE } from '../base/tokens.ts';
import { INK, figure, galleon, glyph, r2, slip, svgNode } from '../draw/ink.ts';
import { least } from '../draw/stat-names.ts';
import { laurel } from '../draw/marks.ts';
import { rise } from '../widgets/sheet.ts';
import { onResize, piece, screen, reflow } from '../base/page.ts';
import { label, measured, word, type Word } from '../draw/word.ts';
import { createOrb } from './planet-orb.ts';
import type { LobbyCalls, ScreenName } from './calls.ts';
import { grouped } from '../base/number-text.ts';
import { now } from '../base/clock.ts';
import { hold, type Clocked } from '../base/hold.ts';
import { trace } from '../base/trace.ts';

const NEXT = { orb: 30, h: 82, text: 82, top: 4 } as const;
const BUTTON = { r: SIZE.disc, step: 74, word: 13 } as const;
const SAIL = { ...ONWARD, ship: 58 } as const;
const STARS = 5;

const BUTTONS: Record<
  LobbyButton,
  { word: Word; screen: ScreenName; mark: (x: number, y: number) => string }
> = {
  ship: {
    word: 'Ship',
    screen: 'ship',
    mark: (x, y) => glyph('ship', x, y - 1, 32),
  },
  team: {
    word: 'Team',
    screen: 'team',
    mark: (x, y) =>
      `<g transform="translate(${x - 19} ${y - 20})">${gullHead(38)}</g>`,
  },
  sponsors: {
    word: 'Sponsors',
    screen: 'sponsors',
    mark: (x, y) => glyph('pennant', x + 1, y, 30),
  },
  opponents: {
    word: 'Opponents',
    screen: 'opponents',
    mark: (x, y) => glyph('table', x, y, 30),
  },
};

const figureWidth = (s: string, size: number) =>
  measured(s, size, { italic: true, weight: 600 });

function ratingRow(x: number, y: number, mark: string, rating: number) {
  const size = least('star'),
    step = size * 0.98;
  let s = mark;
  for (let i = 0; i < STARS; i++)
    s += glyph('star', x + i * step, y, size, {
      opacity: i < rating ? 1 : FAINT * 0.6,
    });
  return s;
}

function nextSlip(view: LobbyView) {
  const name = view.next.planet,
    nameSize = TYPE.name + 1;
  const mark = least('heal'),
    star = least('star'),
    stars = NEXT.text + mark + SPACE.gap + star / 2;
  const textW = Math.max(
    measured(name, nameSize, { weight: 600 }),
    mark + SPACE.gap + (STARS - 1) * star * 0.98 + star
  );
  const w = Math.ceil(NEXT.text + textW + SPACE.pad),
    h = NEXT.h,
    oy = NEXT.top;
  const gx = NEXT.text + mark / 2,
    rows = [oy + 44, oy + 66];
  const svg =
    `<g id="next">${slip(1, oy, w, h)}` +
    `<circle id="orb" cx="${SPACE.pad + NEXT.orb}" cy="${oy + h / 2}" r="${NEXT.orb}" fill="${INK.white}" stroke="none"/>` +
    `<circle cx="${SPACE.pad + NEXT.orb}" cy="${oy + h / 2}" r="${NEXT.orb + 1.2}" fill="none" stroke="${INK.iron}" stroke-width="1.6"/>` +
    `<circle cx="${SPACE.pad + NEXT.orb}" cy="${oy + h / 2}" r="${NEXT.orb + 3.6}" fill="none" stroke="${INK.iron}" stroke-width=".5" opacity=".6"/>` +
    label(NEXT.text, oy + 20, name, nameSize, { anchor: 'start' }) +
    ratingRow(
      stars,
      rows[0],
      glyph('storm', gx, rows[0], mark),
      view.next.storm
    ) +
    ratingRow(
      stars,
      rows[1],
      glyph('heal', gx, rows[1], mark),
      view.next.heals
    ) +
    '</g>';
  return { svg, w: w + 4, h: h + oy + 6 };
}

type Slip = { svg: string; w: number };

function moneySlip(view: LobbyView, shown: number): Slip {
  const debt = view.money.interest !== null,
    text = grouped(shown),
    size = TYPE.figure;
  const coin = least('coin') + 4;
  const w = Math.ceil(
    SPACE.pad +
      coin +
      6 +
      Math.max(
        figureWidth(text, size),
        figureWidth(grouped(view.money.balance), size),
        40
      ) +
      SPACE.pad
  );
  const h = debt ? 56 : SIZE.slip,
    ink = shown < 0 ? INK.rubric : INK.iron;
  const line = SIZE.slip / 2;
  return {
    w,
    svg:
      slip(0, 0, w, h) +
      glyph('coin', SPACE.pad + coin / 2, line, coin) +
      figure(w - SPACE.pad, line, text, size, {
        anchor: 'end',
        weight: 600,
        fill: ink,
      }).replace('<text ', '<text id="balance" ') +
      (debt
        ? `<path d="M${SPACE.pad} ${line + 15}H${w - SPACE.pad}" stroke="${INK.rubric}" stroke-width=".6" opacity=".5"/>` +
          glyph(
            'hourglass',
            SPACE.pad + coin / 2,
            line + 25,
            least('hourglass'),
            { opacity: 0.8 }
          ) +
          figure(
            w - SPACE.pad,
            line + 25,
            grouped(-(view.money.interest ?? 0)),
            TYPE.name,
            { anchor: 'end', weight: 600, fill: INK.rubric }
          )
        : ''),
  };
}

function standingSlip(view: LobbyView): Slip {
  const { place, moved } = view.standing,
    wreath = 14.5,
    up = moved > 0;
  const cx = SPACE.pad + wreath,
    line = SIZE.slip / 2,
    reach = cx + wreath * 1.2;
  const places = moved === 0 ? '' : `${Math.abs(moved)}`;
  const arrow = least('arrow'),
    ax = reach + SPACE.hair + arrow / 2;
  const w = Math.ceil(
    moved === 0
      ? reach + SPACE.pad - 2
      : ax + arrow / 2 + 1 + figureWidth(places, TYPE.name + 2) + SPACE.pad
  );
  return {
    w,
    svg:
      slip(0, 0, w, SIZE.slip) +
      laurel(cx, line + 1, wreath) +
      figure(cx, line + 0.5, place, place >= 10 ? 15 : 17, { weight: 700 }) +
      (moved === 0
        ? ''
        : `<g data-guide="moved" transform="rotate(${up ? -90 : 90} ${r2(ax)} ${line})">${glyph('arrow', ax, line, arrow, { ink: up ? undefined : 'rubric' })}</g>` +
          figure(ax + arrow / 2 + 1, line, places, TYPE.name + 2, {
            anchor: 'start',
            weight: 600,
            fill: up ? INK.iron : INK.rubric,
          })),
  };
}

function raceSlip(view: LobbyView): Slip {
  const line = SIZE.slip / 2,
    g = least('flag');
  if (view.race === null) {
    const w = SPACE.pad * 2 + g + 2;
    return {
      w,
      svg:
        slip(0, 0, w, SIZE.slip) +
        `<g data-guide="winter">${glyph('winter', w / 2, line, g + 2)}</g>`,
    };
  }
  const text = `${view.race.race}/${view.race.of}`;
  const w = Math.ceil(
    SPACE.pad + g + 4 + figureWidth(text, TYPE.figure) + SPACE.pad
  );
  return {
    w,
    svg:
      slip(0, 0, w, SIZE.slip) +
      glyph('flag', SPACE.pad + g / 2, line, g) +
      figure(w - SPACE.pad, line, text, TYPE.figure, {
        anchor: 'end',
        weight: 600,
      }),
  };
}

const cornerKey = (v: LobbyView, covered: boolean) =>
  JSON.stringify([v.money, v.standing, v.race, covered]);

export interface Counting {
  readonly from: number;
  readonly to: number;
  readonly start: number;
  readonly t: number;
}

export interface Lobbied {
  readonly view: LobbyView | null;
  readonly shows: number;
  readonly covered: boolean;
  readonly shown: number;
  readonly red: boolean;
  readonly next: string;
  readonly corner: string;
  readonly sail: string;
  readonly count: Counting | null;
  readonly frames: boolean;
  readonly layouts: number;
  readonly arrivals: number;
}

export type LobbyEvent =
  | { readonly type: 'Show'; readonly view: LobbyView; readonly at: number }
  | { readonly type: 'Arrive' }
  | { readonly type: 'Cover'; readonly on: boolean };

export const unlobbied: Lobbied = {
  view: null,
  shows: 0,
  covered: false,
  shown: 0,
  red: false,
  next: '',
  corner: '',
  sail: '',
  count: null,
  frames: false,
  layouts: 0,
  arrivals: 0,
};

const cornered = (s: Lobbied, corner: string): Lobbied =>
  corner === s.corner ? s : { ...s, corner, red: s.shown < 0 };

function lobbyShown(s: Lobbied, v: LobbyView, at: number): Lobbied {
  const first = s.view === null,
    before = s.view?.money.balance ?? v.money.balance,
    shown = first ? v.money.balance : s.shown;
  const drawn = cornered(
    {
      ...s,
      view: v,
      shows: s.shows + 1,
      shown,
      next: nextSlip(v).svg,
      sail: JSON.stringify(v.sail),
      layouts: s.layouts + 1,
    },
    cornerKey(v, s.covered)
  );
  if (first || before === v.money.balance) return drawn;
  return {
    ...drawn,
    count: { from: shown, to: v.money.balance, start: at, t: 0 },
    frames: true,
  };
}

function counted(s: Lobbied, at: number): Lobbied {
  const c = s.count;
  if (!c) return s;
  const ms = MOTION.number.ms,
    t = ms > 0 ? Math.min(1, (at - c.start) / ms) : 1,
    k = 1 - (1 - t) ** 3;
  return {
    ...s,
    count: { ...c, t },
    shown: Math.round(c.from + (c.to - c.from) * k),
    frames: t < 1,
  };
}

export function lobbied(s: Lobbied, e: LobbyEvent | Clocked): Lobbied {
  switch (e.type) {
    case 'Show':
      return lobbyShown(s, e.view, e.at);
    case 'Arrive':
      return s.shown >= 0 ? s : { ...s, arrivals: s.arrivals + 1 };
    case 'Cover': {
      if (e.on === s.covered) return s;
      const covered = { ...s, covered: e.on, layouts: s.layouts + 1 };
      return s.view ? cornered(covered, cornerKey(s.view, e.on)) : covered;
    }
    case 'Frame':
      return counted(s, e.at);
    default:
      return s;
  }
}

export interface Lobby {
  readonly el: HTMLElement;
  show(v: LobbyView): void;
  arrive(): void;
  cover(on: boolean): void;
}

export function createLobby(calls: LobbyCalls): Lobby {
  const el = screen();
  const next = piece(el, 'top left', false, true),
    corner = piece(el, 'top right', false, true),
    buttons = piece(el, 'bottom left', false, true),
    sail = piece(el, 'bottom right', false, true);
  const slipHost = document.createElement('div'),
    nextFace = document.createElement('div'),
    orb = createOrb();
  orb.el.classList.remove('press');
  orb.el.style.pointerEvents = 'none';
  nextFace.style.position = 'relative';
  nextFace.append(slipHost, orb.el);
  next.append(nextFace);
  pressable(nextFace, () => calls.open('planet'), 'next');
  const row = document.createElement('div');
  buttons.append(row);
  const placeOrb = () =>
    orb.place(SPACE.pad, NEXT.top + NEXT.h / 2 - NEXT.orb, NEXT.orb * 2, true);
  placeOrb();
  onResize(placeOrb);

  function drawCorner(v: LobbyView, s: Lobbied, wasRed: boolean) {
    const covered = s.covered;
    const slips = [moneySlip(v, s.shown), standingSlip(v), raceSlip(v)];
    const gap = SPACE.gap,
      disc = SIZE.disc - 2,
      face = disc * 2;
    const w =
      face + gap + slips.reduce((a, s) => a + s.w + gap, 0) + disc * 2 + 4;
    const ids = ['money', 'standing', 'race'];
    const laid = slips.reduce(
      (at, one, i) => ({
        x: at.x + one.w + gap,
        svg:
          at.svg +
          `<g id="${ids[i]}" data-guide="${ids[i]}" transform="translate(${r2(at.x)} ${(disc * 2 - SIZE.slip) / 2})"><g>${one.svg}</g></g>`,
      }),
      { x: face + gap, svg: `<g id="guide">${guideFace(0, 0, face)}</g>` }
    );
    const cx = w - disc - 2,
      cy = disc;
    const art =
      laid.svg +
      (covered
        ? `<g id="close" class="pop">${closeButton(cx, cy, disc)}</g>`
        : `<g id="settings">${roundButton(cx, cy, disc, glyph('wheel', cx, cy, 30))}</g>`);
    const svg = svgNode(w, disc * 2 + 24, art);
    corner.replaceChildren(svg);
    trace('draw', `lobby corner rebuilt (${covered ? 'close' : 'settings'})`);
    if (s.red && !wasRed)
      svg.querySelector('#money > g')?.classList.add('debt-in');
    bound(svg, 'guide', () => calls.replay(), 'guide');
    bound(svg, 'standing', () => calls.open('opponents'), 'standing');
    if (covered) bound(svg, 'close', () => calls.close(), 'close');
    else bound(svg, 'settings', () => calls.open('settings'), 'settings');
  }

  function drawButtons() {
    const r = BUTTON.r,
      top = 26;
    const s = LOBBY_BUTTONS.map((id, i) => {
      const cx = r + 4 + i * BUTTON.step,
        cy = top + r;
      const look = BUTTONS[id];
      return (
        `<g id="b-${id}">` +
        roundButton(cx, cy, r, look.mark(cx, cy)) +
        word(cx, cy + r + BUTTON.word, look.word, TYPE.word, {
          weight: 600,
          halo: 'rgba(247,238,219,.92)',
        }) +
        '</g>'
      );
    }).join('');
    const w = BUTTON.step * LOBBY_BUTTONS.length,
      h = top + 2 * r + BUTTON.word + 14;
    const svg = svgNode(w, h, s);
    row.replaceChildren(svg);
    buttons.style.width = `${w}px`;
    trace('draw', 'lobby buttons rebuilt');
    for (const id of LOBBY_BUTTONS)
      bound(svg, `b-${id}`, () => calls.open(BUTTONS[id].screen), id);
  }

  function drawSail(v: LobbyView) {
    const { w, h } = SAIL,
      ship = SAIL.ship,
      said = measured('SAIL', TYPE.ribbon, { weight: 700, spacing: 0.16 }),
      x0 = w / 2 - (ship + SPACE.hair + said) / 2 - 3;
    const s =
      `<g id="sail">` +
      ribbon(
        w / 2,
        h / 2,
        w - 10,
        galleon(x0 + ship / 2, h / 2 - 3, ship, { waves: true }) +
          word(x0 + ship + SPACE.hair, h / 2 + 1, 'SAIL', TYPE.ribbon, {
            anchor: 'start',
            weight: 700,
            spacing: 0.16,
          }),
        true
      ) +
      '</g>';
    const svg = svgNode(w, h, s);
    sail.replaceChildren(svg);
    bound(svg, 'sail', () => {
      for (const order of v.sail) calls.send(order);
    });
  }

  function drawCount(shown: number, done: boolean) {
    const text = corner.querySelector('#balance');
    if (text) {
      text.textContent = grouped(shown);
      text.setAttribute('fill', shown < 0 ? INK.rubric : INK.iron);
    }
    if (done) trace('draw', 'money count done');
  }

  const draw = (was: Lobbied, s: Lobbied) => {
    const v = s.view;
    if (s.covered !== was.covered)
      trace('screen', `lobby ${s.covered ? 'covered' : 'uncovered'}`);
    if (v && s.shows !== was.shows) {
      if (s.next !== was.next) {
        const n = nextSlip(v);
        slipHost.replaceChildren(svgNode(n.w, n.h, n.svg));
      }
      orb.show(calls.chart(), calls.chart() === null);
    }
    if (v && s.corner !== was.corner) drawCorner(v, s, was.red);
    if (v && s.shows !== was.shows) {
      if (was.shows === 0) drawButtons();
      if (s.sail !== was.sail) drawSail(v);
    }
    const c = s.count;
    if (c && c !== was.count && c.start === was.count?.start)
      drawCount(s.shown, c.t === 1);
    if (s.layouts !== was.layouts && v) {
      rise(next, !s.covered);
      rise(buttons, !s.covered);
      rise(sail, !s.covered);
    }
    if (s.shows === 1 && was.shows === 0) el.hidden = false;
    if (s.arrivals !== was.arrivals) {
      const slip = corner.querySelector('#money > g');
      if (!slip) return;
      slip.classList.remove('debt-in');
      reflow(slip);
      slip.classList.add('debt-in');
    }
  };

  const held = hold<Lobbied, LobbyEvent>(unlobbied, lobbied, draw);

  return {
    el,
    show: (view) => held.send({ type: 'Show', view, at: now() }),
    arrive: () => held.send({ type: 'Arrive' }),
    cover: (on) => held.send({ type: 'Cover', on }),
  };
}
