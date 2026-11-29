import type { Status } from '../../play/status.ts';
import { clamp } from '../../math/scalar.ts';
import { MOTION } from '../base/tokens.ts';
import {
  INK,
  PAPER,
  WASH,
  figure,
  glyph,
  r2,
  slip,
  svgNode,
} from '../draw/ink.ts';
import { reflow } from '../base/page.ts';

export const VITALS = { w: 116, h: 60 } as const;

const BAR = { x: 11, w: 57 },
  ROWS = {
    shield: { cy: 20, h: 9, size: 15, ink: INK.blue, wash: WASH.azure },
    hull: { cy: 41, h: 14, size: 21, ink: INK.iron, wash: WASH.umber },
  },
  FIGURES = 74,
  PLUS = { x: 106, size: 13 },
  LOW = 0.25;

type Vitals = {
  shield: number;
  hull: number;
  shieldShare: number;
  hullShare: number;
  low: boolean;
  refilling: boolean;
  broken: boolean;
};

export function vitalsOf(s: Status): Vitals {
  const shield = Math.round(s.shield),
    hull = Math.round(s.hull),
    hullShare = s.hullMax > 0 ? clamp(hull / s.hullMax) : 0;
  return {
    shield,
    hull,
    shieldShare: s.shieldMax > 0 ? clamp(shield / s.shieldMax) : 0,
    hullShare,
    low: hull > 0 && hullShare <= LOW,
    refilling: s.refilling,
    broken: shield <= 0,
  };
}

type Row = keyof typeof ROWS;

function barFace(row: Row) {
  const { cy, h, size, ink, wash } = ROWS[row],
    top = r2(cy - h / 2),
    inner = BAR.w - 3;
  const sheen =
    row === 'shield'
      ? `<clipPath id="v-clip"><rect x="${BAR.x + 1.5}" y="${r2(top + 1.5)}" width="${inner}" height="${h - 3}"/></clipPath>` +
        `<g clip-path="url(#v-clip)"><rect class="sheen" x="${BAR.x + 1.5}" y="${r2(top + 1.5)}" width="${r2(inner * MOTION.vitals.shimmer.band)}" height="${h - 3}" fill="url(#v-sheen)"/></g>`
      : '';
  const crack =
    row === 'shield'
      ? `<path class="crack" d="M${BAR.x - 2} ${cy + 1}l9 -4l6 5l8 -6l7 6l9 -5l6 4l8 -5l9 5" fill="none" stroke="${INK.white}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" pathLength="1"/>`
      : '';
  return (
    `<g id="v-${row}" class="vbar">` +
    `<rect x="${BAR.x}" y="${top}" width="${BAR.w}" height="${h}" fill="${PAPER}" stroke="${INK.iron}" stroke-width=".9"/>` +
    `<rect x="${BAR.x + 1.5}" y="${r2(top + 1.5)}" width="${inner}" height="${h - 3}" fill="${INK.iron}" opacity=".16"/>` +
    `<rect class="lost" x="${BAR.x + 1.5}" y="${r2(top + 1.5)}" width="${inner}" height="${h - 3}" fill="${INK.white}"/>` +
    `<rect class="fill" x="${BAR.x + 1.5}" y="${r2(top + 1.5)}" width="${inner}" height="${h - 3}" fill="${wash}" opacity=".88"/>` +
    sheen +
    crack +
    `<g class="figure">${figure(FIGURES, cy, '', size, { anchor: 'start', fill: ink })}</g>` +
    '</g>'
  );
}

const DEFS =
  `<defs><linearGradient id="v-sheen" x1="0" x2="1" y1="0" y2="0">` +
  `<stop offset="0" stop-color="${INK.white}" stop-opacity="0"/>` +
  `<stop offset=".5" stop-color="${INK.white}" stop-opacity=".75"/>` +
  `<stop offset="1" stop-color="${INK.white}" stop-opacity="0"/>` +
  '</linearGradient></defs>';

interface Bar {
  readonly shown: number;
  readonly from: number;
  readonly to: number;
  readonly since: number;
  readonly share: number;
  readonly top: number;
  readonly until: number;
  readonly lost: number;
}

export interface Vitalled {
  readonly shield: Bar;
  readonly hull: Bar;
  readonly low: boolean;
  readonly refilling: boolean;
  readonly broken: boolean;
  readonly cracked: number;
}

const UNSET: Bar = {
  shown: NaN,
  from: 0,
  to: 0,
  since: 0,
  share: -1,
  top: 0,
  until: 0,
  lost: 0,
};

export const unvitalled: Vitalled = {
  shield: UNSET,
  hull: UNSET,
  low: false,
  refilling: false,
  broken: true,
  cracked: 0,
};

