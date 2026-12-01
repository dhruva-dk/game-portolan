import { screenPx } from '../base/style.ts';
import { FIGURES, INK, LIGHT, svgNode } from '../draw/ink.ts';

const MARK = {
  cross: 0.28,
  kill: 0.8,
  break: 0.6,
  figure: 0.9,
  lastFigure: 1.4,
} as const;
const FIGURE = {
  small: 15,
  large: 40,
  sizes: [15, 19, 25],
  last: 1.6,
} as const;
const MERGE = 0.35,
  MOST = 12;
const TICK = 13,
  WIDE = 3.5,
  GAP = 8,
  POP = 1.55;
export const RING = {
  radius: 66,
  sectors: 8,
  gap: 0.16,
  rest: 0.16,
  lit: [0.45, 1],
  held: 2,
} as const;
const AZURE = LIGHT.azure,
  GOLD = LIGHT.gold;

const figureSize = (points: number, last: boolean) =>
  (points < FIGURE.small
    ? FIGURE.sizes[0]
    : points < FIGURE.large
      ? FIGURE.sizes[1]
      : FIGURE.sizes[2]) * (last ? FIGURE.last : 1);

export function sectorOf(bearing: number) {
  const n = RING.sectors,
    s = Math.floor((bearing / (2 * Math.PI)) * n + 0.5 + 1e-9);
  return ((s % n) + n) % n;
}

export function glow(weight: number) {
  const w = Math.min(1, Math.max(0, weight)),
    top = RING.lit[0] + (RING.lit[1] - RING.lit[0]) * w;
  return {
    frames: [
      { opacity: top },
      { opacity: top, offset: 0.12 },
      { opacity: top * 0.6, offset: 0.5 },
      { opacity: 0 },
    ],
    ms: RING.held * 1000,
  };
}

const sectorArc = (i: number, c: number, r: number) => {
  const step = (2 * Math.PI) / RING.sectors,
    a = i * step - step / 2 + RING.gap / 2,
    b = a + step - RING.gap,
    at = (t: number) =>
      `${(c + Math.sin(t) * r).toFixed(2)} ${(c - Math.cos(t) * r).toFixed(2)}`;
  return `M${at(a)}A${r} ${r} 0 0 1 ${at(b)}`;
};

export type Kind = 'hit' | 'shield' | 'break' | 'kill';

interface Figure {
  readonly id: number;
  readonly ship: number;
  readonly total: number;
  readonly last: number;
  readonly kill: boolean;
}

export interface Hitting {
  readonly figures: readonly Figure[];
  readonly next: number;
  readonly showing: boolean;
  readonly cleared: number;
}

export const unhit: Hitting = {
  figures: [],
  next: 1,
  showing: true,
  cleared: 0,
};

export type Hit =
  | {
      readonly kind: 'cross';
      readonly mark: Kind;
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly kind: 'figure';
      readonly id: number;
      readonly replaces: number | null;
      readonly ship: number;
      readonly total: number;
      readonly last: boolean;
      readonly shield: boolean;
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly kind: 'struck';
      readonly sector: number;
      readonly weight: number;
    };

export function figured(
  h: Hitting,
  ship: number,
  points: number,
  shield: boolean,
  kill: boolean,
  x: number,
  y: number,
  at: number
): { hitting: Hitting; hit: Hit | null } {
  const t = at / 1000,
    same = h.figures.find((f) => f.ship === ship && t - f.last < MERGE);
  const total = Math.round((same?.total ?? 0) + points);
  if (total <= 0) return { hitting: h, hit: null };
  const last = kill || !!same?.kill,
    id = h.next;
  return {
    hitting: {
      ...h,
      next: id + 1,
      figures: [
        ...h.figures
          .filter((f) => f !== same && t - f.last < MERGE)
          .slice(-(MOST - 1)),
        { id, ship, total, last: t, kill: last },
      ],
    },
    hit: {
      kind: 'figure',
      id,
      replaces: same?.id ?? null,
      ship,
      total,
      last,
      shield,
      x,
      y,
    },
  };
}

export const struckOn = (bearing: number, weight: number): Hit => ({
  kind: 'struck',
  sector: sectorOf(bearing),
  weight,
});

export function hitsShown(h: Hitting, on: boolean): Hitting {
  const cleared =
    !on && (h.showing || h.figures.length > 0)
      ? { ...h, figures: [], cleared: h.cleared + 1 }
      : h;
  return cleared.showing === on ? cleared : { ...cleared, showing: on };
}

const figureKey = (id: number) => `figure ${id}`;

