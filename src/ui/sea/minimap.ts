import type { Sea } from '../../render/snapshot.ts';
import { R, along, dot, type Vec3 } from '../../math/sphere.ts';
import {
  head,
  ringOf,
  ringed,
  type Rings,
  strokeNext,
  strokeWay,
  wayHead,
  wayIn,
  type Storm,
} from '../globe/storm-rings.ts';
import type { Shores } from '../globe/coasts.ts';
import {
  laid,
  layAt,
  meters,
  newLay,
  place,
  type Lay,
  type LayOnto,
} from './disc.ts';
import { createGround, grounded, unground, type Ground } from './land-map.ts';
import { createHeld, heldOn, unheld, type Held } from './territory-map.ts';
import {
  BRASS,
  INK,
  PAPER,
  WASH,
  alpha,
  dyeOn,
  svgNode,
  shadowed,
} from '../draw/ink.ts';
import { viewport } from '../base/page.ts';

const SPAN = 408;
const RATE = 30;
const STORM = alpha(WASH.storm, 0.4),
  EDGE = INK.storm;
const RINGS = 8;

export interface Charted {
  readonly at: Vec3;
  readonly heading: Vec3;
  readonly gilt: boolean;
  readonly calm: Storm;
  readonly next: Storm | null;
  readonly sea: Sea | undefined;
  readonly own: number | null | undefined;
}

interface Drawn {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly heading: number;
  readonly gilt: boolean;
  readonly calm: number;
  readonly calmAt: number;
  readonly next: number;
  readonly seq: number;
}

export interface Minimap {
  readonly drawn: Drawn;
  readonly then: number;
  readonly shown: Charted | null;
  readonly lay: Lay;
  readonly fill: string;
  readonly territory: boolean;
  readonly held: Held;
  readonly ground: Ground;
  readonly rings: Rings;
}

export const unmapped = (then: number): Minimap => ({
  drawn: {
    x: NaN,
    y: NaN,
    z: NaN,
    heading: NaN,
    gilt: false,
    calm: NaN,
    calmAt: NaN,
    next: NaN,
    seq: NaN,
  },
  then,
  shown: null,
  lay: newLay(),
  fill: '',
  territory: false,
  held: unheld,
  ground: unground,
  rings: [],
});

const same = (a: number, b: number) => a === b || (a !== a && b !== b);

const drawable = (s: Storm | null | undefined) =>
  s && s.radius < R * Math.PI * 0.99 ? s : null;

export function mapped(
  m: Minimap,
  c: Charted,
  t: number,
  middle: number,
  k: number
): Minimap {
  const dt = (t - m.then) / 1000;
  if (dt < 1 / RATE - 0.002) return m;
  const lay = layAt(newLay(), c.at, middle, k);
  const bearing = (to: Vec3) =>
    (Math.atan2(dot(to, lay.right), dot(to, lay.ahead)) * 180) / Math.PI;
  const was = m.drawn,
    sea = c.sea;
  const drawn: Drawn = {
    x: Math.round(c.at[0] * 1e6),
    y: Math.round(c.at[1] * 1e6),
    z: Math.round(c.at[2] * 1e6),
    heading: Math.round(bearing(c.heading) * 10),
    gilt: c.gilt,
    calm: c.calm?.radius ?? NaN,
    calmAt: c.calm?.center[0] ?? NaN,
    next: c.next?.radius ?? NaN,
    seq: sea?.changes.at(-1)?.seq ?? NaN,
  };
  if (
    drawn.x === was.x &&
    drawn.y === was.y &&
    drawn.z === was.z &&
    drawn.heading === was.heading &&
    drawn.gilt === was.gilt &&
    same(drawn.calm, was.calm) &&
    same(drawn.calmAt, was.calmAt) &&
    same(drawn.next, was.next) &&
    same(drawn.seq, was.seq)
  )
    return m;
  const territory = !!sea && c.own != null;
  const storms = [drawable(c.calm), drawable(c.next)].filter(
    (x): x is Storm => x !== null
  );
  return {
    drawn,
    then: t,
    shown: c,
    lay,
    fill: c.gilt ? WASH.gold : dyeOn(sea, c.own),
    territory,
    held:
      sea && c.own != null
        ? heldOn(m.held, lay, sea, c.own + 1, dt, SPAN * 1.15)
        : m.held,
    ground: grounded(m.ground, lay),
    rings: ringed(m.rings, RINGS, storms),
  };
}

