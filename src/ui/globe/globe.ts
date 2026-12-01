import { screenPx } from '../base/style.ts';
import type { Status } from '../../play/status.ts';
import { lookingAt, type Eye, type StormDraw } from '../../render/snapshot.ts';
import { clamp, smoother } from '../../math/scalar.ts';
import { rotate } from '../../math/turn.ts';
import {
  R,
  add,
  along,
  arc,
  cross,
  dot,
  length,
  normalize,
  scale,
  type Vec3,
} from '../../math/sphere.ts';
import {
  head,
  ringOf,
  ringed,
  type Rings,
  type Storm,
  strokeNext,
  strokeWay,
  traceWay,
  wayHead,
  wayIn,
} from './storm-rings.ts';
import type { Coast } from './coasts.ts';
import { project, type Seen, type Sight } from './sight.ts';
import { GLYPHS, stormMark } from '../draw/glyphs.ts';
import { clock } from '../base/time-text.ts';
import {
  CUT,
  INK,
  PAPER,
  SHADOW,
  alpha,
  figure,
  glyph,
  roughCircle,
  roughRect,
  slip,
  svg,
  svgNode,
  uid,
  shadowed,
} from '../draw/ink.ts';
import { rhumbs } from '../draw/marks.ts';
import { dragged, onTap, eventTime } from '../base/touch.ts';
import { hold, type Clocked } from '../base/hold.ts';
import {
  insets,
  onResize,
  screen,
  viewport,
  type Insets,
} from '../base/page.ts';

export type GlobeState = Pick<
  Status,
  'at' | 'heading' | 'afloat' | 'storm' | 'closing' | 'eye' | 'next'
>;

const PANEL = 0.8,
  SIDE = 112,
  WINDOW = 0.37,
  CLOSE = 50;
const MARK = 10;
const WAY_STEP = 12;
const FARTHEST = 3.2,
  NEAREST = 1 + 380 / R;
const FLY = 12,
  DRAG = 2.5;
const MOST_LAT = 1.3;
const ROOM = { margin: 8, slack: 1.03 } as const;
const HAND = {
  level: 0.2,
  least: 0.004,
  blend: 0.5,
  pinch: 8,
  still: 80,
  wheel: 0.002,
} as const;
const TURN = { ahead: 60, from: 0.1, span: 0.75 } as const;
const STORM_WARNS = 30;
const latitude = (lat: number) => clamp(lat, -MOST_LAT, MOST_LAT);
const reach = (d: number) => clamp(d, NEAREST, FARTHEST);
const INKS = {
  swirl: alpha(INK.white, 0.5),
  swirlLine: alpha(INK.iron, 0.55),
  halo: alpha(INK.white, 0.75),
} as const;
const DEGREES = 180 / Math.PI;