export function createHits(parent: HTMLElement) {
  const layer = document.createElement('div');
  layer.style.cssText =
    'position:absolute;inset:0;pointer-events:none;overflow:hidden';
  parent.prepend(layer);

  const c = RING.radius + 10,
    rests: string[] = [],
    lights: string[] = [];
  for (let i = 0; i < RING.sectors; i++) {
    const d = sectorArc(i, c, RING.radius);
    rests.push(d);
    lights.push(
      `<g opacity="0">` +
        `<path d="${d}" stroke="${INK.rubric}" stroke-width="12" opacity=".4"/>` +
        `<path d="${d}" stroke="${INK.iron}" stroke-width="6" opacity=".45"/>` +
        `<path d="${d}" stroke="${INK.rubric}" stroke-width="3.6"/></g>`
    );
  }
  const ring = svgNode(
    2 * c,
    2 * c,
    `<g fill="none" stroke-linecap="round"><path d="${rests.join('')}" stroke="${INK.white}" stroke-width="1.4" opacity="${RING.rest}"/>${lights.join('')}</g>`
  );
  const ringAt = document.createElement('div');
  ringAt.className = 'mark';
  ringAt.style.cssText = 'left:50%;top:50%';
  ringAt.append(ring);
  parent.prepend(ringAt);
  const lit = Array.from(ring.querySelectorAll<SVGGElement>('g > g'));

  const placed = (x: number, y: number, el: HTMLElement | SVGSVGElement) => {
    const at = document.createElement('div');
    at.className = 'mark';
    at.style.left = screenPx(+x.toFixed(1));
    at.style.top = screenPx(+y.toFixed(1));
    at.append(el);
    layer.appendChild(at);
    return at;
  };

  function cross(kind: Kind, x: number, y: number) {
    const s = 72,
      c = s / 2,
      kill = kind === 'kill';
    const ink = kind === 'hit' ? INK.white : kill ? GOLD : AZURE,
      len = kill ? TICK * 1.4 : TICK,
      gap = kind === 'break' ? GAP + 6 : GAP;
    const path = [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ]
      .map(([dx, dy]) => {
        if (kind === 'shield' || kind === 'break') {
          const ox = c + dx * (gap + 4),
            oy = c + dy * (gap + 4);
          return `M${ox} ${oy - dy * len * 0.7}L${ox} ${oy}L${ox - dx * len * 0.7} ${oy}`;
        }
        return `M${c + dx * gap * 0.7} ${c + dy * gap * 0.7}L${c + dx * (gap + len) * 0.7} ${c + dy * (gap + len) * 0.7}`;
      })
      .join('');
    const spokes =
      kind === 'break'
        ? Array.from({ length: 10 }, (_, i) => {
            const a = (i / 10) * Math.PI * 2 + 0.3,
              r = gap + len;
            return `<path d="M${c + Math.cos(a) * r} ${c + Math.sin(a) * r}l${Math.cos(a) * 5} ${Math.sin(a) * 5}" stroke="${AZURE}" stroke-width="2" stroke-linecap="round"/>`;
          }).join('')
        : '';
    const body =
      `<path d="${path}" fill="none" stroke="${INK.iron}" stroke-width="${WIDE + 2.4}" stroke-linecap="round" opacity=".55"/>` +
      `<path d="${path}" fill="none" stroke="${ink}" stroke-width="${WIDE}" stroke-linecap="round"/>` +
      (kill
        ? `<circle cx="${c}" cy="${c}" r="${gap + len}" fill="none" stroke="${GOLD}" stroke-width="2" opacity=".8"/>`
        : '') +
      spokes;
    const drawnMark = svgNode(s, s, body),
      life =
        (kill ? MARK.kill : kind === 'break' ? MARK.break : MARK.cross) * 1000;
    const el = placed(x, y, drawnMark);
    drawnMark.animate(
      kill
        ? [
            { transform: 'scale(1.6) rotate(0deg)', opacity: 1 },
            { transform: 'scale(1) rotate(45deg)', opacity: 1, offset: 0.3 },
            { transform: 'scale(1) rotate(45deg)', opacity: 0 },
          ]
        : [
            { transform: `scale(${POP})`, opacity: 1 },
            { transform: 'scale(1)', opacity: 1, offset: 0.35 },
            {
              transform: kind === 'break' ? 'scale(1.5)' : 'scale(1)',
              opacity: 0,
            },
          ],
      { duration: life, easing: 'cubic-bezier(.2,.8,.3,1)' }
    ).onfinish = () => el.remove();
  }

  function figure(f: Extract<Hit, { kind: 'figure' }>) {
    if (f.replaces !== null) {
      const key = figureKey(f.replaces);
      Array.from(layer.children)
        .find((at) =>
          at.firstElementChild?.getAnimations().some((a) => a.id === key)
        )
        ?.remove();
    }
    const size = figureSize(f.total, f.last),
      fill = f.last ? GOLD : f.shield ? AZURE : INK.rubric;
    const text = document.createElement('div');
    text.textContent = String(f.total);
    text.style.cssText =
      `font:italic 700 ${size.toFixed(0)}px ${FIGURES};color:${fill};` +
      `-webkit-text-stroke:${(size / 9).toFixed(1)}px ${INK.iron};paint-order:stroke;white-space:nowrap`;
    const el = placed(f.x, f.y, text);
    const drift = (f.ship % 2 ? 1 : -1) * 10;
    text.animate(
      [
        { transform: 'translateY(0) scale(1.35)', opacity: 1 },
        { transform: 'translateY(-40%) scale(1)', opacity: 1, offset: 0.25 },
        { transform: `translate(${drift}px,-210%) scale(.9)`, opacity: 0 },
      ],
      {
        duration: MARK.figure * 1000 * (f.last ? MARK.lastFigure : 1),
        easing: 'ease-out',
        id: figureKey(f.id),
      }
    ).onfinish = () => el.remove();
  }

  function struck(sector: number, weight: number) {
    const { frames, ms } = glow(weight);
    lit[sector].getAnimations().forEach((a) => a.cancel());
    lit[sector].animate(frames, { duration: ms, easing: 'linear' });
  }

  return {
    hit(h: Hit) {
      if (h.kind === 'cross') cross(h.mark, h.x, h.y);
      else if (h.kind === 'figure') figure(h);
      else struck(h.sector, h.weight);
    },
    draw(was: Hitting, h: Hitting) {
      if (h.cleared !== was.cleared) {
        layer.replaceChildren();
        for (const g of lit) g.getAnimations().forEach((a) => a.cancel());
      }
      if (h.showing !== was.showing)
        ringAt.style.display = h.showing ? '' : 'none';
    },
  };
}
