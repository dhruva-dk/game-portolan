import { dragged, undragged, type FireDrag } from './aim.ts';
import {
  GUST_NOTCH,
  HEAL_SLOTS,
  type GunKind,
  type Kit,
  type Spoken,
  type Status,
} from '../../play/status.ts';
import type { Sea } from '../../render/snapshot.ts';
import { clamp, lerp } from '../../math/scalar.ts';
import type { Shores } from '../globe/coasts.ts';
import { now } from '../base/clock.ts';
import { hold, type Clocked } from '../base/hold.ts';
import type { Glyph } from '../draw/glyphs.ts';
import {
  DUSK,
  INK,
  PAPER,
  WASH,
  alpha,
  figure,
  glyph,
  paperDisc,
  ring as sweep,
  svg,
} from '../draw/ink.ts';
import { createJuice, juiced, unjuiced, type Juice } from './feedback.ts';
import { createMinimap, mapped, unmapped, type Minimap } from './minimap.ts';
import { onHold, onTap } from '../base/touch.ts';
import { piece, show, viewport, reflow } from '../base/page.ts';
import {
  FIRE,
  GUST,
  THUMB,
  glints,
  gustButton,
  gustReady,
  healSlot,
  healTapped,
  meterFill,
  meterRing,
  setRing,
  slotBox,
  slotsWidth,
  SLOT,
  useFill,
  type Corner,
} from './controls.ts';
import {
  createReadings,
  portraited,
  read,
  unread,
  type Readings,
} from './status-readings.ts';
import {
  VITALS,
  createVitals,
  unvitalled,
  vitalled,
  type Vitalled,
} from './vitals.ts';
import { STICK } from './input.ts';
import { named, type Anchor, type Beside } from '../guide/bubble-host.ts';

export type HudState = Status & Kit & Spoken;

export interface HudActions {
  heal(slot: number): void;
  gust(): void;
  map(): void;
  fire(down: boolean): void;
  aim(dx: number, dy: number, held: boolean): void;
  pause(): void;
}

const mark = (k: GunKind): Glyph => `weapon.${k}`;
const MINIMAP = 198;
const RETICLE = 10,
  LOCKED = 0.75,
  FALL = 4,
  SPREAD = 48,
  CRATE = 28;
const RIM = [0.35, 1] as const,
  RIM_DEEP = 80;
const FADE = 0.25;
const GHOST = { side: 90, up: 70 } as const;
const RING_STEPS = 48;
const POINTED = { storm: 0.08, face: 0.12 } as const;

type Lock = 'locked' | 'free' | 'short' | 'none';

interface Slot {
  readonly heal: HudState['heals'][number] | null;
  readonly using: boolean;
  readonly fill: number;
}

export interface HudLook {
  readonly strength: number;
  readonly body: boolean;
  readonly fill: number;
  readonly blowing: boolean;
  readonly ready: boolean;
  readonly wakes: number;
  readonly gun: { readonly kind: GunKind; readonly rounds: number } | null;
  readonly spin: number;
  readonly coil: number;
  readonly lock: Lock;
  readonly spread: number;
  readonly winding: boolean;
  readonly twelfths: number;
  readonly crate: boolean;
  readonly crateX: number;
  readonly crateY: number;
  readonly ring: boolean;
  readonly fallX: number;
  readonly fallY: number;
  readonly fallKey: { readonly lock: Lock; readonly lob: boolean } | null;
  readonly slots: readonly Slot[];
  readonly rest: boolean;
  readonly wash: number;
}

export interface Chart {
  readonly middle: number;
  readonly k: number;
}

export interface Hudding {
  readonly chart: Chart;
  readonly lefty: boolean;
  readonly watching: boolean;
  readonly watched: { readonly on: boolean } | null;
  readonly thumbed: boolean;
  readonly drag: FireDrag;
  readonly lifted: object | null;
  readonly heals: HudState['heals'];
  readonly busy: boolean;
  readonly asked: { readonly slot: number } | null;
  readonly refused: { readonly slot: number } | null;
  readonly look: HudLook | null;
  readonly vitals: Vitalled;
  readonly readings: Readings;
  readonly juice: Juice;
  readonly map: Minimap;
}