export function createMinimap(
  host: HTMLElement,
  size: number,
  { coasts, ground }: Shores
) {
  const r = size / 2,
    inner = r - 8;
  host.style.width = host.style.height = `${size}px`;
  const rim = svgNode(
    size,
    size,
    `${shadowed('circle', `cx="${r}" cy="${r}" r="${r}"`, `fill="${BRASS}"`)}` +
      `<circle cx="${r}" cy="${r}" r="${r - 4}" fill="none" stroke="${PAPER}" stroke-width="5" stroke-dasharray="2.2 2.2"/>` +
      `<circle cx="${r}" cy="${r}" r="${inner + 0.5}" fill="${WASH.sea}" stroke="${INK.iron}" stroke-width="1"/>`
  );
  rim.style.position = 'absolute';
  const canvas = document.createElement('canvas');
  const dpr = Math.min(viewport().dpr * viewport().k, 4);
  canvas.width = canvas.height = Math.round(inner * 2 * dpr);
  canvas.style.cssText = `position:absolute;left:${r - inner}px;top:${r - inner}px;width:${inner * 2}px;height:${inner * 2}px;border-radius:50%`;
  const over = svgNode(
    size,
    size,
    `<path transform="translate(${r} ${r})" d="M0 ${-r + 1}l-4.5 -0.5l4.5 9l4.5 -9z" fill="${WASH.vermilion}" stroke="${INK.iron}" stroke-width=".8"/>` +
      '<g></g>'
  );
  over.style.position = 'absolute';
  host.append(rim, canvas, over);
  const marker = over.lastElementChild!;
  const ctx = canvas.getContext('2d')!;
  const drawHeld = createHeld(SPAN * 1.15);
  const drawLand = createGround(ground.height, SPAN + 50, ground.top);
  const middle = canvas.width / 2,
    k = (inner * dpr) / SPAN;

  const draw = (was: Minimap, m: Minimap) => {
    const c = m.shown;
    if (m === was || !c) return;
    const l = m.lay,
      at = c.at;
    const lay: LayOnto = (o, e, n, w, h, s) => {
      const t = laid(l, o, e, n, w, h, s);
      ctx.setTransform(t[0], t[1], t[2], t[3], t[4], t[5]);
    };
    const trace = (ring: readonly Vec3[], closed: boolean) => {
      ctx.beginPath();
      for (let i = 0; i < ring.length; i++) {
        const p = place(l, ring[i]);
        if (i) ctx.lineTo(p[0], p[1]);
        else ctx.moveTo(p[0], p[1]);
      }
      if (closed) ctx.closePath();
    };
    marker.setAttribute(
      'transform',
      `translate(${r} ${r}) rotate(${(m.drawn.heading / 10).toFixed(1)})`
    );
    if (m.fill !== was.fill)
      marker.innerHTML = `<path d="${head(6)}" fill="${m.fill}" stroke="${INK.iron}" stroke-width="1.3" stroke-linejoin="round"/>`;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (m.territory) drawHeld(ctx, was.held, m.held, lay);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    drawLand(ctx, was.ground, m.ground, lay);
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const coast of coasts) {
      if (dot(coast.center, at) <= Math.cos((SPAN * 1.45 + coast.reach) / R))
        continue;
      trace(coast.ring, false);
      ctx.strokeStyle = WASH.shore;
      ctx.lineWidth = 1.1 * dpr;
      ctx.stroke();
    }
    const calm = drawable(c.calm);
    if (calm) {
      const ring = ringOf(m.rings, calm.center, calm.radius);
      trace(ring, true);
      const farOut = -dot(at, calm.center) < Math.cos(calm.radius / R);
      if (farOut) ctx.rect(canvas.width, 0, -canvas.width, canvas.height);
      ctx.fillStyle = STORM;
      ctx.fill('evenodd');
      trace(ring, true);
      ctx.strokeStyle = EDGE;
      ctx.lineWidth = 2 * dpr;
      ctx.stroke();
    }
    const next = drawable(c.next);
    if (next) {
      trace(ringOf(m.rings, next.center, next.radius), true);
      strokeNext(ctx, dpr);
    }
    const goal = next ?? calm,
      w = goal && wayIn(at, goal);
    if (!w) return;
    const ahead = meters(l, along(at, w.to, 1).p),
      len = Math.hypot(ahead[0], ahead[1]);
    const ux = ahead[0] / len,
      uy = -ahead[1] / len,
      edge = (inner - 4) * dpr;
    const reach = Math.min(w.gap * k, edge),
      from = 11 * dpr,
      a = 5.5 * dpr;
    if (reach <= from + a * 1.1) return;
    const x2 = middle + ux * reach,
      y2 = middle + uy * reach;
    ctx.beginPath();
    ctx.moveTo(middle + ux * from, middle + uy * from);
    ctx.lineTo(x2 - ux * a * 0.6, y2 - uy * a * 0.6);
    strokeWay(ctx, dpr);
    wayHead(ctx, { x: x2, y: y2, ux, uy }, dpr);
  };

  return { draw, middle, k };
}
