import type { Chart } from '../../play/chart.ts';
import { clamp } from '../../math/scalar.ts';
import { INK, LAND, WASH, alpha } from '../draw/ink.ts';
import { onDrag } from '../base/touch.ts';
import { viewport } from '../base/page.ts';
import { now } from '../base/clock.ts';
import { hold, type Clocked } from '../base/hold.ts';

const MOST_LAT = 1.2,
  DRAG = 2.2,
  STILL = 0.01;
const TILT = 0.25;

type Point = [number, number, number];

const ROUND = 72;

const GRATICULE_RINGS: readonly ((t: number) => Point)[] = [
  ...[-60, -30, 0, 30, 60]
    .map((d) => (d * Math.PI) / 180)
    .map(
      (lat) =>
        (t: number): Point => [
          Math.cos(lat) * Math.cos(t),
          Math.sin(lat),
          Math.cos(lat) * Math.sin(t),
        ]
    ),
  ...Array.from({ length: 6 }, (_, m) => {
    const lon = (m * Math.PI) / 6;
    return (t: number): Point => [
      Math.cos(t) * Math.cos(lon),
      Math.sin(t),
      -Math.cos(t) * Math.sin(lon),
    ];
  }),
];

const GRATICULE = {
  points: Float32Array.from(
    GRATICULE_RINGS.flatMap((at) =>
      Array.from({ length: ROUND + 1 }, (_, i) =>
        at((i / ROUND) * Math.PI * 2)
      ).flat()
    )
  ),
  runs: Uint32Array.from(
    Array.from(
      { length: GRATICULE_RINGS.length + 1 },
      (_, k) => k * (ROUND + 1)
    )
  ),
};

export interface Spin {
  readonly lat: number;
  readonly lon: number;
  readonly vLat: number;
  readonly vLon: number;
}

export interface Placed {
  readonly left: number;
  readonly top: number;
  readonly across: number;
  readonly pixels: number;
}

export interface Orbing {
  readonly size: number;
  readonly unit: number;
  readonly placed: Placed | null;
  readonly chart: Chart | null;
  readonly waiting: boolean;
  readonly shows: number;
  readonly spin: Spin;
  readonly held: boolean;
  readonly last: number;
  readonly frames: boolean;
  readonly draws: number;
}

export type OrbEvent =
  | {
      readonly type: 'Place';
      readonly left: number;
      readonly top: number;
      readonly across: number;
      readonly scaled: boolean;
      readonly k: number;
      readonly dpr: number;
    }
  | {
      readonly type: 'Show';
      readonly chart: Chart | null;
      readonly waiting: boolean;
    }
  | {
      readonly type: 'Move';
      readonly dx: number;
      readonly dy: number;
      readonly ms: number;
      readonly at: number;
    }
  | { readonly type: 'Lift'; readonly still: number; readonly at: number };

export const unorbed: Orbing = {
  size: 0,
  unit: 1,
  placed: null,
  chart: null,
  waiting: false,
  shows: 0,
  spin: { lat: TILT, lon: 0, vLat: 0, vLon: 0 },
  held: false,
  last: 0,
  frames: false,
  draws: 0,
};

const going = (s: Orbing, at: number): Orbing =>
  s.frames ? s : { ...s, frames: true, last: at };

function moved(s: Orbing, dx: number, dy: number, ms: number): Orbing {
  const { spin } = s,
    r = s.size / 2 || 1,
    lon = -dx / (r * Math.max(0.2, Math.cos(spin.lat))),
    lat = dy / r,
    t = Math.max(4, ms) / 1000;
  return {
    ...s,
    held: true,
    spin: {
      lon: spin.lon + lon,
      lat: clamp(spin.lat + lat, -MOST_LAT, MOST_LAT),
      vLon: ms ? spin.vLon * 0.5 + (lon / t) * 0.5 : 0,
      vLat: ms ? spin.vLat * 0.5 + (lat / t) * 0.5 : 0,
    },
  };
}