export interface Seen {
  readonly w: number;
  readonly h: number;
  readonly k: number;
}

export type HudEvent =
  | {
      readonly type: 'Shown';
      readonly s: HudState;
      readonly sea: Sea | undefined;
      readonly own: number | null | undefined;
      readonly covered: boolean;
      readonly at: number;
      readonly view: Seen;
    }
  | { readonly type: 'Hand'; readonly left: boolean }
  | { readonly type: 'Watch'; readonly on: boolean }
  | { readonly type: 'Thumbed'; readonly on: boolean }
  | { readonly type: 'Wingman'; readonly seed: number | null }
  | { readonly type: 'FireDown'; readonly x: number; readonly y: number }
  | { readonly type: 'FireMove'; readonly x: number; readonly y: number }
  | { readonly type: 'FireLift' }
  | { readonly type: 'HealTap'; readonly slot: number };

export const unhudded = (at: number, chart: Chart): Hudding => ({
  chart,
  lefty: false,
  watching: false,
  watched: null,
  thumbed: false,
  drag: undragged,
  lifted: null,
  heals: [],
  busy: false,
  asked: null,
  refused: null,
  look: null,
  vitals: unvitalled,
  readings: unread,
  juice: unjuiced(at),
  map: unmapped(at),
});

const step = (v: number) => Math.floor(clamp(v) * RING_STEPS);

export function looked(
  was: HudLook | null,
  s: HudState,
  o: { covered: boolean; watching: boolean; thumbed: boolean; view: Seen }
): HudLook {
  const strength = Math.round(clamp(1 - s.arriving / FADE) * 100);
  const lit = gustReady(s.gust, GUST_NOTCH, s.blowing);
  const g = s.gun;
  const loaded = g ? step(g.ready) : -1,
    wound = g && g.charge !== null ? step(g.charge) : -1;
  const { w, h, k } = o.view,
    lock: Lock =
      g && s.reticle
        ? g.locked
          ? 'locked'
          : s.reticle.reach
            ? 'free'
            : 'short'
        : 'none';
  const winding = lock !== 'none' && wound >= 0,
    reloading =
      lock !== 'none' && !winding && loaded >= 0 && loaded < RING_STEPS;
  const f = s.reticle?.fall,
    lob = !!s.reticle?.lob;
  const away = f
    ? lob || Math.hypot(f.x - w / 2, f.y - h / 2) > RETICLE * 1.5 * k
    : false;
  const ring = !!f && away && lock !== 'none' && !o.watching;
  const kept = was?.fallKey ?? null;
  return {
    strength,
    body: strength > 0 && !o.covered,
    fill: meterFill(s.gust),
    blowing: s.blowing,
    ready: lit,
    wakes:
      (was?.wakes ?? 0) + (lit && was?.ready === false && !s.blowing ? 1 : 0),
    gun:
      g && was?.gun && was.gun.kind === g.kind && was.gun.rounds === g.rounds
        ? was.gun
        : g
          ? { kind: g.kind, rounds: g.rounds }
          : null,
    spin: loaded >= 0 && loaded < RING_STEPS ? loaded : 0,
    coil: wound >= 0 ? wound : 0,
    lock,
    spread: s.reticle ? Math.round(Math.min(SPREAD, s.reticle.spread / k)) : 0,
    winding,
    twelfths: winding ? wound >> 2 : reloading ? loaded >> 2 : -1,
    crate: !!s.crate && !o.watching,
    crateX: s.crate ? Math.round(s.crate.x) : (was?.crateX ?? 0),
    crateY: s.crate ? Math.round(s.crate.y) : (was?.crateY ?? 0),
    ring,
    fallX: f && ring ? Math.round(f.x * 10) : (was?.fallX ?? NaN),
    fallY: f && ring ? Math.round(f.y * 10) : (was?.fallY ?? NaN),
    fallKey:
      ring && (kept?.lock !== lock || kept?.lob !== lob) ? { lock, lob } : kept,
    slots: Array.from({ length: HEAL_SLOTS }, (_, i) => {
      const using = s.using?.slot === i;
      return {
        heal: s.heals[i] ?? null,
        using,
        fill: using && s.using ? useFill(s.using.done) : 0,
      };
    }),
    rest: s.bubble === 'sea.steer' && !o.watching && !o.thumbed,
    wash:
      s.outside > 0 && !o.watching
        ? Math.round(
            lerp(RIM[0], RIM[1], Math.min(1, s.outside / RIM_DEEP)) * 100
          )
        : 0,
  };
}

