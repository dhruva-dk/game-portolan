import {
  NEW_CAREER,
  type NewCareerForm,
  type NewCareerView,
} from '../../career/views/new-career.ts';
import { pressable, ribbon, roundButton } from '../widgets/button.ts';
import { field } from '../widgets/field.ts';
import { MOTION, SIZE, SPACE, TYPE } from '../base/tokens.ts';
import { INK, glyph, r2, svgNode } from '../draw/ink.ts';
import {
  bindLivery,
  liveryFace,
  setLivery,
  type LiveryPick,
} from './livery.ts';
import { die, rhumbs, rose } from '../draw/marks.ts';
import { sheet } from '../widgets/sheet.ts';
import { piece, screen, reflow } from '../base/page.ts';
import { label, measured, word } from '../draw/word.ts';
import type { NewCareerCalls } from './calls.ts';
import { whenStill } from '../base/still.ts';
import { now } from '../base/clock.ts';
import { hold, type Clocked, type Waits } from '../base/hold.ts';
import { nameOf, trace } from '../base/trace.ts';

const SHEET = { w: 272, h: 440 } as const;
const PAD = SPACE.pad;
const INNER = SHEET.w - 2 * PAD;
const TITLE = { y: 42, size: 38, rose: 16, band: 72, rule: 72 } as const;
const ROW = { name: 102, seed: 146, label: 48 } as const;
const DIE = { r: SIZE.slip / 2, size: 26 } as const;
const CHOOSER = { y: 178 } as const;
const START = { y: 400, w: 150, confirm: TYPE.name + 3, tick: 20 } as const;
const RISE = 24;

type NewCareerPricing = (form: NewCareerForm | null) => NewCareerView;

function title(v: NewCareerView) {
  const size = TITLE.size,
    wordW = measured(v.title, size, { weight: 600 }),
    roseD = 2 * TITLE.rose,
    total = roseD + SPACE.gap + wordW,
    left = PAD + (INNER - total) / 2,
    rx = left + TITLE.rose,
    ry = TITLE.y,
    wx = left + roseD + SPACE.gap + wordW / 2;
  const band = `<clipPath id="title-band"><rect x="${PAD}" y="${PAD}" width="${INNER}" height="${TITLE.band - PAD}"/></clipPath>`;
  const ruleY = TITLE.rule,
    half = INNER / 2 - 18,
    cx = PAD + INNER / 2;
  return (
    band +
    `<g clip-path="url(#title-band)"><g class="inked-rhumbs" style="transform-origin:${r2(rx)}px ${r2(ry)}px">${rhumbs(rx, ry, INNER * 1.1, 0.32)}</g></g>` +
    `<g class="inked-rose">${rose(rx, ry, TITLE.rose, 0)}</g>` +
    `<g class="inked-word">${label(wx, ry + 1, v.title, size, { weight: 600, spacing: 0.01 })}</g>` +
    `<g class="inked-rule">` +
    `<path d="M${r2(cx - half)} ${ruleY}H${r2(cx - 7)}M${r2(cx + 7)} ${ruleY}H${r2(cx + half)}" stroke="${INK.iron}" stroke-width=".9"/>` +
    `<path d="M${r2(cx - half + 10)} ${ruleY + 3}H${r2(cx - 12)}M${r2(cx + 12)} ${ruleY + 3}H${r2(cx + half - 10)}" stroke="${INK.iron}" stroke-width=".5" opacity=".6"/>` +
    `<path d="M${r2(cx)} ${ruleY - 4.5}L${r2(cx + 4.5)} ${ruleY}L${r2(cx)} ${ruleY + 4.5}L${r2(cx - 4.5)} ${ruleY}Z" fill="${INK.rubric}" stroke="${INK.iron}" stroke-width=".6"/>` +
    `<circle cx="${r2(cx - half)}" cy="${ruleY}" r="1.6" fill="${INK.iron}"/><circle cx="${r2(cx + half)}" cy="${ruleY}" r="1.6" fill="${INK.iron}"/>` +
    '</g>'
  );
}