function framed(s: Orbing, at: number): Orbing {
  const dt = Math.min(0.1, (at - s.last) / 1000),
    { spin } = s,
    fade = Math.exp(-DRAG * dt),
    next: Spin = s.held
      ? spin
      : {
          lon: spin.lon + spin.vLon * dt,
          lat: clamp(spin.lat + spin.vLat * dt, -MOST_LAT, MOST_LAT),
          vLon: spin.vLon * fade,
          vLat: spin.vLat * fade,
        };
  return {
    ...s,
    last: at,
    spin: next,
    draws: s.draws + 1,
    frames: s.held || Math.hypot(next.vLon, next.vLat) > STILL,
  };
}

function shown(s: Orbing, chart: Chart | null, waiting: boolean): Orbing {
  const told = { ...s, waiting, shows: s.shows + 1 };
  if (waiting || chart === s.chart) return told;
  if (!chart || s.held) return { ...told, chart, draws: s.draws + 1 };
  const [x, y, z] = chart.start;
  return {
    ...told,
    chart,
    draws: s.draws + 1,
    spin: {
      lat: clamp(Math.asin(clamp(y, -1, 1)) + TILT, -MOST_LAT, MOST_LAT),
      lon: Math.atan2(-z, x),
      vLat: 0,
      vLon: 0,
    },
  };
}

export function orbed(s: Orbing, e: OrbEvent | Clocked): Orbing {
  switch (e.type) {
    case 'Place': {
      const dpr = Math.min(e.dpr, 2) * (e.scaled ? e.k : 1);
      return {
        ...s,
        size: e.across,
        unit: e.scaled ? 1 : e.k,
        placed: {
          left: e.left,
          top: e.top,
          across: e.across,
          pixels: Math.round(e.across * dpr),
        },
        draws: s.draws + 1,
      };
    }
    case 'Show':
      return shown(s, e.chart, e.waiting);
    case 'Move':
      return going(moved(s, e.dx, e.dy, e.ms), e.at);
    case 'Lift': {
      const lifted = { ...s, held: false },
        still =
          e.still > 80
            ? { ...lifted, spin: { ...s.spin, vLat: 0, vLon: 0 } }
            : lifted;
      return going(still, e.at);
    }
    case 'Frame':
      return framed(s, e.at);
    default:
      return s;
  }
}

type Axis = readonly [number, number, number];

interface Axes {
  readonly c: Axis;
  readonly right: Axis;
  readonly up: Axis;
}

export function axesOf(spin: Spin): Axes {
  const cl = Math.cos(spin.lat),
    sl = Math.sin(spin.lat),
    co = Math.cos(spin.lon),
    so = Math.sin(spin.lon);
  return {
    c: [cl * co, sl, -cl * so],
    right: [-so, 0, -co],
    up: [-sl * co, cl, sl * so],
  };
}

export interface Orb {
  readonly el: HTMLCanvasElement;
  place(left: number, top: number, across: number, scaled?: boolean): void;
  show(next: Chart | null, waiting: boolean): void;
}