export function hudded(h: Hudding, e: HudEvent | Clocked): Hudding {
  switch (e.type) {
    case 'Shown': {
      const { s, at, view } = e;
      return {
        ...h,
        heals: s.heals,
        busy: s.using !== null || s.hull >= s.hullMax,
        look: looked(h.look, s, {
          covered: e.covered,
          watching: h.watching,
          thumbed: h.thumbed,
          view,
        }),
        vitals: vitalled(h.vitals, s, at),
        readings: read(h.readings, s, at),
        juice: juiced(
          h.juice,
          s,
          !h.watching && s.arriving <= 0,
          at,
          view,
          HEAL_SLOTS
        ),
        map: mapped(
          h.map,
          {
            at: s.at,
            heading: s.heading,
            gilt: h.watching,
            calm: s.eye,
            next: s.next,
            sea: e.sea,
            own: e.own,
          },
          at,
          h.chart.middle,
          h.chart.k
        ),
      };
    }
    case 'Hand':
      return e.left === h.lefty ? h : { ...h, lefty: e.left };
    case 'Watch':
      return { ...h, watching: e.on, watched: { on: e.on } };
    case 'Thumbed':
      return e.on === h.thumbed ? h : { ...h, thumbed: e.on };
    case 'Wingman': {
      const readings = portraited(h.readings, e.seed);
      return readings === h.readings ? h : { ...h, readings };
    }
    case 'FireDown':
      return { ...h, drag: dragged(h.drag, { type: 'Down', x: e.x, y: e.y }) };
    case 'FireMove': {
      const drag = dragged(h.drag, { type: 'Move', x: e.x, y: e.y });
      return drag === h.drag ? h : { ...h, drag };
    }
    case 'FireLift':
      return { ...h, drag: dragged(h.drag, { type: 'Up' }), lifted: {} };
    case 'HealTap': {
      const slot = healTapped(h.heals, e.slot, h.busy);
      return slot !== null
        ? { ...h, asked: { slot } }
        : { ...h, refused: { slot: e.slot } };
    }
    default:
      return h;
  }
}

export interface Hud {
  readonly root: HTMLElement;
  readonly host: HTMLElement;
  readonly anchor: Anchor;
  hand(left: boolean): void;
  wingman(seed: number | null): void;
  thumbed(on: boolean): void;
  watch(on: boolean): void;
  update(s: HudState, sea?: Sea, own?: number | null, covered?: boolean): void;
}

