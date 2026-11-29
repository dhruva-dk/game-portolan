import type { PlanetView } from '../../career/views/planet.ts';
import type { PlanetMarks } from '../../play/chart.ts';
import type { Eye } from '../../render/snapshot.ts';
import { clamp, smoother } from '../../math/scalar.ts';
import { R, dot, normalize, add, type Vec3 } from '../../math/sphere.ts';
import { ringOf, ringed, type Rings } from '../globe/storm-rings.ts';
import { liveryColors } from '../draw/emblem.ts';
import {
  SWIRL,
  createOrbit,
  flight,
  focal,
  seenRadius,
  sightOf,
  spaceEye,
} from '../globe/globe.ts';
import { project, type Seen, type Sight } from '../globe/sight.ts';
import { FAINT, MOTION, SPACE, TYPE } from '../base/tokens.ts';
import { INK, WASH, alpha, glyph, slip, svgNode } from '../draw/ink.ts';
import { least } from '../draw/stat-names.ts';
import { onResize, piece, screen, viewport, reflow } from '../base/page.ts';
import { label, measured, word } from '../draw/word.ts';
import type { LobbyCalls } from './calls.ts';
import { trace as note } from '../base/trace.ts';
import { now } from '../base/clock.ts';
import { hold, type Clocked, type Waits } from '../base/hold.ts';

const GLOBE = { r: 0.38, x: 34, y: 16 } as const;
const SKY = { stars: 1600, swirls: 200, glow: 0.09 } as const;

const sphere = (n: number, turn: number): Vec3[] =>
  Array.from({ length: n }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / n,
      r = Math.sqrt(1 - y * y),
      a = i * Math.PI * (3 - Math.sqrt(5)) + turn;
    return [r * Math.cos(a), y, r * Math.sin(a)];
  });
const STARS = sphere(SKY.stars, 0.7);
const GUSTS = sphere(SKY.swirls, 0.2);
const SLIP = { h: 96, rows: [24, 54, 78], gap: 1.02 } as const;
const BANDS = 6;
const WEATHER = { reach: 0.3, swirl: 0.25, ripple: 1.9, pulse: 2.6 } as const;
const START = { r: 7, ripple: 15 } as const;
const PIN = 8,
  SHOWN = 0.3;

export type Phase = 'shut' | 'rising' | 'open' | 'falling';

const eased = (t: number) => smoother(clamp(t));

function ratingRow(
  x: number,
  y: number,
  mark: string,
  rating: number,
  stars: number,
  said: 'Storm' | 'Heals',
  from: number,
  inking: boolean
) {
  const size = least('star'),
    step = size * SLIP.gap;
  let s = mark;
  for (let i = 0; i < stars; i++) {
    const lit = i < rating,
      star = glyph('star', x + i * step, y, size, {
        opacity: lit ? 1 : FAINT * 0.6,
      });
    s +=
      lit && inking
        ? `<g class="inked" style="--i:${from + i}">${star}</g>`
        : star;
  }
  return (
    s +
    word(x + (stars - 0.5) * step + SPACE.gap, y, said, TYPE.word, {
      anchor: 'start',
      weight: 600,
    })
  );
}

function planetSlip(v: PlanetView, inking: boolean) {
  const mark = least('storm'),
    star = least('star'),
    gx = SPACE.pad + mark / 2,
    sx = SPACE.pad + mark + SPACE.gap + star / 2;
  const said = Math.max(
    measured('Storm', TYPE.word, { weight: 600 }),
    measured('Heals', TYPE.word, { weight: 600 })
  );
  const rowW =
    sx + (v.stars - 0.5) * star * SLIP.gap + SPACE.gap + said + SPACE.pad;
  const nameSize = TYPE.name + 3,
    w = Math.ceil(
      Math.max(
        rowW,
        SPACE.pad * 2 + measured(v.name, nameSize, { weight: 600 })
      )
    );
  const [ny, sy, hy] = SLIP.rows;
  return {
    w: w + 4,
    h: SLIP.h + 6,
    svg:
      slip(1, 1, w, SLIP.h) +
      label(SPACE.pad, ny, v.name, nameSize, { anchor: 'start' }) +
      `<path d="M${SPACE.pad} ${ny + 14}H${w - SPACE.pad}" stroke="${INK.iron}" stroke-width=".6" opacity=".45"/>` +
      '<g data-guide="storm">' +
      ratingRow(
        sx,
        sy,
        glyph('storm', gx, sy, mark),
        v.storm,
        v.stars,
        'Storm',
        0,
        inking
      ) +
      '</g><g data-guide="heals">' +
      ratingRow(
        sx,
        hy,
        glyph('heal', gx, hy, mark),
        v.heals,
        v.stars,
        'Heals',
        v.storm,
        inking
      ) +
      '</g>',
  };
}