function barred(b: Bar, value: number, share: number, now: number): Bar {
  if (Number.isNaN(b.shown))
    return { ...b, shown: value, from: value, to: value, share };
  const moved =
    value !== b.to ? { ...b, from: b.shown, to: value, since: now } : b;
  if (share === b.share) return moved;
  if (share < b.share) {
    const { hold, ms } = MOTION.vitals.lost;
    return {
      ...moved,
      top: now < b.until ? Math.max(b.top, b.share) : b.share,
      until: now + hold + ms,
      share,
      lost: b.lost + 1,
    };
  }
  return { ...moved, share };
}

function rolled(b: Bar, now: number): Bar {
  if (b.shown === b.to) return b;
  const k = clamp((now - b.since) / MOTION.vitals.roll.ms),
    next = Math.round(b.from + (b.to - b.from) * (1 - (1 - k) ** 3));
  return next === b.shown ? b : { ...b, shown: next };
}

export function vitalled(v: Vitalled, s: Status, at: number): Vitalled {
  const now = vitalsOf(s),
    shield = rolled(barred(v.shield, now.shield, now.shieldShare, at), at),
    hull = rolled(barred(v.hull, now.hull, now.hullShare, at), at);
  const cracks =
    now.broken !== v.broken &&
    now.broken &&
    !Number.isNaN(shield.shown) &&
    !s.sunk;
  if (
    shield === v.shield &&
    hull === v.hull &&
    now.broken === v.broken &&
    now.low === v.low &&
    now.refilling === v.refilling
  )
    return v;
  return {
    shield,
    hull,
    low: now.low,
    refilling: now.refilling,
    broken: now.broken,
    cracked: v.cracked + (cracks ? 1 : 0),
  };
}

export function createVitals(face: HTMLElement) {
  const svg = svgNode(
    VITALS.w,
    VITALS.h,
    DEFS +
      `<g class="throb">${slip(1, 1, VITALS.w - 2, VITALS.h - 2)}` +
      `<path class="alarm" d="M3 3H${VITALS.w - 3}V${VITALS.h - 3}H3Z" fill="none" stroke="${INK.rubric}" stroke-width="2.2"/></g>` +
      barFace('shield') +
      barFace('hull') +
      `<g class="plus">${glyph('plus', PLUS.x, ROWS.shield.cy, PLUS.size)}</g>`
  );
  svg.classList.add('vitals');
  face.replaceChildren(svg);
  const part = (row: Row) => {
    const g = svg.querySelector<SVGGElement>(`#v-${row}`)!;
    return {
      g,
      fill: g.querySelector<SVGRectElement>('.fill')!,
      lost: g.querySelector<SVGRectElement>('.lost')!,
      text: g.querySelector<SVGTextElement>('text')!,
    };
  };
  const parts = { shield: part('shield'), hull: part('hull') };

  const scale = (el: SVGElement, share: number) => {
    el.style.transform = `scaleX(${share.toFixed(4)})`;
  };

  const bar = (row: Row, was: Bar, b: Bar) => {
    if (was === b) return;
    const p = parts[row];
    if (Number.isNaN(was.shown)) {
      p.text.textContent = String(b.shown);
      scale(p.fill, b.share);
      scale(p.lost, b.share);
      return;
    }
    if (b.share !== was.share) {
      if (b.lost !== was.lost) {
        const { hold, ms, ease } = MOTION.vitals.lost;
        p.fill.style.transition = 'none';
        scale(p.fill, b.share);
        p.lost.getAnimations().forEach((a) => a.cancel());
        scale(p.lost, b.share);
        p.lost.animate(
          [
            { transform: `scaleX(${b.top.toFixed(4)})`, opacity: 1 },
            {
              transform: `scaleX(${b.top.toFixed(4)})`,
              opacity: 1,
              offset: hold / (hold + ms),
            },
            { transform: `scaleX(${b.share.toFixed(4)})`, opacity: 0.6 },
          ],
          { duration: hold + ms, easing: ease }
        );
      } else {
        p.fill.style.transition = '';
        scale(p.fill, b.share);
        scale(p.lost, b.share);
      }
    }
    if (b.shown !== was.shown) p.text.textContent = String(b.shown);
  };

  const restart = (el: Element, name: string) => {
    el.classList.remove(name);
    reflow(el);
    el.classList.add(name);
  };

  return {
    el: svg,
    draw(was: Vitalled, v: Vitalled) {
      bar('shield', was.shield, v.shield);
      bar('hull', was.hull, v.hull);
      if (v.cracked !== was.cracked) restart(parts.shield.g, 'cracked');
      if (v.low !== was.low) {
        svg.classList.toggle('low', v.low);
        parts.hull.text.setAttribute('fill', v.low ? INK.rubric : INK.iron);
      }
      if (v.refilling !== was.refilling)
        svg.classList.toggle('refilling', v.refilling);
    },
  };
}
