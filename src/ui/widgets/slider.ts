import { INK, PAPER, WASH, paperDisc, r2, roughRect } from '../draw/ink.ts';
import { nameOf, trace } from '../base/trace.ts';
import { own } from '../base/tap-gate.ts';
import { reflow } from '../base/page.ts';
import { hold, type Clocked } from '../base/hold.ts';

const SLIDER = { h: 44, track: 10, knob: 12.5, notch: 5 } as const;

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

export type Track = { x: number; w: number };

const reach = (t: Track) => ({
  left: t.x + SLIDER.knob,
  len: t.w - 2 * SLIDER.knob,
});

export function sliderFace(
  id: string,
  t: Track,
  cy: number,
  share: number,
  o: { wash?: string; mark?: number | null } = {}
) {
  const { left, len } = reach(t),
    th = SLIDER.track,
    top = cy - th / 2,
    at = left + len * clamp01(share),
    r = SLIDER.knob;
  const notch =
    o.mark == null
      ? ''
      : `<path d="M${r2(left + len * o.mark)} ${r2(top - SLIDER.notch)}v${SLIDER.notch - 1.5}M${r2(left + len * o.mark)} ${r2(top + th + 1.5)}v${SLIDER.notch - 1.5}" stroke="${INK.iron}" stroke-width="1.4" stroke-linecap="round"/>`;
  return (
    `<g id="${id}" class="slider">` +
    `<rect x="${t.x}" y="${r2(cy - SLIDER.h / 2)}" width="${t.w}" height="${SLIDER.h}" fill="transparent"/>` +
    `<path d="${roughRect(left - th / 2, top, len + th, th, left + cy)}" fill="${PAPER}" stroke="${INK.iron}" stroke-width="1.1"/>` +
    `<rect id="${id}-fill" x="${r2(left - th / 2 + 1.6)}" y="${r2(top + 1.6)}" width="${r2(Math.max(0, at - left + th / 2 - 1.6))}" height="${r2(th - 3.2)}" rx="${r2((th - 3.2) / 2)}" fill="${o.wash ?? WASH.azure}" opacity=".88"/>` +
    notch +
    `<g id="${id}-thumb" data-cy="${cy}" transform="translate(${r2(at)} ${cy})"><g class="knob">` +
    `<ellipse class="lifted-shade" cx="0" cy="${r2(r * 0.55)}" rx="${r2(r * 1.05)}" ry="${r2(r * 0.55)}" fill="${INK.iron}"/>` +
    paperDisc(0, 0, r) +
    `<path d="M-3.4 -4.5v9M0 -5.5v11M3.4 -4.5v9" stroke="${INK.iron}" stroke-width="1.1" stroke-linecap="round" opacity=".6"/>` +
    '</g></g></g>'
  );
}

function placeSlider(svg: SVGSVGElement, id: string, t: Track, share: number) {
  const { left, len } = reach(t),
    th = SLIDER.track,
    at = left + len * clamp01(share);
  const thumb = svg.querySelector(`#${id}-thumb`);
  thumb?.setAttribute(
    'transform',
    `translate(${r2(at)} ${thumb.getAttribute('data-cy') ?? 0})`
  );
  svg
    .querySelector(`#${id}-fill`)
    ?.setAttribute('width', String(r2(Math.max(0, at - left + th / 2 - 1.6))));
}

export type Slide = { readonly held: number; readonly share: number | null };

export type SlideEvent =
  | { type: 'Press'; id: number; share: number }
  | { type: 'Move'; id: number; share: number }
  | { type: 'Settle'; id: number; kept: number };

export const unslid: Slide = { held: -1, share: null };

export function slid(s: Slide, e: SlideEvent | Clocked): Slide {
  switch (e.type) {
    case 'Press':
      return { held: e.id, share: e.share };
    case 'Move':
      return e.id === s.held ? { ...s, share: e.share } : s;
    case 'Settle':
      return e.id === s.held ? { held: -1, share: e.kept } : s;
    default:
      return s;
  }
}

export function bindSlider(
  svg: SVGSVGElement,
  id: string,
  t: Track,
  act: { move(share: number): void; done(share: number): number }
) {
  const el = svg.querySelector<SVGGElement>(`#${id}`),
    hit = el?.querySelector('rect');
  if (!el || !hit) return;
  el.classList.add('press');
  el.setAttribute('data-tap', id);
  svg.style.touchAction = 'none';
  const { left, len } = reach(t);
  const shareAt = (e: PointerEvent) => {
    const box = hit.getBoundingClientRect(),
      units = ((e.clientX - box.left) / box.width) * t.w + t.x;
    return clamp01((units - left) / len);
  };
  const slider = hold<Slide, SlideEvent>(unslid, slid, (a, b) => {
    if (b.held !== -1 && b.held !== a.held) {
      el.setPointerCapture(b.held);
      el.classList.remove('settled');
      el.classList.add('held');
    }
    if (b.share !== null) placeSlider(svg, id, t, b.share);
    if (b.held === -1 && a.held !== -1) {
      el.classList.remove('held');
      reflow(el);
      el.classList.add('settled');
    }
  });
  own(el);
  el.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    trace('tap', `fired slide ${nameOf(el)}`);
    const share = shareAt(e);
    slider.send({ type: 'Press', id: e.pointerId, share });
    act.move(share);
  });
  el.addEventListener('pointermove', (e) => {
    if (e.pointerId !== slider.state.held) return;
    const share = shareAt(e);
    slider.send({ type: 'Move', id: e.pointerId, share });
    act.move(share);
  });
  const end = (e: PointerEvent) => {
    const { held, share } = slider.state;
    if (e.pointerId !== held || share === null) return;
    e.stopPropagation();
    slider.send({ type: 'Settle', id: held, kept: act.done(share) });
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
}