function startFace(v: NewCareerView) {
  const cx = PAD + INNER / 2,
    cy = START.y,
    idle = ribbon(
      cx,
      cy,
      START.w,
      word(cx, cy - 1, 'Start', TYPE.ribbon, { weight: 600 })
    );
  if (!v.start.twoTap) return idle;
  const said = measured('Confirm?', START.confirm, { weight: 600 }),
    left = cx - (said + SPACE.hair + START.tick) / 2;
  return (
    `<g class="two"><g class="unsure">${idle}</g><g class="sure">` +
    ribbon(
      cx,
      cy,
      START.w,
      word(left, cy - 1, 'Confirm?', START.confirm, {
        anchor: 'start',
        weight: 600,
      }) +
        glyph(
          'tick',
          left + said + SPACE.hair + START.tick / 2,
          cy - 1,
          START.tick
        ),
      true
    ) +
    '</g></g>'
  );
}

const delayOf = (i: number) =>
  MOTION.deal.after + MOTION.title.after * 2 + i * MOTION.deal.stagger;

const arriving = (i: number) =>
  `class="arrive" style="animation-delay:${delayOf(i)}ms"`;

function arrive(el: HTMLElement, i: number) {
  el.classList.remove('arrive');
  reflow(el);
  el.classList.add('arrive');
  el.style.animationDelay = `${delayOf(i)}ms`;
}

export interface Careering {
  readonly price: NewCareerPricing | null;
  readonly view: NewCareerView | null;
  readonly opens: number;
  readonly updates: number;
  readonly armed: boolean;
  readonly leaving: boolean;
  readonly refusals: number;
  readonly rolls: number;
  readonly rolling: Readonly<Record<string, string>>;
  readonly landed: { readonly seed: string } | null;
  readonly waits: Waits;
}

export type NewCareerEvent =
  | { readonly type: 'Open'; readonly price: NewCareerPricing }
  | {
      readonly type: 'Typed';
      readonly key: 'name' | 'seed';
      readonly value: string;
    }
  | { readonly type: 'Pick'; readonly kind: LiveryPick; readonly i: number }
  | { readonly type: 'Roll'; readonly seed: string; readonly at: number }
  | { readonly type: 'Start' }
  | { readonly type: 'Disarm' };

export const uncareered: Careering = {
  price: null,
  view: null,
  opens: 0,
  updates: 0,
  armed: false,
  leaving: false,
  refusals: 0,
  rolls: 0,
  rolling: {},
  landed: null,
  waits: {},
};

function formed(s: Careering, form: NewCareerForm): Careering {
  if (!s.price) return s;
  const view = s.price(form);
  return {
    ...s,
    view,
    updates: s.updates + 1,
    armed: view.start.faint ? false : s.armed,
  };
}

function picked(s: Careering, kind: LiveryPick, i: number): Careering {
  const form = s.view?.form;
  if (!form) return s;
  if (kind === 'dye')
    return formed(s, {
      ...form,
      livery: { ...form.livery, dye: i },
      dyed: true,
    });
  if (kind === 'pattern')
    return formed(s, { ...form, livery: { ...form.livery, pattern: i } });
  return formed(s, { ...form, emblem: i });
}

const without = <T>(r: Readonly<Record<string, T>>, name: string) =>
  Object.fromEntries(Object.entries(r).filter(([n]) => n !== name));

function landed(s: Careering, name: string): Careering {
  if (!Object.hasOwn(s.rolling, name)) return s;
  const seed = s.rolling[name],
    rolled: Careering = {
      ...s,
      rolling: without(s.rolling, name),
      waits: without(s.waits, name),
      landed: { seed },
    },
    form = s.view?.form;
  return form ? formed(rolled, { ...form, seed }) : rolled;
}