export interface Laid {
  readonly r: number;
  readonly f: number;
  readonly x: number;
  readonly y: number;
  readonly center: readonly [number, number];
}

export function laid(v: { w: number; h: number; k: number }): Laid {
  const r = v.h * GLOBE.r;
  return {
    r,
    f: focal(r),
    x: v.w / 2 + GLOBE.x * v.k,
    y: v.h / 2 + GLOBE.y * v.k,
    center: [(2 * GLOBE.x * v.k) / v.w, (2 * GLOBE.y * v.k) / v.h],
  };
}

export const bandsOf = (storm: PlanetMarks['storm']) => [
  ...Array.from({ length: BANDS }, (_, j) => {
    const f = (BANDS - j) / BANDS;
    return {
      center: storm.center,
      radius: (storm.radius + WEATHER.reach * f * f) * R,
    };
  }),
  { center: storm.center, radius: storm.radius * R },
];

export interface Planeting {
  readonly phase: Phase;
  readonly t: number;
  readonly clock: number;
  readonly view: PlanetView | null;
  readonly aimed: boolean;
  readonly landing: (() => void) | null;
  readonly opens: number;
  readonly closed: { readonly from: Phase; readonly done: () => void } | null;
  readonly shuts: number;
  readonly arrivals: number;
  readonly cards: number;
  readonly slips: number;
  readonly aim: { readonly at: Vec3 } | null;
  readonly stepped: {
    readonly dt: number;
    readonly marks: PlanetMarks | null;
  } | null;
  readonly rings: Rings;
  readonly waits: Waits;
}

export type PlanetEvent =
  | { readonly type: 'Show'; readonly view: PlanetView }
  | { readonly type: 'Open'; readonly at: number }
  | { readonly type: 'Close'; readonly done: () => void }
  | { readonly type: 'Finish' }
  | {
      readonly type: 'Step';
      readonly dt: number;
      readonly ground: Eye;
      readonly marks: PlanetMarks | null;
    };

const CARD = 'planet card';

export const unplaneted: Planeting = {
  phase: 'shut',
  t: 0,
  clock: 0,
  view: null,
  aimed: false,
  landing: null,
  opens: 0,
  closed: null,
  shuts: 0,
  arrivals: 0,
  cards: 0,
  slips: 0,
  aim: null,
  stepped: null,
  rings: [],
  waits: {},
};

const shutOf = (s: Planeting): Planeting => ({
  ...s,
  phase: 'shut',
  shuts: s.shuts + 1,
  landing: null,
});

function aimOf(s: Planeting, ground: Eye, marks: PlanetMarks | null) {
  if (s.aimed || (s.phase !== 'rising' && s.t !== 0)) return s;
  const at: Vec3 = marks
    ? normalize(add(normalize(marks.places[0]), normalize(marks.places[1])))
    : normalize(ground.position);
  return { ...s, aim: { at }, aimed: marks !== null };
}

function stepped(
  s: Planeting,
  e: { dt: number; ground: Eye; marks: PlanetMarks | null }
): Planeting {
  if (s.phase === 'shut') return s;
  const aimed = aimOf({ ...s, clock: s.clock + e.dt }, e.ground, e.marks);
  if (aimed.phase === 'falling') {
    const t = Math.max(0, aimed.t - (e.dt * 1000) / MOTION.planet.fall);
    if (t <= 0) return shutOf({ ...aimed, t });
    return { ...aimed, t, stepped: { dt: e.dt, marks: e.marks } };
  }
  const t =
      aimed.phase === 'rising'
        ? Math.min(1, aimed.t + (e.dt * 1000) / MOTION.planet.rise)
        : aimed.t,
    arrived = aimed.phase === 'rising' && t >= 1,
    phase: Phase = arrived ? 'open' : aimed.phase;
  return {
    ...aimed,
    t,
    phase,
    arrivals: aimed.arrivals + (arrived ? 1 : 0),
    stepped: { dt: e.dt, marks: e.marks },
    rings:
      phase === 'open' && e.marks && aimed.view
        ? ringed(aimed.rings, BANDS + 2, bandsOf(e.marks.storm))
        : aimed.rings,
  };
}

