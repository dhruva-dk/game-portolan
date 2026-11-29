import { beat } from '../base/beats.ts';
import type { PaintEdit, PaintView } from '../../career/views/paint.ts';
import { pressable, ribbon } from '../widgets/button.ts';
import { grouped } from '../base/number-text.ts';
import { MOTION, SPACE, TYPE } from '../base/tokens.ts';
import { liveryColors } from '../draw/emblem.ts';
import { INK, figure, glyph, r2, svgNode } from '../draw/ink.ts';
import { least } from '../draw/stat-names.ts';
import {
  LIVERY_HEIGHT,
  bindLivery,
  liveryFace,
  setLivery,
  type LiveryPick,
} from './livery.ts';
import { dyePot } from '../draw/marks.ts';
import { sheet } from '../widgets/sheet.ts';
import { hold, type Clocked } from '../base/hold.ts';
import { piece, screen, reflow } from '../base/page.ts';
import { measured, word } from '../draw/word.ts';
import type { LobbyCalls } from './calls.ts';

const PAD = SPACE.pad;
const W = 272;
const INNER = W - 2 * PAD;
const TITLE = { y: 36, pot: 34, size: 30, rule: 62 } as const;
const CHOOSER = { y: 78 } as const;
const REPAINT = {
  y: CHOOSER.y + LIVERY_HEIGHT + 34,
  w: 150,
  size: TYPE.figure,
} as const;
const H = REPAINT.y + 30;

type PaintPricing = (edit: PaintEdit | null) => PaintView;

function titleLeft() {
  const said = measured('Paint', TITLE.size, { weight: 600 });
  return { said, left: PAD + (INNER - TITLE.pot - SPACE.gap - said) / 2 };
}

const pot = (dye: string) =>
  dyePot(titleLeft().left + TITLE.pot / 2, TITLE.y + 2, TITLE.pot, dye);

function title(dye: string) {
  const { said, left } = titleLeft(),
    cx = PAD + INNER / 2,
    half = INNER / 2 - 24,
    y = TITLE.rule;
  return (
    `<g class="inked-rose"><g id="pot">${pot(dye)}</g></g>` +
    `<g class="inked-word">${word(left + TITLE.pot + SPACE.gap + said / 2, TITLE.y + 1, 'Paint', TITLE.size, { weight: 600 })}</g>` +
    `<g class="inked-rule"><path d="M${r2(cx - half)} ${y}H${r2(cx - 7)}M${r2(cx + 7)} ${y}H${r2(cx + half)}" stroke="${INK.iron}" stroke-width=".9"/>` +
    `<path d="M${r2(cx)} ${y - 4.5}L${r2(cx + 4.5)} ${y}L${r2(cx)} ${y + 4.5}L${r2(cx - 4.5)} ${y}Z" fill="${INK.rubric}" stroke="${INK.iron}" stroke-width=".6"/>` +
    `<circle cx="${r2(cx - half)}" cy="${y}" r="1.6" fill="${INK.iron}"/><circle cx="${r2(cx + half)}" cy="${y}" r="1.6" fill="${INK.iron}"/></g>`
  );
}

function repaintFace(v: PaintView) {
  const cx = PAD + INNER / 2,
    cy = REPAINT.y,
    coin = least('coin') + 2,
    cost = grouped(v.cost),
    w =
      coin +
      SPACE.hair +
      measured(cost, REPAINT.size, { italic: true, weight: 600 }),
    x = cx - w / 2;
  return (
    ribbon(
      cx,
      cy,
      REPAINT.w,
      glyph('coin', x + coin / 2, cy - 1, coin) +
        figure(x + w, cy - 1, cost, REPAINT.size, {
          anchor: 'end',
          weight: 600,
        }),
      !v.faint
    ) +
    `<g class="short" opacity="${v.why === 'funds' ? 1 : 0}">${glyph('cross', x + coin / 2, cy - 1, coin + 3, { ink: 'rubric' })}</g>`
  );
}

export interface Painting {
  readonly price: PaintPricing | null;
  readonly view: PaintView | null;
  readonly builds: number;
  readonly done: boolean;
  readonly asked: PaintEdit | null;
  readonly refusals: number;
}

export type PaintEvent =
  | { readonly type: 'Open' }
  | { readonly type: 'Show'; readonly price: PaintPricing }
  | { readonly type: 'Pick'; readonly kind: LiveryPick; readonly i: number }
  | { readonly type: 'Repaint' }
  | { readonly type: 'Refused' };

export const unpainted: Painting = {
  price: null,
  view: null,
  builds: 0,
  done: false,
  asked: null,
  refusals: 0,
};

const editOf = (v: PaintView | null): PaintEdit | null =>
  v && { livery: v.livery, emblem: v.emblem };