function started(s: Careering): Careering {
  const v = s.view;
  if (!v || s.leaving) return s;
  if (!v.options) return { ...s, refusals: s.refusals + 1 };
  if (v.start.twoTap && !s.armed) return { ...s, armed: true };
  return { ...s, armed: false, leaving: true };
}

export function careered(s: Careering, e: NewCareerEvent | Clocked): Careering {
  switch (e.type) {
    case 'Open':
      return {
        ...s,
        price: e.price,
        view: e.price(null),
        opens: s.opens + 1,
        armed: false,
        leaving: false,
        rolling: {},
        waits: {},
      };
    case 'Typed': {
      const form = s.view?.form;
      return form ? formed(s, { ...form, [e.key]: e.value }) : s;
    }
    case 'Pick':
      return picked(s, e.kind, e.i);
    case 'Roll': {
      const rolls = s.rolls + 1,
        name = `roll-${rolls}`;
      return {
        ...s,
        rolls,
        rolling: { ...s.rolling, [name]: e.seed },
        waits: {
          ...s.waits,
          [name]: { at: e.at + MOTION.roll.land, as: 'roll lands' },
        },
      };
    }
    case 'Woke':
      return landed(s, e.name);
    case 'Start':
      return started(s);
    case 'Disarm':
      return s.armed ? { ...s, armed: false } : s;
    default:
      return s;
  }
}

export interface NewCareer {
  readonly el: HTMLElement;
  open(pricing: NewCareerPricing): void;
}