export function createHud(
  layer: HTMLElement,
  shores: Shores,
  act: HudActions
): Hud {
  const root = document.createElement('div');
  root.className = 'screen';
  root.hidden = true;
  layer.appendChild(root);
  const body = document.createElement('div');
  body.className = 'screen';
  root.appendChild(body);

  const vitals = piece(body, 'top left', false, true);
  const face = document.createElement('div');
  vitals.appendChild(face);
  const drawVitals = createVitals(face);
  const readings = piece(body, 'top center', false, true);
  readings.style.left = `calc(50% + ${(VITALS.w - MINIMAP) / 2}px * var(--k))`;
  const drawReadings = createReadings(readings, { pause: () => act.pause() });
  const map = piece(body, 'top right', true, true);
  const thumb = piece(body, 'right bottom', false, true);
  const corner = (c: Corner, left: boolean) =>
    `${left ? 'left' : 'right'}:${c.right}px;bottom:${c.bottom}px;width:${c.width}px;height:${c.height}px`;
  thumb.style.width = `${THUMB.width}px`;
  thumb.style.height = `${THUMB.height}px`;
  const gust = piece(thumb, '', true);
  const fire = piece(thumb, '', true);
  const rest = piece(body, 'left bottom', false, true);
  rest.style.cssText = `width:${2 * STICK}px;height:${2 * STICK}px;margin:0 calc(${GHOST.side}px * var(--k)) calc(${GHOST.up}px * var(--k));border:2px solid ${alpha(INK.iron, 0.55)};border-radius:50%;box-sizing:border-box;background:${alpha(PAPER, 0.18)}`;
  rest.hidden = true;
  const drawHand = (left: boolean) => {
    rest.classList.toggle('left', !left);
    rest.classList.toggle('right', left);
    rest.style.transformOrigin = `${left ? '100%' : '0'} 100%`;
    thumb.classList.toggle('left', left);
    thumb.classList.toggle('right', !left);
    thumb.style.transformOrigin = `${left ? '0' : '100%'} 100%`;
    gust.style.cssText = corner(THUMB.gust, left);
    fire.style.cssText = corner(THUMB.fire, left);
  };
  drawHand(false);
  const reticle = piece(body, 'mark');
  reticle.style.cssText = 'left:50%;top:50%';
  const fall = piece(body, 'mark');
  const crate = piece(body, 'mark');
  crate.style.cssText = `width:${CRATE}px;height:${CRATE}px`;
  crate.hidden = true;
  const rim = document.createElement('div');
  rim.style.cssText =
    'position:absolute;inset:0;pointer-events:none;opacity:0;' +
    `box-shadow:inset 0 0 calc(80px * var(--k)) calc(18px * var(--k)) ${alpha(DUSK, 0.6)}`;
  body.prepend(rim);
  onHold(fire, act.fire);
  fire.setAttribute('data-tap', 'fire');
  const hotbar = piece(body, 'bottom center', false, true);

  const minimap = createMinimap(map, MINIMAP, shores);
  onTap(map, () => act.map());
  onTap(gust, () => act.gust());

  const shake = (el: Element) => {
    el.classList.remove('refuse');
    reflow(el);
    el.classList.add('refuse');
  };
  const slots = Array.from({ length: HEAL_SLOTS }, (_, i) => {
    const el = document.createElement('div'),
      box = slotBox(i);
    el.className = 'press slot';
    el.setAttribute('data-tap', `heal-${i + 1}`);
    el.style.cssText = `position:absolute;left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px`;
    hotbar.appendChild(el);
    return el;
  });
  hotbar.insertAdjacentHTML('afterbegin', svg(0, 0, glints()));
  hotbar.style.width = `${slotsWidth(HEAL_SLOTS)}px`;
  hotbar.style.height = `${SLOT}px`;
  gust.classList.add('gust');
  gust.innerHTML = svg(2 * GUST.r, 2 * GUST.r, gustButton(GUST_NOTCH));
  const meter = gust.querySelector('.meter');
  const juice = createJuice(body, { vitals: face, fire, gust, slots });
  const anywhere = named(layer);
  const playing = [vitals, thumb, reticle, fall, hotbar, rim];

  const drawFire = (g: HudLook['gun']) => {
    const c = FIRE + 2;
    fire.innerHTML = svg(
      2 * c,
      2 * c,
      `<g opacity="${g ? 1 : 0.5}">${paperDisc(c, c, FIRE - 2)}` +
        glyph(
          g ? mark(g.kind) : 'weapon.cannon',
          c,
          g ? c - 5 : c,
          (g ? 1 : 1.2) * FIRE,
          { ink: g ? 'iron' : 'sepia' }
        ) +
        (g
          ? figure(c, c + FIRE - 15, g.rounds, 15, {
              fill: g.rounds > 0 ? INK.iron : INK.rubric,
            })
          : '') +
        (!g
          ? `<path d="M${c - 24} ${c + 24}L${c + 24} ${c - 24}" stroke="${INK.rubric}" stroke-width="3" stroke-linecap="round"/>`
          : '') +
        meterRing('reload', c, c, FIRE - 1, INK.rubric, 3.5) +
        meterRing('charge', c, c, FIRE - 1, WASH.gold, 4.5) +
        '</g>'
    );
  };

  const drawReticle = (l: HudLook) => {
    if (l.lock === 'none') {
      reticle.innerHTML = '';
      return;
    }
    const out = Math.max(RETICLE, l.spread),
      h = out + 7,
      r = l.lock === 'locked' ? out * LOCKED : out,
      gap = Math.max(r * 0.32, r - RETICLE * 0.7);
    const arms = `M${h - r} ${h}H${h - gap}M${h + gap} ${h}H${h + r}M${h} ${h - r}V${h - gap}M${h} ${h + gap}V${h + r}`;
    const run =
      l.twelfths >= 0
        ? sweep(
            h,
            h,
            Math.min(r, RETICLE) * 0.5 + 2,
            l.twelfths / 12,
            l.winding ? WASH.gold : INK.rubric,
            2.2
          )
        : '';
    reticle.innerHTML = svg(
      2 * h,
      2 * h,
      `<g opacity="${l.lock === 'short' ? 0.45 : 1}"><path d="${arms}" stroke="${INK.iron}" stroke-width="2.6" opacity=".6" transform="translate(.6 .8)"/>` +
        `<path d="${arms}" stroke="${l.lock === 'locked' ? INK.gold : INK.white}" stroke-width="1.6" opacity=".92"/>${run}</g>`
    );
  };

  const drawFall = ({ lock, lob }: NonNullable<HudLook['fallKey']>) => {
    const r = lob ? 3 * FALL : FALL,
      h = r + 3,
      ink = lock === 'locked' ? INK.gold : lob ? WASH.gold : INK.white;
    const cross = lob
      ? `<path d="M${h - r / 2} ${h}H${h + r / 2}M${h} ${h - r / 2}V${h + r / 2}" stroke="${ink}" stroke-width="1.4"/>`
      : '';
    fall.innerHTML = svg(
      2 * h,
      2 * h,
      `<circle cx="${h}" cy="${h}" r="${r}" fill="none" stroke="${INK.iron}" stroke-width="2.4" opacity=".6" transform="translate(.6 .8)"/>` +
        `<circle cx="${h}" cy="${h}" r="${r}" fill="none" stroke="${ink}" stroke-width="1.4" opacity=".92"${lob ? ' stroke-dasharray="3 2"' : ''}/>${cross}`
    );
  };

  const drawControls = (was: HudLook | null, l: HudLook) => {
    if (l.fill !== was?.fill) setRing(meter, l.fill);
    if (l.blowing !== was?.blowing) gust.classList.toggle('blowing', l.blowing);
    if (l.wakes !== (was?.wakes ?? 0)) juice.wake(gust);
    if (l.ready !== was?.ready) gust.classList.toggle('ready', l.ready);

    const armed = !was || l.gun !== was.gun;
    if (armed) drawFire(l.gun);
    if (armed || l.spin !== was.spin)
      setRing(fire.querySelector('.reload'), l.spin / RING_STEPS);
    if (armed || l.coil !== was.coil)
      setRing(fire.querySelector('.charge'), l.coil / RING_STEPS);

    if (
      !was ||
      l.lock !== was.lock ||
      l.spread !== was.spread ||
      l.winding !== was.winding ||
      l.twelfths !== was.twelfths
    )
      drawReticle(l);
    show(crate, l.crate);
    if (l.crateX !== (was?.crateX ?? 0) || l.crateY !== (was?.crateY ?? 0)) {
      crate.style.left = `${l.crateX}px`;
      crate.style.top = `${l.crateY}px`;
    }
    show(fall, l.ring);
    if (
      l.ring &&
      (!Object.is(l.fallX, was?.fallX ?? NaN) ||
        !Object.is(l.fallY, was?.fallY ?? NaN))
    ) {
      fall.style.left = `${(l.fallX / 10).toFixed(1)}px`;
      fall.style.top = `${(l.fallY / 10).toFixed(1)}px`;
    }
    if (l.fallKey && l.fallKey !== (was?.fallKey ?? null)) drawFall(l.fallKey);

    l.slots.forEach((slot, i) => {
      const before = was?.slots[i],
        drawn =
          !before || before.heal !== slot.heal || before.using !== slot.using;
      if (drawn)
        slots[i].innerHTML = svg(SLOT, SLOT, healSlot(slot.heal, slot.using));
      const use = slots[i].querySelector('.use');
      if (use && (drawn || slot.fill !== before?.fill)) setRing(use, slot.fill);
    });
  };

  const draw = (was: Hudding, h: Hudding) => {
    if (h.lefty !== was.lefty) drawHand(h.lefty);
    if (h.watched !== was.watched && h.watched) {
      for (const el of playing) show(el, !h.watched.on);
      map.classList.toggle('press', !h.watched.on);
    }
    if (h.drag.moved && h.drag.moved !== was.drag.moved)
      act.aim(h.drag.moved[0], h.drag.moved[1], true);
    if (h.lifted !== was.lifted) act.aim(0, 0, false);
    if (h.asked !== was.asked && h.asked) act.heal(h.asked.slot);
    if (h.refused !== was.refused && h.refused) shake(slots[h.refused.slot]);
    const l = h.look;
    if (!l || l === was.look) {
      if (h.readings !== was.readings) drawReadings(was.readings, h.readings);
      return;
    }
    if (l.strength !== was.look?.strength)
      body.style.opacity = (l.strength / 100).toFixed(2);
    show(body, l.body);
    drawVitals.draw(was.vitals, h.vitals);
    drawReadings(was.readings, h.readings);
    drawControls(was.look, l);
    juice.draw(was.juice, h.juice);
    show(rest, l.rest);
    if (l.wash !== (was.look?.wash ?? -1))
      rim.style.opacity = (l.wash / 100).toFixed(2);
    minimap.draw(was.map, h.map);
  };

  const held = hold<Hudding, HudEvent>(
    unhudded(now(), { middle: minimap.middle, k: minimap.k }),
    hudded,
    draw
  );
  const send = held.send;

  fire.addEventListener('pointerdown', (e) =>
    send({ type: 'FireDown', x: e.clientX, y: e.clientY })
  );
  fire.addEventListener('pointermove', (e) =>
    send({ type: 'FireMove', x: e.clientX, y: e.clientY })
  );
  for (const lift of [
    'pointerup',
    'pointercancel',
    'lostpointercapture',
  ] as const)
    fire.addEventListener(lift, () => send({ type: 'FireLift' }));
  slots.forEach((el, slot) => onTap(el, () => send({ type: 'HealTap', slot })));

  const reading = (id: string): Beside | null => {
    const el = readings.querySelector(id);
    return el ? { el, side: 'up' } : null;
  };
  const anchor: Anchor = (at) => {
    const h = held.state,
      inward = h.lefty ? 'left' : 'right';
    switch (at) {
      case 'stick':
        return { el: rest, side: 'down' };
      case 'fire':
        return { el: fire, side: inward };
      case 'gust':
        return { el: gust, side: inward };
      case 'heal': {
        const full = h.heals.findIndex((x) => x !== null);
        return { el: slots[full] ?? hotbar, side: 'down' };
      }
      case 'storm':
        return {
          el: readings.querySelector('#r-storm') ?? readings,
          side: 'up',
          aim: POINTED.storm,
        };
      case 'afloat':
      case 'sea':
        return reading(`#r-${at}`);
      case 'wingman':
        return reading('#r-wing');
      case 'vitals':
      case 'shield':
        return { el: face, side: 'up', aim: POINTED.face };
      case 'map':
        return { el: map, side: 'up' };
      case 'reticle':
        return reticle.firstElementChild ? { el: reticle, side: 'down' } : null;
      case 'crate':
        return crate.hidden
          ? null
          : {
              el: crate,
              side: (h.look?.crateY ?? 0) > viewport().h / 2 ? 'down' : 'up',
            };
      default:
        return anywhere(at);
    }
  };

  return {
    root,
    host: body,
    anchor,
    hand: (left) => send({ type: 'Hand', left }),
    wingman: (seed) => send({ type: 'Wingman', seed }),
    thumbed: (on) => send({ type: 'Thumbed', on }),
    watch: (on) => send({ type: 'Watch', on }),
    update(s, sea, own, covered = false) {
      const { w, h, k } = viewport();
      send({
        type: 'Shown',
        s,
        sea,
        own,
        covered,
        at: now(),
        view: { w, h, k },
      });
    },
  };
}
