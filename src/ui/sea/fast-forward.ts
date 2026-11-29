import { clock } from '../base/time-text.ts';
import { MOTION } from '../base/tokens.ts';
import { DUSK, INK, alpha, figure, glyph, svgNode } from '../draw/ink.ts';
import { rise, sheet } from '../widgets/sheet.ts';
import { piece, screen, reflow } from '../base/page.ts';
import { hold, type Clocked } from '../base/hold.ts';

const SETTLING = { w: 300, h: 120, size: 40, glyph: 40 } as const;

export interface Settling {
  readonly second: number;
  readonly storm: number;
  readonly ships: number;
  readonly fewer: number;
  readonly spinning: boolean;
  readonly stamps: number;
  readonly shown: { readonly on: boolean } | null;
}

export type SettlingEvent =
  | { readonly type: 'Show'; readonly on: boolean }
  | { readonly type: 'Count'; readonly storm: number; readonly left: number }
  | { readonly type: 'Settled' };

export const unsettled: Settling = {
  second: -1,
  storm: 0,
  ships: -1,
  fewer: 0,
  spinning: false,
  stamps: 0,
  shown: null,
};

export function settling(s: Settling, e: SettlingEvent | Clocked): Settling {
  switch (e.type) {
    case 'Show':
      return { ...s, shown: { on: e.on }, spinning: s.spinning || e.on };
    case 'Count': {
      const second = Math.ceil(e.storm);
      if (second === s.second && e.left === s.ships) return s;
      return {
        ...s,
        second,
        storm: second === s.second ? s.storm : e.storm,
        ships: e.left,
        fewer: s.fewer + (e.left !== s.ships && s.ships > e.left ? 1 : 0),
      };
    }
    case 'Settled':
      return { ...s, spinning: false, stamps: s.stamps + 1 };
    default:
      return s;
  }
}

export interface SettlingCard {
  show(on: boolean): void;
  update(storm: number, left: number): void;
  settled(): void;
}

export function createSettling(): SettlingCard {
  const el = screen(true);
  const dim = document.createElement('div');
  dim.style.cssText =
    `position:absolute;inset:0;background:${alpha(DUSK, MOTION.settling.dim)};` +
    `opacity:0;transition:opacity ${MOTION.settling.dim * 1000}ms ease`;
  el.append(dim);
  const body = piece(el, 'center', false, true);
  body.style.top = '50%';
  body.style.translate = '-50% -50%';
  body.style.width = `${SETTLING.w}px`;
  body.style.height = `${SETTLING.h}px`;
  const { w, h, size } = SETTLING,
    cy = h / 2,
    a = w * 0.27,
    b = w * 0.73;
  const art = svgNode(
    w,
    h,
    sheet(0, 0, w, h, { seed: 47 }) +
      `<g id="s-storm" style="transform-box:fill-box;transform-origin:center">${glyph('storm', a - 40, cy, SETTLING.glyph, { ink: 'storm' })}</g>` +
      `<g id="s-time">${figure(a - 14, cy, '', size, { anchor: 'start', fill: INK.storm })}</g>` +
      `<path d="M${w / 2} 22V${h - 22}" stroke="${INK.iron}" stroke-width=".8" opacity=".5"/>` +
      glyph('ship', b - 34, cy, SETTLING.glyph - 4) +
      `<g id="s-afloat" class="tick">${figure(b - 6, cy, '', size, { anchor: 'start' })}</g>`
  );
  body.append(art);
  const time = art.querySelector('#s-time text'),
    afloat = art.querySelector('#s-afloat text'),
    count = art.querySelector<SVGGElement>('#s-afloat'),
    storm = art.querySelector<SVGGElement>('#s-storm');
  const draw = (was: Settling, s: Settling) => {
    if (s.shown !== was.shown && s.shown) {
      if (s.shown.on) {
        el.hidden = false;
        reflow(dim);
        dim.style.opacity = '1';
      } else dim.style.opacity = '0';
    }
    if (s.spinning !== was.spinning) {
      if (s.spinning)
        storm?.animate([{ rotate: '0deg' }, { rotate: '360deg' }], {
          duration: MOTION.settling.spin,
          iterations: Infinity,
        });
      else storm?.getAnimations().forEach((a) => a.cancel());
    }
    if (s.shown !== was.shown && s.shown) rise(body, s.shown.on);
    if (s.second !== was.second && time) time.textContent = clock(s.storm);
    if (s.ships !== was.ships && afloat) afloat.textContent = String(s.ships);
    if (s.fewer !== was.fewer)
      count?.animate(
        [
          { scale: '1' },
          { scale: String(MOTION.settling.tick), fill: INK.rubric },
          { scale: '1' },
        ],
        { duration: MOTION.settling.ms, easing: MOTION.settling.ease }
      );
    if (s.stamps !== was.stamps)
      count?.animate(
        [
          { scale: String(MOTION.stamp.from), opacity: 0.4 },
          { scale: '1', opacity: 1 },
        ],
        { duration: MOTION.stamp.ms, easing: MOTION.stamp.ease }
      );
  };
  const held = hold<Settling, SettlingEvent>(unsettled, settling, draw);
  return {
    show: (on) => held.send({ type: 'Show', on }),
    update: (storm, left) => held.send({ type: 'Count', storm, left }),
    settled: () => held.send({ type: 'Settled' }),
  };
}