const SWIRLS: Vec3[] = Array.from({ length: 60 }, (_, i) => {
  const n = 60,
    y = 1 - (2 * (i + 0.5)) / n,
    r = Math.sqrt(1 - y * y),
    a = i * Math.PI * (3 - Math.sqrt(5));
  return [r * Math.cos(a), y, r * Math.sin(a)];
});
export const SWIRL = (() => {
  const path = new Path2D();
  for (const p of GLYPHS.storm) {
    const turn = Number(/rotate\((\d+)/.exec(p.tr ?? '')?.[1] ?? 0);
    path.addPath(
      new Path2D(p.d),
      new DOMMatrix().translate(12, 12).rotate(turn).translate(-12, -12)
    );
  }
  return path;
})();

export interface Spin {
  readonly lat: number;
  readonly lon: number;
  readonly vLat: number;
  readonly vLon: number;
}

const under = (t: Spin): Vec3 => [
  Math.cos(t.lat) * Math.cos(t.lon),
  Math.sin(t.lat),
  -Math.cos(t.lat) * Math.sin(t.lon),
];

interface Layout {
  w: number;
  h: number;
  k: number;
  x: number;
  y: number;
  r: number;
  f: number;
  fov: number;
  panel: { x: number; y: number; w: number; h: number };
}

function layoutFor(w: number, h: number, k: number, safe: Insets): Layout {
  const roomH = h - 2 * Math.max(safe.top, safe.bottom) - ROOM.margin,
    roomW = w - 2 * Math.max(safe.left, safe.right) - ROOM.margin;
  const ph = Math.min(h * PANEL, roomH, roomW - 2 * SIDE * k),
    pw = Math.min(ph + 2 * SIDE * k, roomW);
  const r = ph * WINDOW,
    f = (r * Math.sqrt(FARTHEST * FARTHEST - 1)) / ROOM.slack;
  return {
    w,
    h,
    k,
    x: w / 2,
    y: h / 2,
    r,
    f,
    fov: 2 * Math.atan(h / 2 / f) * DEGREES,
    panel: { x: (w - pw) / 2, y: (h - ph) / 2, w: pw, h: ph },
  };
}

function eyeFor(t: Spin, d: number, l: Layout): Sight {
  const c = under(t),
    fwd = scale(c, -1);
  const right = normalize(cross(fwd, [0, 1, 0]));
  return {
    at: scale(c, d * R),
    c,
    right,
    up: cross(right, fwd),
    f: l.f,
    cx: l.x,
    cy: l.y,
    d,
  };
}

export const focal = (radius: number) =>
  (radius * Math.sqrt(FARTHEST * FARTHEST - 1)) / ROOM.slack;

export const seenRadius = (sight: Sight) =>
  sight.f / Math.sqrt(sight.d * sight.d - 1);

export function sightOf(
  orbit: Orbit,
  f: number,
  cx: number,
  cy: number
): Sight {
  const c = under(orbit.spin),
    fwd = scale(c, -1);
  const right = normalize(cross(fwd, [0, 1, 0]));
  return {
    at: scale(c, orbit.d * R),
    c,
    right,
    up: cross(right, fwd),
    f,
    cx,
    cy,
    d: orbit.d,
  };
}

export function spaceEye(
  sight: Sight,
  h: number,
  center: readonly [number, number]
): Eye {
  return {
    kind: 'space',
    position: sight.at,
    orientation: lookingAt(sight.at, [0, 0, 0], sight.up),
    fov: 2 * Math.atan(h / 2 / sight.f) * DEGREES,
    center,
  };
}

const AIR = 200;

export function flight(from: Eye, to: Eye, s: number): Eye {
  const r0 = Math.log(length(from.position)),
    r1 = Math.log(length(to.position)),
    r = r0 + (r1 - r0) * s;
  const position = scale(
    arc(normalize(from.position), normalize(to.position), s),
    Math.exp(r)
  );
  const ahead = rotate([0, 0, -1], from.orientation),
    target0 = add(from.position, ahead, TURN.ahead),
    look = smoother(clamp((s - TURN.from) / TURN.span)),
    target = scale(target0, 1 - look);
  const up = normalize(
    add(
      scale(normalize(from.position), 1 - look),
      rotate([0, 1, 0], to.orientation),
      look
    )
  );
  const c0 = from.center ?? [0, 0],
    c1 = to.center ?? [0, 0],
    k0 = from.size ?? 1,
    k1 = to.size ?? 1;
  return {
    kind: Math.exp(r) - R > AIR ? 'space' : 'air',
    position,
    orientation: lookingAt(position, target, up),
    fov: from.fov + (to.fov - from.fov) * s,
    center: [c0[0] + (c1[0] - c0[0]) * s, c0[1] + (c1[1] - c0[1]) * s],
    size: k0 + (k1 - k0) * s,
  };
}

export interface Orbit {
  readonly spin: Spin;
  readonly d: number;
  readonly held: boolean;
  aim(at: Vec3): void;
  reset(at: Vec3): void;
  clear(): void;
  step(dt: number): void;
}

export type Finger = {
  readonly x: number;
  readonly y: number;
  readonly t: number;
};

export type Orbiting = {
  readonly spin: Spin;
  readonly want: number;
  readonly d: number;
  readonly fingers: ReadonlyMap<number, Finger>;
  readonly tap: {
    readonly id: number;
    readonly x: number;
    readonly y: number;
  } | null;
  readonly tapped: { readonly x: number; readonly y: number } | null;
};

export type OrbitEvent =
  | { type: 'Down'; id: number; x: number; y: number; t: number }
  | { type: 'Move'; id: number; x: number; y: number; t: number; f: number }
  | { type: 'Lift'; id: number; t: number; up: boolean }
  | { type: 'Wheel'; dy: number }
  | { type: 'Aim'; at: Vec3 }
  | { type: 'Reset'; at: Vec3 }
  | { type: 'Clear' }
  | { type: 'Step'; dt: number };

export const unorbited = (): Orbiting => ({
  spin: { lat: 0, lon: 0, vLat: 0, vLon: 0 },
  want: FARTHEST,
  d: FARTHEST,
  fingers: new Map(),
  tap: null,
  tapped: null,
});

function carried(s: Orbiting, f: number, dx: number, dy: number) {
  const rp = f / (s.d - 1),
    lon = -dx / (rp * Math.max(HAND.level, Math.cos(s.spin.lat))),
    lat = dy / rp;
  return {
    spin: { ...s.spin, lon: s.spin.lon + lon, lat: latitude(s.spin.lat + lat) },
    lon,
    lat,
  };
}

function aimed(at: Vec3): Spin {
  const u = normalize(at);
  return {
    lat: latitude(Math.asin(u[1])),
    lon: Math.atan2(-u[2], u[0]),
    vLat: 0,
    vLon: 0,
  };
}

function moved(
  s: Orbiting,
  e: Extract<OrbitEvent, { type: 'Move' }>
): Orbiting {
  const f = s.fingers.get(e.id);
  if (!f) return s;
  const tap = s.tap && dragged(s.tap.x, s.tap.y, e.x, e.y) ? null : s.tap;
  const fingers = new Map(s.fingers).set(e.id, { x: e.x, y: e.y, t: e.t });
  if (s.fingers.size === 1 && !tap) {
    const c = carried(s, e.f, e.x - f.x, e.y - f.y),
      dt = Math.max(HAND.least, (e.t - f.t) / 1000);
    const spin = {
      ...c.spin,
      vLon: c.spin.vLon * (1 - HAND.blend) + (c.lon / dt) * HAND.blend,
      vLat: c.spin.vLat * (1 - HAND.blend) + (c.lat / dt) * HAND.blend,
    };
    return { ...s, tap, fingers, spin };
  }
  if (s.fingers.size === 2) {
    const other = [...s.fingers].reduce((o, [k, q]) => (k !== e.id ? q : o), f);
    const d0 = Math.hypot(f.x - other.x, f.y - other.y),
      d1 = Math.hypot(e.x - other.x, e.y - other.y);
    const want =
      d0 > HAND.pinch && d1 > HAND.pinch
        ? reach(1 + ((s.want - 1) * d0) / d1)
        : s.want;
    const c = carried(s, e.f, (e.x - f.x) / 2, (e.y - f.y) / 2);
    return { ...s, tap, fingers, want, spin: c.spin };
  }
  return { ...s, tap, fingers };
}

function stepped(s: Orbiting, dt: number): Orbiting {
  const free = s.fingers.size === 0,
    { spin } = s;
  if (s.d === s.want && (!free || (spin.vLon === 0 && spin.vLat === 0)))
    return s;
  const k = Math.exp(-DRAG * dt);
  return {
    ...s,
    spin:
      free && (spin.vLon !== 0 || spin.vLat !== 0)
        ? {
            lon: spin.lon + spin.vLon * dt,
            lat: latitude(spin.lat + spin.vLat * dt),
            vLon: spin.vLon * k,
            vLat: spin.vLat * k,
          }
        : spin,
    d: s.d + (s.want - s.d) * (1 - Math.exp(-FLY * dt)),
  };
}

export function orbited(s: Orbiting, e: OrbitEvent | Clocked): Orbiting {
  switch (e.type) {
    case 'Down': {
      const fingers = new Map(s.fingers).set(e.id, { x: e.x, y: e.y, t: e.t });
      return {
        ...s,
        fingers,
        tap: fingers.size === 1 ? { id: e.id, x: e.x, y: e.y } : null,
        spin: { ...s.spin, vLat: 0, vLon: 0 },
      };
    }
    case 'Move':
      return moved(s, e);
    case 'Lift': {
      const f = s.fingers.get(e.id);
      if (!f) return s;
      const fingers = new Map(s.fingers);
      fingers.delete(e.id);
      const stop = e.t - f.t > HAND.still || fingers.size > 0;
      const tapped =
        s.tap && s.tap.id === e.id && e.up
          ? { x: s.tap.x, y: s.tap.y }
          : s.tapped;
      return {
        ...s,
        fingers,
        tap: null,
        tapped,
        spin: stop ? { ...s.spin, vLat: 0, vLon: 0 } : s.spin,
      };
    }
    case 'Wheel':
      return {
        ...s,
        want: reach(1 + (s.want - 1) * Math.exp(e.dy * HAND.wheel)),
      };
    case 'Aim':
      return { ...s, spin: aimed(e.at) };
    case 'Reset':
      return { ...s, spin: aimed(e.at), want: FARTHEST, d: FARTHEST };
    case 'Clear':
      return s.fingers.size === 0 && s.tap === null
        ? s
        : { ...s, fingers: new Map(), tap: null };
    case 'Step':
      return stepped(s, e.dt);
    default:
      return s;
  }
}

export function createOrbit(
  root: HTMLElement,
  o: { f(): number; tap?(x: number, y: number): void }
): Orbit {
  const held = hold<Orbiting, OrbitEvent>(unorbited(), orbited, (a, b) => {
    if (b.tapped !== a.tapped && b.tapped !== null)
      o.tap?.(b.tapped.x, b.tapped.y);
  });

  root.addEventListener('pointerdown', (e) => {
    root.setPointerCapture(e.pointerId);
    held.send({
      type: 'Down',
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      t: eventTime(e),
    });
  });
  root.addEventListener('pointermove', (e) =>
    held.send({
      type: 'Move',
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      t: eventTime(e),
      f: o.f(),
    })
  );
  const lift = (e: PointerEvent) =>
    held.send({
      type: 'Lift',
      id: e.pointerId,
      t: eventTime(e),
      up: e.type === 'pointerup',
    });
  root.addEventListener('pointerup', lift);
  root.addEventListener('pointercancel', lift);
  root.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      held.send({ type: 'Wheel', dy: e.deltaY });
    },
    { passive: false }
  );

  return {
    get spin() {
      return held.state.spin;
    },
    get d() {
      return held.state.d;
    },
    get held() {
      return held.state.fingers.size > 0;
    },
    aim: (at) => held.send({ type: 'Aim', at }),
    reset: (at) => held.send({ type: 'Reset', at }),
    clear: () => held.send({ type: 'Clear' }),
    step: (dt) => held.send({ type: 'Step', dt }),
  };
}