export function planeted(s: Planeting, e: PlanetEvent | Clocked): Planeting {
  switch (e.type) {
    case 'Show': {
      const first = s.view === null || s.view.name !== e.view.name;
      return {
        ...s,
        view: e.view,
        slips: s.slips + (s.phase !== 'shut' && first ? 1 : 0),
      };
    }
    case 'Open':
      return {
        ...s,
        phase: 'rising',
        t: 0,
        aimed: false,
        landing: null,
        opens: s.opens + 1,
        waits: { [CARD]: e.at + MOTION.planet.slip },
      };
    case 'Close': {
      const closed = {
        ...s,
        closed: { from: s.phase, done: e.done },
        waits: {},
      };
      return s.phase === 'shut'
        ? closed
        : { ...closed, phase: 'falling', landing: e.done };
    }
    case 'Finish':
      return s.phase === 'falling' ? shutOf({ ...s, t: 0 }) : s;
    case 'Step':
      return stepped(s, e);
    case 'Woke': {
      if (e.name !== CARD) return s;
      const waits = { ...s.waits };
      delete waits[CARD];
      const showing = s.phase === 'rising' || s.phase === 'open';
      return { ...s, waits, cards: s.cards + (showing ? 1 : 0) };
    }
    default:
      return s;
  }
}

export interface Planet {
  readonly el: HTMLElement;
  show(v: PlanetView): void;
  open(): void;
  close(done: () => void): void;
  finish(): void;
  step(dt: number, ground: Eye): Eye | null;
}

