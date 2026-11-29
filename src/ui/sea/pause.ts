import { pressable, roundButton, twoTap } from '../widgets/button.ts';
import { MOTION, TYPE } from '../base/tokens.ts';
import {
  DUSK,
  GILT,
  INK,
  alpha,
  glyph,
  paperDisc,
  svgNode,
} from '../draw/ink.ts';
import { uncleFace } from '../widgets/speech-bubble.ts';
import { createSettingsSheet, type SettingsPort } from '../widgets/settings.ts';
import { rise, sheet } from '../widgets/sheet.ts';
import { piece, screen } from '../base/page.ts';
import { word, type Word } from '../draw/word.ts';

const PAUSE = { w: 312, h: 156, r: 29, cy: 66, words: 118 } as const;
const FACE = { x: -12, y: -12, size: 36 } as const;

export type Paused = 'playing' | 'paused' | 'settings';

const SPOTS = [62, 156, 250] as const;
const NARROW = (SPOTS[2] - SPOTS[1]) / 2;

function button(id: string, cx: number, mark: string, said: Word) {
  return (
    `<g id="${id}">${roundButton(cx, PAUSE.cy, PAUSE.r, mark)}` +
    word(cx, PAUSE.words, said, TYPE.word + 2, { weight: 600 }) +
    '</g>'
  );
}

function forfeitFace(cx: number) {
  const { cy, r, words } = PAUSE;
  return (
    `<g id="forfeit" class="two">` +
    `<g class="unsure">${roundButton(cx, cy, r, glyph('flag', cx, cy, 30))}` +
    word(cx, words, 'Forfeit', TYPE.word + 2, { weight: 600 }) +
    '</g>' +
    `<g class="sure">${paperDisc(cx, cy, r, INK.rubric)}` +
    `<circle cx="${cx}" cy="${cy}" r="${r - 3.2}" fill="${GILT}"/>` +
    glyph('tick', cx, cy, 28) +
    word(cx, words, 'Confirm?', TYPE.word + 2, { weight: 600 }) +
    '</g></g>'
  );
}

function centered(parent: HTMLElement, w: number, h: number) {
  const el = piece(parent, 'center', false, true);
  el.style.top = '50%';
  el.style.translate = '-50% -50%';
  el.style.width = `${w}px`;
  el.style.height = `${h}px`;
  el.hidden = true;
  return el;
}

export function createPause(
  port: SettingsPort,
  act: { resume(): void; forfeit(): void; replay(): void }
) {
  const el = screen(true);
  const dim = document.createElement('div');
  dim.style.cssText =
    `position:absolute;inset:0;background:${alpha(DUSK, MOTION.paused.dim)};` +
    `opacity:0;transition:opacity ${MOTION.paused.ms}ms ease`;
  el.append(dim);

  const card = centered(el, PAUSE.w, PAUSE.h);
  const art = svgNode(
    PAUSE.w,
    PAUSE.h,
    `<g id="wide">${sheet(0, 0, PAUSE.w, PAUSE.h, { seed: 43 })}</g>` +
      `<g id="narrow">${sheet(NARROW, 0, PAUSE.w - NARROW * 2, PAUSE.h, { seed: 43 })}</g>` +
      '<g id="pair">' +
      button(
        'resume',
        SPOTS[0],
        glyph('arrow', SPOTS[0], PAUSE.cy, 28),
        'Resume'
      ) +
      button(
        'settings',
        SPOTS[1],
        glyph('wheel', SPOTS[1], PAUSE.cy, 30),
        'Settings'
      ) +
      '</g>' +
      forfeitFace(SPOTS[2]) +
      `<g id="uncle">${uncleFace(FACE.x, FACE.y, FACE.size)}</g>`
  );
  card.append(art);

  const settings = createSettingsSheet(port, undefined, () => back());
  const sheetPiece = centered(el, settings.w, settings.h);
  sheetPiece.append(settings.el);

  let state: Paused = 'playing',
    timer = 0;

  const forfeit = art.querySelector<SVGElement>('#forfeit'),
    pair = art.querySelector<SVGElement>('#pair'),
    face = art.querySelector<SVGElement>('#uncle'),
    wide = art.querySelector<SVGElement>('#wide'),
    narrow = art.querySelector<SVGElement>('#narrow');
  const disarm = () => forfeit?.classList.remove('armed');

  function open(o: { forfeit: boolean }) {
    if (state !== 'playing') return;
    state = 'paused';
    window.clearTimeout(timer);
    disarm();
    forfeit?.toggleAttribute('hidden', !o.forfeit);
    wide?.toggleAttribute('hidden', !o.forfeit);
    narrow?.toggleAttribute('hidden', o.forfeit);
    for (const el of [pair, face])
      el?.setAttribute('transform', o.forfeit ? '' : `translate(${NARROW} 0)`);
    el.hidden = false;
    void dim.offsetWidth;
    dim.style.opacity = '1';
    rise(sheetPiece, false, true);
    rise(card, true);
  }
  function close(then: () => void) {
    if (state === 'playing') return;
    state = 'playing';
    disarm();
    rise(card, false);
    rise(sheetPiece, false);
    dim.style.opacity = '0';
    window.clearTimeout(timer);
    timer = window.setTimeout(
      () => {
        el.hidden = true;
      },
      Math.max(MOTION.paused.ms, MOTION.sheet.leave)
    );
    then();
  }
  function back() {
    if (state !== 'settings') return;
    state = 'paused';
    rise(sheetPiece, false);
    rise(card, true);
  }

  pressable(
    art.querySelector<SVGElement>('#resume'),
    () => close(() => act.resume()),
    'resume'
  );
  pressable(
    art.querySelector<SVGElement>('#settings'),
    () => {
      if (state !== 'paused') return;
      state = 'settings';
      disarm();
      settings.show();
      rise(card, false);
      rise(sheetPiece, true);
    },
    'settings'
  );
  twoTap(forfeit, () => close(() => act.forfeit()), 'forfeit');
  pressable(face, () => close(() => act.replay()), 'uncle');

  return {
    get state() {
      return state;
    },
    open,
    resume: () => close(() => act.resume()),
  };
}