export interface Globe {
  show(s: GlobeState): void;
  readonly waiting: boolean;
  hold(picture: HTMLCanvasElement): void;
  close(): void;
  update(s: GlobeState): void;
  step(dt: number, cap: StormDraw): Eye | null;
}

export type Globing = {
  readonly shown: GlobeState | null;
  readonly picture: HTMLCanvasElement | null;
  readonly layout: Layout;
  readonly rings: Rings;
};

export type GlobeEvent =
  | { type: 'Show'; shown: GlobeState; layout: Layout }
  | { type: 'Laid'; layout: Layout }
  | { type: 'Held'; picture: HTMLCanvasElement }
  | { type: 'Update'; shown: GlobeState }
  | { type: 'Close' }
  | { type: 'Inked'; storms: readonly Storm[] };

const RINGS_KEPT = 4;

export const unglobed = (): Globing => ({
  shown: null,
  picture: null,
  layout: layoutFor(1, 1, 1, { top: 0, right: 0, bottom: 0, left: 0 }),
  rings: [],
});

export function globed(s: Globing, e: GlobeEvent | Clocked): Globing {
  switch (e.type) {
    case 'Show':
      return { ...s, shown: e.shown, picture: null, layout: e.layout };
    case 'Laid':
      return s.shown === null ? s : { ...s, layout: e.layout };
    case 'Held':
      return s.shown === null || s.picture !== null
        ? s
        : { ...s, picture: e.picture };
    case 'Update':
      return s.shown === null ? s : { ...s, shown: e.shown };
    case 'Close':
      return s.shown === null && s.picture === null
        ? s
        : { ...s, shown: null, picture: null };
    case 'Inked': {
      const rings = ringed(s.rings, RINGS_KEPT, e.storms);
      return rings === s.rings ? s : { ...s, rings };
    }
    default:
      return s;
  }
}