export function createPlanet(calls: LobbyCalls): Planet {
  const el = screen(true);
  el.parentElement?.prepend(el);
  el.style.touchAction = 'none';
  const canvas = document.createElement('canvas');
  canvas.style.cssText =
    'position:absolute;left:0;top:0;pointer-events:none;opacity:0';
  el.append(canvas);
  const ctx = canvas.getContext('2d')!;
  const card = piece(el, 'top left', false, true);
  const pin = (name: string) => {
    const at = document.createElement('div');
    at.dataset.guide = name;
    at.style.cssText = `position:absolute;width:${PIN}px;height:${PIN}px;translate:-50% -50%;pointer-events:none`;
    at.hidden = true;
    el.append(at);
    return at;
  };
  const pins = { ring: pin('ring'), starts: pin('places') };
  const pinAt = (at: HTMLElement, shown: boolean, x: number, y: number) => {
    at.hidden = !shown;
    if (!shown) return;
    at.style.left = `${x.toFixed(1)}px`;
    at.style.top = `${y.toFixed(1)}px`;
  };

  function layout() {
    const { w, h, dpr } = viewport();
    const scale = Math.min(dpr, 3);
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
  }
  onResize(layout);

  const orbit = createOrbit(el, { f: () => laid(viewport()).f });
  const seen: Seen = { x: 0, y: 0, facing: 0 };

  function trace(e: Sight, ring: readonly Vec3[]) {
    ctx.beginPath();
    let pen = false;
    for (let i = 0; i <= ring.length; i++) {
      const p = project(e, ring[i % ring.length], seen);
      if (p.facing <= 0) pen = false;
      else if (pen) ctx.lineTo(p.x, p.y);
      else {
        ctx.moveTo(p.x, p.y);
        pen = true;
      }
    }
  }

  function weather(e: Sight, marks: PlanetMarks, k: number, s: Planeting) {
    const { center, radius } = marks.storm;
    for (let i = BANDS; i >= 1; i--) {
      const f = i / BANDS;
      trace(e, ringOf(s.rings, center, (radius + WEATHER.reach * f * f) * R));
      ctx.strokeStyle = alpha(INK.storm, 0.2 * (1 - f) + 0.05);
      ctx.lineWidth = (10 + 8 * f) * k;
      ctx.stroke();
    }
    const calm = Math.cos(radius + 0.06),
      size = Math.min(1.3, seenRadius(e) / 160);
    ctx.fillStyle = alpha(INK.white, 0.55);
    ctx.strokeStyle = alpha(INK.storm, 0.75);
    ctx.lineWidth = 0.8;
    for (const [i, q] of GUSTS.entries()) {
      const p = project(e, q, seen);
      if (p.facing < 0.12 || dot(q, center) > calm) continue;
      const g = size * Math.min(1, p.facing * 2) * 1.1;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(g, g);
      ctx.rotate(i + s.clock * WEATHER.swirl * (i % 2 ? 1 : -1));
      ctx.translate(-12, -12);
      ctx.fill(SWIRL);
      ctx.stroke(SWIRL);
      ctx.restore();
    }
    const ring = ringOf(s.rings, center, radius * R);
    let x = 0,
      y = Infinity;
    for (const q of ring) {
      const p = project(e, q, seen);
      if (p.facing > SHOWN && p.y < y) [x, y] = [p.x, p.y];
    }
    pinAt(pins.ring, y < Infinity, x, y);
    trace(e, ring);
    ctx.strokeStyle = alpha(INK.white, 0.8);
    ctx.lineWidth = 6 * k;
    ctx.stroke();
    ctx.strokeStyle = INK.storm;
    ctx.lineWidth = 3 * k;
    ctx.setLineDash([9 * k, 5 * k]);
    ctx.lineDashOffset = -s.clock * 6 * k;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawStarts(
    e: Sight,
    marks: PlanetMarks,
    k: number,
    dye: string,
    clock: number
  ) {
    const beat = (clock % WEATHER.pulse) / WEATHER.pulse,
      swell = 1 + 0.12 * Math.sin(beat * Math.PI * 2);
    const mid = project(
      e,
      normalize(add(normalize(marks.places[0]), normalize(marks.places[1]))),
      seen
    );
    pinAt(pins.starts, mid.facing > SHOWN, mid.x, mid.y);
    marks.places.forEach((at, i) => {
      const p = project(e, at, seen);
      if (p.facing <= 0) return;
      const ripple = (((clock / WEATHER.ripple + i * 0.5) % 1) + 1) % 1;
      ctx.beginPath();
      ctx.arc(
        p.x,
        p.y,
        (START.r + (START.ripple - START.r) * ripple) * k,
        0,
        Math.PI * 2
      );
      ctx.strokeStyle = alpha(dye, 0.7 * (1 - ripple));
      ctx.lineWidth = 2 * k;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(p.x, p.y, START.r * swell * k, 0, Math.PI * 2);
      ctx.strokeStyle = alpha(INK.white, 0.9);
      ctx.lineWidth = 6 * k;
      ctx.stroke();
      ctx.strokeStyle = INK.iron;
      ctx.lineWidth = 4.4 * k;
      ctx.stroke();
      ctx.strokeStyle = dye;
      ctx.lineWidth = 2.6 * k;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1.6 * k, 0, Math.PI * 2);
      ctx.fillStyle = INK.iron;
      ctx.fill();
    });
  }

  function heavens(e: Sight, k: number) {
    const r = seenRadius(e);
    for (const [i, q] of STARS.entries()) {
      const z = -dot(q, e.c);
      if (z <= 0.05) continue;
      const x = e.cx + (e.f * dot(q, e.right)) / z,
        y = e.cy - (e.f * dot(q, e.up)) / z;
      if (Math.hypot(x - e.cx, y - e.cy) < r + 4 * k) continue;
      if (x < 0 || y < 0 || x > viewport().w || y > viewport().h) continue;
      const big = i % 7 === 0;
      ctx.fillStyle = alpha(INK.white, big ? 0.85 : 0.3 + (i % 5) * 0.1);
      ctx.beginPath();
      ctx.arc(x, y, (big ? 1.3 : 0.55 + (i % 3) * 0.2) * k, 0, Math.PI * 2);
      ctx.fill();
    }
    const glow = ctx.createRadialGradient(
      e.cx,
      e.cy,
      r * 0.98,
      e.cx,
      e.cy,
      r * (1 + SKY.glow)
    );
    glow.addColorStop(0, alpha(WASH.azure, 0.55));
    glow.addColorStop(0.35, alpha(WASH.sea, 0.22));
    glow.addColorStop(1, alpha(WASH.sea, 0));
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(e.cx, e.cy, r * (1 + SKY.glow), 0, Math.PI * 2);
    ctx.arc(e.cx, e.cy, r * 0.98, 0, Math.PI * 2, true);
    ctx.fill();
  }

  function ink(e: Sight, s: Planeting, marks: PlanetMarks | null) {
    const k = viewport().k,
      dpr = canvas.width / Math.max(1, viewport().w);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, viewport().w, viewport().h);
    heavens(e, k);
    const view = s.view;
    if (!marks || !view) return;
    ctx.save();
    ctx.beginPath();
    ctx.arc(e.cx, e.cy, seenRadius(e) + 1, 0, Math.PI * 2);
    ctx.clip();
    ctx.lineJoin = 'round';
    weather(e, marks, k, s);
    drawStarts(e, marks, k, liveryColors(view.livery)[0], s.clock);
    ctx.restore();
  }

  function drawSlip(view: PlanetView | null, inking: boolean) {
    if (!view) return;
    const s = planetSlip(view, inking);
    card.replaceChildren(svgNode(s.w, s.h, s.svg));
  }

  const sightNow = () => {
    const l = laid(viewport());
    return { l, sight: sightOf(orbit, l.f, l.x, l.y) };
  };

  function opened() {
    note('screen', 'planet rising');
    layout();
    el.hidden = false;
    canvas.style.transition = 'none';
    canvas.style.opacity = '0';
    card.hidden = true;
    card.classList.remove('arrive');
    calls.scene.planet(true);
  }

  function closed(from: Phase, done: () => void) {
    note('screen', `planet close from ${from}`);
    if (from === 'shut') return done();
    orbit.clear();
    canvas.style.transition = `opacity ${MOTION.fade.ms}ms ease`;
    canvas.style.opacity = '0';
    card.hidden = true;
  }

  function slipIn(view: PlanetView | null) {
    card.hidden = false;
    drawSlip(view, true);
    card.classList.remove('arrive');
    reflow(card);
    card.classList.add('arrive');
  }

  function shut(done: (() => void) | null) {
    note('screen', 'planet shut');
    el.hidden = true;
    calls.scene.planet(false);
    done?.();
  }

  const draw = (was: Planeting, s: Planeting) => {
    if (s.opens !== was.opens) opened();
    if (s.closed && s.closed !== was.closed)
      closed(s.closed.from, s.closed.done);
    if (s.slips !== was.slips) drawSlip(s.view, false);
    if (s.cards !== was.cards) slipIn(s.view);
    if (s.aim && s.aim !== was.aim) orbit.reset(s.aim.at);
    if (s.arrivals !== was.arrivals) {
      canvas.style.transition = `opacity ${MOTION.planet.ink}ms ease`;
      canvas.style.opacity = '1';
    }
    if (s.stepped && s.stepped !== was.stepped && s.phase === 'open') {
      orbit.step(s.stepped.dt);
      ink(sightNow().sight, s, s.stepped.marks);
    }
    if (s.shuts !== was.shuts) shut(was.landing);
  };

  const held = hold<Planeting, PlanetEvent>(unplaneted, planeted, draw);

  return {
    el,
    show: (view) => held.send({ type: 'Show', view }),
    open: () => held.send({ type: 'Open', at: now() }),
    close: (done) => held.send({ type: 'Close', done }),
    finish: () => held.send({ type: 'Finish' }),
    step(dt, ground) {
      held.send({ type: 'Step', dt, ground, marks: calls.marks() });
      const s = held.state;
      if (s.phase === 'shut') return null;
      const { l, sight } = sightNow(),
        sky = spaceEye(sight, viewport().h, l.center);
      return s.t >= 1 ? sky : flight(ground, sky, eased(s.t));
    },
  };
}