function picking(v: PaintView, kind: LiveryPick, i: number): PaintEdit | null {
  const swatch =
    kind === 'dye'
      ? v.dyes[i]
      : kind === 'pattern'
        ? v.patterns[i]
        : v.emblems[i];
  if (!swatch || swatch.faint) return null;
  const now = { livery: v.livery, emblem: v.emblem };
  if (kind === 'dye') return { ...now, livery: { ...v.livery, dye: i } };
  if (kind === 'pattern')
    return { ...now, livery: { ...v.livery, pattern: i } };
  return { ...now, emblem: i };
}

export function painted(s: Painting, e: PaintEvent | Clocked): Painting {
  switch (e.type) {
    case 'Open':
      return { ...s, view: null, done: false };
    case 'Show': {
      if (s.done) return { ...s, price: e.price };
      const v = e.price(editOf(s.view));
      if (s.view === null)
        return { ...s, price: e.price, view: v, builds: s.builds + 1 };
      return { ...s, price: e.price, view: e.price(editOf(v)) };
    }
    case 'Pick': {
      if (!s.view || s.done || !s.price) return s;
      const next = picking(s.view, e.kind, e.i);
      return next ? { ...s, view: s.price(next) } : s;
    }
    case 'Repaint':
      if (!s.view || s.done) return s;
      if (s.view.faint) return { ...s, refusals: s.refusals + 1 };
      return { ...s, done: true, asked: editOf(s.view) };
    case 'Refused':
      return { ...s, done: false, refusals: s.refusals + 1 };
    default:
      return s;
  }
}

export interface Paint {
  readonly el: HTMLElement;
  open(): void;
  show(pricing: PaintPricing): void;
  edit(): PaintEdit | null;
}

export function createPaint(calls: LobbyCalls): Paint {
  const el = screen();
  el.hidden = true;
  const body = piece(el, 'top left', false, true);
  body.style.width = `${W}px`;
  body.style.height = `${H}px`;

  const part = (id: string) => body.querySelector<SVGElement>(`#${id}`);

  function replay(target: Element | null | undefined, name: string) {
    if (!target) return;
    target.classList.remove(name);
    reflow(target);
    target.classList.add(name);
  }

  function setRepaint(v: PaintView, before: PaintView) {
    const face = part('repaint')?.querySelector<SVGElement>('.lively');
    if (!face) return;
    if (before.faint !== v.faint || before.why !== v.why) {
      face.innerHTML = repaintFace(v);
      face.style.opacity = v.faint ? '0.42' : '1';
      if (before.faint && !v.faint) replay(face, 'waking');
    }
  }

  function update(v: PaintView, before: PaintView) {
    const svg = body.firstElementChild;
    if (!(svg instanceof SVGSVGElement)) return;
    setLivery(svg, 'livery', INNER, v);
    setRepaint(v, before);
    const potEl = part('pot');
    if (potEl && before.livery.dye !== v.livery.dye) {
      potEl.innerHTML = pot(liveryColors(v.livery)[0]);
      replay(potEl, 'answer');
    }
    if (
      before.emblem !== v.emblem ||
      before.livery.dye !== v.livery.dye ||
      before.livery.pattern !== v.livery.pattern
    )
      calls.scene.wear(v.livery, v.emblem);
  }

  function build(v: PaintView) {
    let s = sheet(0, 0, W, H, { seed: 83 });
    s += title(liveryColors(v.livery)[0]);
    s += `<g class="arrive" style="animation-delay:${MOTION.deal.after}ms"><g transform="translate(${PAD} ${CHOOSER.y})">${liveryFace('livery', INNER, v)}</g></g>`;
    s += `<g class="arrive" style="animation-delay:${MOTION.deal.after + MOTION.deal.stagger}ms"><g id="repaint"><g class="lively" style="opacity:${v.faint ? 0.42 : 1}">${repaintFace(v)}</g></g></g>`;
    const svg = svgNode(W, H, s);
    body.replaceChildren(svg);
    bindLivery(svg, 'livery', (kind, i) => {
      const before = held.state;
      held.send({ type: 'Pick', kind, i });
      return held.state !== before;
    });
    pressable(part('repaint'), () => held.send({ type: 'Repaint' }), 'repaint');
  }

  const draw = (was: Painting, s: Painting) => {
    const v = s.view;
    if (s.builds !== was.builds && v) build(v);
    else if (v && was.view && v !== was.view) update(v, was.view);
    const lively = () => part('repaint')?.querySelector('.lively');
    if (s.refusals !== was.refusals) replay(lively(), 'refuse');
    const asked = s.asked;
    if (asked === was.asked || !asked) return;
    if (calls.send({ type: 'Repaint', team: 0, ...asked })) {
      held.send({ type: 'Refused' });
      return;
    }
    replay(lively(), 'answer');
    calls.scene.jolt('painted');
    beat('painted');
  };

  const held = hold<Painting, PaintEvent>(unpainted, painted, draw);

  return {
    el,
    open: () => held.send({ type: 'Open' }),
    show: (price) => held.send({ type: 'Show', price }),
    edit: () => editOf(held.state.view),
  };
}