export function createOrb(): Orb {
  const el = document.createElement('canvas');
  el.className = 'press';
  el.style.cssText =
    'position:absolute;touch-action:none;border-radius:50%;transition:opacity .35s ease';
  const ctx = el.getContext('2d');

  const trace = (
    g: CanvasRenderingContext2D,
    a: Axes,
    points: Float32Array,
    runs: Uint32Array,
    r: number
  ) => {
    const { c, right, up } = a;
    g.beginPath();
    for (let k = 0; k + 1 < runs.length; k++) {
      let pen = false;
      for (let i = runs[k] ?? 0; i < (runs[k + 1] ?? 0); i++) {
        const x = points[3 * i] ?? 0,
          y = points[3 * i + 1] ?? 0,
          z = points[3 * i + 2] ?? 0;
        if (x * c[0] + y * c[1] + z * c[2] <= 0) {
          pen = false;
          continue;
        }
        const sx = r + r * (x * right[0] + z * right[2]),
          sy = r - r * (x * up[0] + y * up[1] + z * up[2]);
        if (pen) g.lineTo(sx, sy);
        else g.moveTo(sx, sy);
        pen = true;
      }
    }
    g.stroke();
  };

  function ink(s: Orbing) {
    const size = s.size;
    if (!ctx || !size) return;
    const dpr = el.width / size,
      r = size / 2,
      k = s.unit,
      chart = s.chart;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    const a = axesOf(s.spin),
      { c, right, up } = a;
    const sea = ctx.createRadialGradient(r * 0.8, r * 0.75, r * 0.1, r, r, r);
    sea.addColorStop(0, alpha(WASH.sea, 0.25));
    sea.addColorStop(1, alpha(WASH.sea, 0.75));
    ctx.fillStyle = sea;
    ctx.beginPath();
    ctx.arc(r, r, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.strokeStyle = alpha(INK.iron, 0.2);
    ctx.lineWidth = 0.6 * k;
    trace(ctx, a, GRATICULE.points, GRATICULE.runs, r);
    if (chart) {
      const land = chart.land,
        d = 1.3 * k;
      ctx.fillStyle = alpha(LAND.high, 0.7);
      for (let i = 0; i < land.length; i += 3) {
        const x = land[i] ?? 0,
          y = land[i + 1] ?? 0,
          z = land[i + 2] ?? 0;
        const facing = x * c[0] + y * c[1] + z * c[2];
        if (facing <= 0.02 || ((i / 3) * 0.618034) % 1 > facing * 1.3) continue;
        ctx.fillRect(
          r + r * (x * right[0] + z * right[2]) - d / 2,
          r - r * (x * up[0] + y * up[1] + z * up[2]) - d / 2,
          d,
          d
        );
      }
      ctx.strokeStyle = INK.iron;
      ctx.lineWidth = 0.9 * k;
      trace(ctx, a, chart.points, chart.runs, r);
      const [x, y, z] = chart.start;
      if (x * c[0] + y * c[1] + z * c[2] > 0) {
        ctx.beginPath();
        ctx.arc(
          r + r * (x * right[0] + z * right[2]),
          r - r * (x * up[0] + y * up[1] + z * up[2]),
          3.2 * k,
          0,
          Math.PI * 2
        );
        ctx.fillStyle = INK.white;
        ctx.fill();
        ctx.strokeStyle = INK.scarlet;
        ctx.lineWidth = 1.6 * k;
        ctx.stroke();
      }
    }
    const limb = ctx.createRadialGradient(r, r, r * 0.7, r, r, r);
    limb.addColorStop(0, alpha(INK.iron, 0));
    limb.addColorStop(1, alpha(INK.iron, 0.22));
    ctx.fillStyle = limb;
    ctx.beginPath();
    ctx.arc(r, r, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const draw = (was: Orbing, s: Orbing) => {
    const p = s.placed;
    if (p && p !== was.placed) {
      el.width = p.pixels;
      el.height = p.pixels;
      Object.assign(el.style, {
        left: `${p.left}px`,
        top: `${p.top}px`,
        width: `${p.across}px`,
        height: `${p.across}px`,
      });
    }
    if (s.shows !== was.shows) el.style.opacity = s.waiting ? '0.3' : '1';
    if (s.draws !== was.draws) ink(s);
  };

  const kept = hold<Orbing, OrbEvent>(unorbed, orbed, draw);

  onDrag(el, {
    move: (dx, dy, ms) => kept.send({ type: 'Move', dx, dy, ms, at: now() }),
    lift: (still) => kept.send({ type: 'Lift', still, at: now() }),
  });

  return {
    el,
    place(left, top, across, scaled = false) {
      const { k, dpr } = viewport();
      kept.send({ type: 'Place', left, top, across, scaled, k, dpr });
    },
    show: (chart, waiting) => kept.send({ type: 'Show', chart, waiting }),
  };
}