export const inked = (cap: StormDraw, s: GlobeState): readonly Storm[] => [
  ...(cap.radius < Math.PI - 0.01
    ? [{ center: cap.center, radius: cap.radius * R }]
    : []),
  ...(s.next && s.next.radius < R * Math.PI * 0.99 ? [s.next] : []),
];

const readKey = (s: GlobeState | null) =>
  s === null ? '' : `${s.afloat} ${clock(s.storm)} ${s.closing}`;

export function createGlobe(
  coasts: readonly Coast[],
  o: { closed(): void }
): Globe {
  const root = screen(true);
  root.style.zIndex = '2';
  root.style.touchAction = 'none';
  const layer = (css: string) => {
    const el = document.createElement('div');
    el.style.cssText = `position:absolute;${css}`;
    root.appendChild(el);
    return el;
  };

  const backdrop = document.createElement('canvas');
  backdrop.style.cssText = 'position:absolute;left:0;top:0';
  root.appendChild(backdrop);
  const dim = backdrop.getContext('2d')!;
  const kept = document.createElement('canvas');
  const sheet = layer('inset:0');
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:absolute;left:0;top:0';
  root.appendChild(canvas);
  const ctx = canvas.getContext('2d')!;
  const mark = layer(`left:-${MARK}px;top:-${MARK}px`);
  mark.innerHTML = svg(
    MARK * 2,
    MARK * 2,
    `<path transform="translate(${MARK} ${MARK})" d="${head(6)}" fill="${INK.white}" stroke="${INK.iron}" stroke-width="1.3" stroke-linejoin="round"/>`
  );
  const afloat = layer(''),
    storm = layer('');
  afloat.className = storm.className = 'mark';
  const shut = layer('');
  shut.className = 'mark press';
  shut.dataset.close = '';
  const c = CLOSE / 2,
    a = CLOSE * 0.17,
    saltire = `M${c - a} ${c - a}L${c + a} ${c + a}M${c + a} ${c - a}L${c - a} ${c + a}`;
  shut.innerHTML = svg(
    CLOSE,
    CLOSE,
    `${shadowed('path', `d="${roughCircle(c, c, c - 4, 11, 0.8)}"`, `fill="url(#pg)" stroke="${INK.iron}" stroke-width="1.6"`)}` +
      `<circle cx="${c}" cy="${c}" r="${c - 8}" fill="none" stroke="${INK.iron}" stroke-width=".6"/>` +
      `<path d="${saltire}" stroke="${INK.iron}" stroke-width="3.4" stroke-linecap="round"/>` +
      `<path d="${saltire}" stroke="${CUT}" stroke-width=".8" stroke-linecap="round"/>`
  );
  onTap(shut, () => o.closed());

  const seen: Seen = { x: 0, y: 0, facing: 0 };
  const ahead: Seen = { x: 0, y: 0, facing: 0 };
  const measured = () =>
    layoutFor(viewport().w, viewport().h, viewport().k, insets());

  function lay(L: Layout, pictured: boolean) {
    const { w, h, k } = L,
      x = L.x / k,
      y = L.y / k,
      r = L.r / k,
      band = 9,
      clip = uid('globe');
    const p = {
      x: L.panel.x / k,
      y: L.panel.y / k,
      w: L.panel.w / k,
      h: L.panel.h / k,
    };
    let ticks = '';
    for (let i = 0; i < 72; i++) {
      const a = (i * Math.PI) / 36,
        l = i % 6 ? band * 0.45 : band * 0.9,
        c = Math.cos(a),
        s = Math.sin(a);
      ticks += `M${x + c * (r + 1)} ${y + s * (r + 1)}L${x + c * (r + 1 + l)} ${y + s * (r + 1 + l)}`;
    }
    const hole = `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`,
      edge = roughRect(p.x, p.y, p.w, p.h, 23);
    const drawn = svgNode(
      w / k,
      h / k,
      `<defs><clipPath id="${clip}"><path clip-rule="evenodd" d="${edge}${hole}"/></clipPath></defs>` +
        shadowed(
          'path',
          `fill-rule="evenodd" d="${edge}${hole}"`,
          `fill="url(#pg)" stroke="${INK.iron}" stroke-width="1.2"`
        ) +
        `<g clip-path="url(#${clip})">${rhumbs(x, y, p.w, 0.22)}` +
        `<rect x="${p.x + 8}" y="${p.y + 8}" width="${p.w - 16}" height="${p.h - 16}" fill="none" stroke="${INK.iron}" stroke-width="1.2"/>` +
        `<rect x="${p.x + 12}" y="${p.y + 12}" width="${p.w - 24}" height="${p.h - 24}" fill="none" stroke="${INK.iron}" stroke-width=".5"/>` +
        `<circle cx="${x}" cy="${y}" r="${r + band + 6}" fill="none" stroke="${INK.iron}" stroke-opacity=".12" stroke-width="10"/>` +
        `<circle cx="${x}" cy="${y}" r="${r + band / 2}" fill="${PAPER}" fill-opacity="0" stroke="${PAPER}" stroke-width="${band}"/>` +
        `<path d="${ticks}" stroke="${INK.iron}" stroke-width=".8"/>` +
        `<circle cx="${x}" cy="${y}" r="${r + 0.5}" fill="none" stroke="${INK.iron}" stroke-width="2"/>` +
        `<path d="${roughCircle(x, y, r + band + 1, 7, 0.5)}" fill="none" stroke="${INK.iron}" stroke-width="1"/></g>`
    );
    drawn.setAttribute('width', `${w}`);
    drawn.setAttribute('height', `${h}`);
    sheet.replaceChildren(drawn);
    const side = ((p.w / 2 + r + band) / 2) * k;
    afloat.style.left = screenPx(L.x - side);
    storm.style.left = screenPx(L.x + side);
    afloat.style.top = storm.style.top = screenPx(L.y);
    shut.style.left = screenPx(L.panel.x + L.panel.w - CLOSE * 0.22 * k);
    shut.style.top = screenPx(L.panel.y + CLOSE * 0.22 * k);
    const dpr = Math.min(viewport().dpr, 3);
    for (const el of [canvas, backdrop]) {
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
      el.style.width = `${w}px`;
      el.style.height = `${h}px`;
    }
    paint(L, pictured);
  }

  function paint(L: Layout, pictured: boolean) {
    const W = backdrop.width,
      H = backdrop.height,
      k = W / L.w;
    dim.globalCompositeOperation = 'source-over';
    dim.clearRect(0, 0, W, H);
    if (pictured) dim.drawImage(kept, 0, 0, W, H);
    dim.fillStyle = alpha(SHADOW, 0.45);
    dim.fillRect(0, 0, W, H);
    dim.globalCompositeOperation = 'destination-out';
    dim.fillStyle = INK.iron;
    dim.beginPath();
    dim.arc(L.x * k, L.y * k, (L.r + 2) * k, 0, Math.PI * 2);
    dim.fill();
  }

  function trace(e: Sight, ring: readonly Vec3[], closed: boolean) {
    ctx.beginPath();
    let pen = false;
    for (let i = 0; i <= ring.length - (closed ? 0 : 1); i++) {
      const p = project(e, ring[i % ring.length], seen);
      if (p.facing <= 0) pen = false;
      else if (pen) ctx.lineTo(p.x, p.y);
      else {
        ctx.moveTo(p.x, p.y);
        pen = true;
      }
    }
  }

  function ink(g: Globing, e: Sight, cap: StormDraw) {
    const L = g.layout,
      state = g.shown,
      win = L,
      dpr = canvas.width / L.w,
      k = L.k;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, L.w, L.h);
    ctx.save();
    ctx.beginPath();
    ctx.arc(win.x, win.y, win.r, 0, Math.PI * 2);
    ctx.clip();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = INK.iron;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = k;
    for (const coast of coasts) {
      if (dot(coast.center, e.c) * e.d < 0.9) continue;
      trace(e, coast.ring, false);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (cap.radius < Math.PI - 0.01) {
      const calm = Math.cos(cap.radius + 40 / R),
        s = Math.min(1.4, L.f / (orbit.d - 1) / 250);
      ctx.fillStyle = INKS.swirl;
      ctx.strokeStyle = INKS.swirlLine;
      ctx.lineWidth = 0.8;
      for (const q of SWIRLS) {
        const p = project(e, q, seen);
        if (p.facing < 0.15 || dot(q, cap.center) > calm) continue;
        const size = s * Math.min(1, p.facing * 2) * 1.1;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.scale(size, size);
        ctx.rotate(p.x * 0.05);
        ctx.translate(-12, -12);
        ctx.fill(SWIRL);
        ctx.stroke(SWIRL);
        ctx.restore();
      }
      trace(e, ringOf(g.rings, cap.center, cap.radius * R), true);
      ctx.strokeStyle = INKS.halo;
      ctx.lineWidth = 6 * k;
      ctx.stroke();
      ctx.strokeStyle = INK.storm;
      ctx.lineWidth = 3 * k;
      ctx.stroke();
    }
    if (state) calms(g.rings, e, state, k);
    ctx.restore();
    const p = state ? project(e, state.at, seen) : null;
    const shown =
      !!p && p.facing > 0 && Math.hypot(p.x - win.x, p.y - win.y) < win.r;
    mark.hidden = !shown;
    if (state && p && shown) {
      const q = project(e, along(state.at, state.heading, 1).p, ahead),
        turn = Math.atan2(q.x - p.x, p.y - q.y) * DEGREES;
      mark.style.opacity = Math.min(1, p.facing / 0.04).toFixed(2);
      mark.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) scale(${k.toFixed(3)}) rotate(${turn.toFixed(1)}deg)`;
    }
  }

  function calms(rings: Rings, e: Sight, s: GlobeState, k: number) {
    const next = s.next && s.next.radius < R * Math.PI * 0.99 ? s.next : null;
    if (next) {
      trace(e, ringOf(rings, next.center, next.radius), true);
      strokeNext(ctx, k);
    }
    const calm = s.eye.radius < R * Math.PI * 0.99 ? s.eye : null,
      goal = next ?? calm,
      w = goal && wayIn(s.at, goal);
    if (!w) return;
    const tip = traceWay(ctx, s.at, w, WAY_STEP, (q) => {
      const p = project(e, q, seen);
      return p.facing > 0 ? p : null;
    });
    strokeWay(ctx, k);
    if (tip) wayHead(ctx, tip, k);
  }

  function readout(state: GlobeState) {
    const closing = state.closing || state.storm < STORM_WARNS;
    afloat.innerHTML = svg(
      80,
      96,
      slip(1, 1, 78, 94, { flat: true }) +
        glyph('ship', 40, 30, 30) +
        figure(40, 70, state.afloat, 28)
    );
    storm.innerHTML = svg(
      80,
      96,
      slip(1, 1, 78, 94, { flat: true }) +
        glyph(stormMark(state.closing), 40, 30, 32, {
          ink: closing ? 'storm' : 'iron',
        }) +
        figure(40, 70, clock(state.storm), 24, {
          fill: closing ? INK.storm : INK.iron,
        })
    );
  }

  const held = hold<Globing, GlobeEvent>(unglobed(), globed, (a, b) => {
    if (b.shown === null) {
      if (a.shown !== null) {
        root.hidden = true;
        orbit.clear();
      }
      return;
    }
    if (b.layout !== a.layout) lay(b.layout, b.picture !== null);
    if (b.picture !== a.picture && b.picture !== null) {
      kept.width = b.picture.width;
      kept.height = b.picture.height;
      kept.getContext('2d')!.drawImage(b.picture, 0, 0);
      paint(b.layout, true);
      root.hidden = false;
    }
    if (readKey(b.shown) !== readKey(a.shown)) readout(b.shown);
  });

  onResize(() => held.send({ type: 'Laid', layout: measured() }));

  const off = (x: number, y: number) => {
    const L = held.state.layout;
    return (
      x < L.panel.x ||
      x > L.panel.x + L.panel.w ||
      y < L.panel.y ||
      y > L.panel.y + L.panel.h
    );
  };
  const orbit = createOrbit(root, {
    f: () => held.state.layout.f,
    tap: (x, y) => {
      if (off(x, y)) o.closed();
    },
  });

  return {
    show(s) {
      orbit.reset(s.at);
      held.send({ type: 'Show', shown: s, layout: measured() });
    },
    get waiting() {
      return held.state.shown !== null && held.state.picture === null;
    },
    hold(picture) {
      held.send({ type: 'Held', picture });
    },
    close() {
      held.send({ type: 'Close' });
    },
    update(s) {
      held.send({ type: 'Update', shown: s });
    },
    step(dt, cap) {
      const g = held.state;
      if (!g.shown || !g.picture) return null;
      orbit.step(dt);
      held.send({ type: 'Inked', storms: inked(cap, g.shown) });
      const L = held.state.layout,
        e = eyeFor(orbit.spin, orbit.d, L);
      ink(held.state, e, cap);
      return {
        kind: 'space',
        position: e.at,
        orientation: lookingAt(e.at, [0, 0, 0], e.up),
        fov: L.fov,
      };
    },
  };
}