export function createNewCareer(calls: NewCareerCalls): NewCareer {
  const el = screen();
  const body = piece(el, 'top left', false, true);
  body.style.width = `${SHEET.w}px`;
  body.style.height = `${SHEET.h}px`;
  const fieldX = PAD + ROW.label;
  const fields = {
    name: field(body, fieldX, ROW.name, INNER - ROW.label, {
      most: NEW_CAREER.name.most,
      value: '',
      name: 'name',
      changed: (value) => held.send({ type: 'Typed', key: 'name', value }),
    }),
    seed: field(
      body,
      fieldX,
      ROW.seed,
      INNER - ROW.label - SPACE.gap - 2 * DIE.r,
      {
        most: NEW_CAREER.seed.most,
        value: '',
        name: 'seed',
        changed: (value) => held.send({ type: 'Typed', key: 'seed', value }),
      }
    ),
  } as const;
  body.replaceChildren();

  const sheetSvg = () => body.querySelector<SVGSVGElement>('svg');
  const part = (id: string) =>
    sheetSvg()?.querySelector<SVGElement>(`#${id}`) ?? null;

  function refuse(target: SVGElement | null) {
    trace('screen', `refused on screen: ${nameOf(target)}`);
    if (!target) return;
    target.classList.remove('refuse');
    reflow(target);
    target.classList.add('refuse');
  }

  function elsewhere(e: PointerEvent) {
    const start = part('start');
    if (e.target instanceof Node && start?.contains(e.target)) return;
    held.send({ type: 'Disarm' });
  }

  function arm(on: boolean) {
    part('start')?.querySelector('.two')?.classList.toggle('armed', on);
    if (on) document.addEventListener('pointerdown', elsewhere, true);
    else document.removeEventListener('pointerdown', elsewhere, true);
  }

  function setStart(v: NewCareerView, before: NewCareerView | null) {
    const start = part('start'),
      face = start?.querySelector<SVGElement>('.lively');
    if (!start || !face) return;
    face.style.opacity = v.start.faint ? '0.42' : '1';
    if (v.start.faint) arm(false);
    if (before?.start.faint && !v.start.faint) {
      face.classList.remove('waking');
      reflow(face);
      face.classList.add('waking');
    }
  }

  function updated(v: NewCareerView, before: NewCareerView | null) {
    const svg = sheetSvg();
    if (svg) setLivery(svg, 'livery', INNER, v);
    setStart(v, before);
    const was = before?.wearing ?? null,
      now = v.wearing;
    if (
      before?.emblem !== v.emblem ||
      was?.dye !== now?.dye ||
      was?.pattern !== now?.pattern
    )
      calls.scene.wear(now, v.emblem);
  }

  function roll() {
    const dieMark = part('roll-die');
    dieMark?.classList.remove('rolling');
    reflow(dieMark);
    dieMark?.classList.add('rolling');
  }

  function leave(v: NewCareerView) {
    const options = v.options;
    if (!options) return;
    fields.name.input.blur();
    fields.seed.input.blur();
    body.style.transition = `transform ${MOTION.sheet.leave}ms ${MOTION.sheet.leaveEase}, opacity ${MOTION.sheet.leave}ms ease`;
    body.style.transform = `translateX(${-RISE}px)`;
    body.style.opacity = '0';
    whenStill(body, () => calls.start(options));
  }

  function build(v: NewCareerView) {
    fields.name.input.blur();
    fields.seed.input.blur();
    body.replaceChildren();
    const dx = PAD + INNER - DIE.r;
    const svg = svgNode(
      SHEET.w,
      SHEET.h,
      sheet(0, 0, SHEET.w, SHEET.h, {
        seed: 61,
        close: v.close ? 'back' : undefined,
      }) +
        title(v) +
        `<g ${arriving(0)}>${word(PAD, ROW.name, 'Name', TYPE.word, { anchor: 'start', weight: 600 })}</g>` +
        `<g ${arriving(1)}>${word(PAD, ROW.seed, 'Seed', TYPE.word, { anchor: 'start', weight: 600 })}` +
        `<g id="roll">${roundButton(dx, ROW.seed, DIE.r, `<g id="roll-die">${die(dx, ROW.seed, DIE.size)}</g>`)}</g></g>` +
        `<g ${arriving(2)}><g transform="translate(${PAD} ${CHOOSER.y})">${liveryFace('livery', INNER, v)}</g></g>` +
        `<g ${arriving(3)}><g id="start"><g class="lively">${startFace(v)}</g></g></g>`
    );
    body.append(svg, fields.name.el, fields.seed.el);
    fields.name.set(v.name.value);
    fields.seed.set(v.seed.value);
    arrive(fields.name.el, 0);
    arrive(fields.seed.el, 1);
    pressable(
      part('roll'),
      () => held.send({ type: 'Roll', seed: calls.roll(), at: now() }),
      'roll'
    );
    pressable(part('start'), () => held.send({ type: 'Start' }), 'start');
    if (v.close) pressable(part('back'), () => calls.close(), 'back');
    bindLivery(svg, 'livery', (kind, i) => {
      held.send({ type: 'Pick', kind, i });
    });
    setStart(v, null);
  }

  function opened(v: NewCareerView) {
    el.style.cssText = '';
    build(v);
    el.hidden = false;
    body.style.transition = 'none';
    body.style.transform = `translateX(${-RISE}px)`;
    body.style.opacity = '0';
    reflow(body);
    body.style.transition = `transform ${MOTION.sheet.ms}ms ${MOTION.sheet.ease}, opacity ${MOTION.sheet.ms * 0.7}ms ease`;
    body.style.transform = '';
    body.style.opacity = '1';
    calls.scene.wear(v.wearing, v.emblem);
  }

  const draw = (was: Careering, s: Careering) => {
    const v = s.view;
    if (s.armed !== was.armed || s.opens !== was.opens) arm(s.armed);
    if (v && s.opens !== was.opens) opened(v);
    if (s.rolls !== was.rolls) roll();
    if (s.landed && s.landed !== was.landed)
      fields.seed.set(s.landed.seed, true);
    if (v && s.updates !== was.updates) updated(v, was.view);
    if (s.refusals !== was.refusals) refuse(part('start'));
    if (v && s.leaving && !was.leaving) leave(v);
  };

  const held = hold<Careering, NewCareerEvent>(uncareered, careered, draw);

  return { el, open: (price) => held.send({ type: 'Open', price }) };
}
