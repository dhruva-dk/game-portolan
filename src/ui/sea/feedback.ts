import { blowOf, felt, type Moment } from '../../play/deed.ts';
import { PLAYER_SHIP, type Status } from '../../play/status.ts';
import { rankOf } from '../../sim/gun-kinds.ts';
import { clamp } from '../../math/scalar.ts';
import {
  beating,
  createFlash,
  flashOf,
  unflashed,
  vignetteOf,
  PICKUP,
  SCREEN,
  type Flashing,
  type Lit,
} from './flash.ts';
import {
  createHits,
  figured,
  hitsShown,
  struckOn,
  unhit,
  type Hit,
  type Hitting,
} from './hits.ts';
import { LIGHT, glyph, svgNode } from '../draw/ink.ts';
import type { Glyph } from '../draw/glyphs.ts';
import { boxOf, viewport } from '../base/page.ts';
import { MOTION } from '../base/tokens.ts';
import { INK } from '../draw/ink.ts';

interface Parts {
  vitals: HTMLElement;
  fire: HTMLElement;
  gust: HTMLElement;
  slots: readonly HTMLElement[];
}

const FLY = { burst: 0.24, flight: 0.56, scale: [0.35, 1.15, 0.7] } as const;

const FIRED_APART = 180;

const DEALT = {
  broke: { cross: 'break', look: SCREEN.shieldBreak },
  hull: { cross: 'hit', look: SCREEN.hit },
  shield: { cross: 'shield', look: SCREEN.shieldHit },
} as const;

export type Cue =
  | { readonly kind: 'lit'; readonly lit: Lit }
  | { readonly kind: 'hit'; readonly hit: Hit }
  | { readonly kind: 'kick' }
  | { readonly kind: 'jolt' }
  | {
      readonly kind: 'pop';
      readonly part: 'vitals' | 'gust';
      readonly k: number;
      readonly ms: number;
    }
  | {
      readonly kind: 'fly';
      readonly slot: number;
      readonly from: { readonly x: number; readonly y: number } | null;
    }
  | { readonly kind: 'puff'; readonly slot: number };

export interface Juice {
  readonly heard: number;
  readonly then: number;
  readonly fired: number;
  readonly using: number | null;
  readonly flashing: Flashing;
  readonly hitting: Hitting;
  readonly cues: readonly Cue[];
}

const NONE: readonly Cue[] = [];

export const unjuiced = (at: number): Juice => ({
  heard: 0,
  then: at,
  fired: -Infinity,
  using: null,
  flashing: unflashed,
  hitting: unhit,
  cues: NONE,
});

export interface View {
  readonly w: number;
  readonly h: number;
  readonly k: number;
}

function answered(j: Juice, m: Moment, view: View, slots: number): Juice {
  const { w, h, k } = view,
    middle = { x: w / 2, y: h / 2 },
    above = 18 * k,
    at = j.then;
  const cue = (c: Cue): Juice => ({ ...j, cues: [...j.cues, c] });
  const flash = (
    into: Juice,
    f: Parameters<typeof flashOf>[1],
    strength = 1
  ) => {
    const { flashing, lit } = flashOf(into.flashing, f, strength, at);
    return {
      ...into,
      flashing,
      cues: lit ? [...into.cues, { kind: 'lit' as const, lit }] : into.cues,
    };
  };
  const vignette = (into: Juice, lit: Lit): Juice => ({
    ...into,
    cues: [...into.cues, { kind: 'lit', lit }],
  });
  const hit = (into: Juice, h: Hit): Juice => ({
    ...into,
    cues: [...into.cues, { kind: 'hit', hit: h }],
  });
  const figure = (
    into: Juice,
    ship: number,
    points: number,
    shield: boolean,
    kill: boolean,
    x: number,
    y: number
  ): Juice => {
    const { hitting, hit: h } = figured(
      into.hitting,
      ship,
      points,
      shield,
      kill,
      x,
      y,
      at
    );
    return h ? hit({ ...into, hitting }, h) : { ...into, hitting };
  };
  switch (m.kind) {
    case 'fired': {
      if (m.ship !== PLAYER_SHIP || j.then - j.fired < FIRED_APART) return j;
      const fired = flash({ ...j, fired: j.then }, SCREEN.fire.flash);
      return { ...fired, cues: [...fired.cues, { kind: 'kick' }] };
    }
    case 'struck': {
      const points = m.shield + m.hull;
      if (m.by === PLAYER_SHIP && m.ship !== PLAYER_SHIP) {
        const { cross, look: r } = DEALT[blowOf(m)];
        let next = hit(j, {
          kind: 'cross',
          mark: cross,
          x: middle.x,
          y: middle.y,
        });
        if (m.seen)
          next = figure(
            next,
            m.ship,
            points,
            m.hull <= 0,
            false,
            m.seen.x,
            m.seen.y - above
          );
        next = flash(next, r.flash, m.broke ? 1 : felt.dealt(points));
        return 'vignette' in r ? vignette(next, vignetteOf(r.vignette)) : next;
      }
      if (m.ship === PLAYER_SHIP && points > 0) {
        const r = { broke: SCREEN.shieldLost, hull: SCREEN.hurt, shield: null }[
          blowOf(m)
        ];
        const weight = m.broke ? 1 : felt.taken(points),
          whence = m.whence ?? m.bearing;
        let next = m.whence !== null ? hit(j, struckOn(m.whence, weight)) : j;
        if (r)
          next = vignette(
            flash(next, r.flash, weight),
            vignetteOf(r.vignette, weight, whence)
          );
        return { ...next, cues: [...next.cues, { kind: 'jolt' }] };
      }
      return j;
    }
    case 'sank': {
      if (m.by !== PLAYER_SHIP || m.ship === PLAYER_SHIP) return j;
      let next = hit(j, {
        kind: 'cross',
        mark: 'kill',
        x: middle.x,
        y: middle.y,
      });
      if (m.seen)
        next = figure(
          next,
          m.ship,
          0.0001,
          false,
          true,
          m.seen.x,
          m.seen.y - above
        );
      return flash(next, SCREEN.sink.flash);
    }
    case 'took': {
      if (m.ship !== PLAYER_SHIP) return j;
      let next =
        m.slot < slots ? cue({ kind: 'fly', slot: m.slot, from: m.seen }) : j;
      const r = clamp(rankOf(m.heal) + 1, 0, 4);
      if (PICKUP.flash[r] > 0)
        next = flash(next, {
          color: LIGHT.white,
          alpha: PICKUP.flash[r],
          decay: PICKUP.decay[r],
        });
      if (PICKUP.vignette[r] > 0)
        next = vignette(
          next,
          vignetteOf({
            color: LIGHT.gold,
            alpha: PICKUP.vignette[r],
            reach: 0.45,
            decay: PICKUP.fades[r],
          })
        );
      return next;
    }
    case 'mended': {
      if (m.ship !== PLAYER_SHIP) return j;
      const next = vignette(
        flash(j, SCREEN.repair.flash),
        vignetteOf(SCREEN.repair.vignette)
      );
      const cues: Cue[] = [
        ...next.cues,
        { kind: 'pop', part: 'vitals', k: 1.08, ms: 300 },
      ];
      if (j.using !== null && j.using < slots)
        cues.push({ kind: 'puff', slot: j.using });
      return { ...next, cues };
    }
    case 'gust': {
      if (m.ship !== PLAYER_SHIP) return j;
      const next = vignette(j, vignetteOf(SCREEN.gust.vignette));
      return {
        ...next,
        cues: [...next.cues, { kind: 'pop', part: 'gust', k: 1.2, ms: 300 }],
      };
    }
    default:
      return j;
  }
}

export function juiced(
  was: Juice,
  s: Status & { using?: { slot: number } | null },
  shown: boolean,
  at: number,
  view: View,
  slots: number
): Juice {
  const dt = Math.min(0.1, (at - was.then) / 1000);
  let j: Juice = { ...was, then: at, cues: NONE };
  for (const m of s.moments) {
    if (m.seq <= j.heard) continue;
    j = { ...j, heard: m.seq };
    if (shown) j = answered(j, m, view, slots);
  }
  return {
    ...j,
    using: s.using?.slot ?? j.using,
    hitting: hitsShown(j.hitting, shown),
    flashing: beating(
      j.flashing,
      dt,
      s.hullMax > 0 ? s.hull / s.hullMax : 1,
      shown && !s.sunk
    ),
  };
}

export function createJuice(body: HTMLElement, parts: Parts) {
  const flash = createFlash(body),
    hits = createHits(body);

  const pop = (el: HTMLElement, k: number, ms = 260) =>
    el.animate(
      [{ scale: '1' }, { scale: String(k), offset: 0.3 }, { scale: '1' }],
      {
        duration: ms,
        easing: 'cubic-bezier(.3,1.6,.5,1)',
        composite: 'replace',
      }
    );
  const jolt = (el: HTMLElement) =>
    el.animate(
      [
        { translate: '0 0' },
        { translate: '-4px 2px', offset: 0.15 },
        { translate: '3px -1px', offset: 0.45 },
        { translate: '-1px 0', offset: 0.75 },
        { translate: '0 0' },
      ],
      { duration: 250, easing: 'cubic-bezier(.2,.7,.3,1)' }
    );

  const kick = (el: HTMLElement) => {
    const { ms, ease, give, back } = MOTION.kick;
    el.animate(
      [
        { scale: '1', translate: '0 0' },
        { scale: String(give), translate: `${back}px ${back}px`, offset: 0.25 },
        { scale: '1', translate: '0 0' },
      ],
      { duration: ms, easing: ease, composite: 'replace' }
    );
  };
  const drop = (slot: HTMLElement) => {
    const { ms, drop: d, glint } = MOTION.pickup;
    slot.animate(
      [
        { translate: `0 ${-d}px`, scale: '1.12' },
        { translate: '0 0', scale: '0.94', offset: 0.45 },
        { translate: `0 ${-d * 0.25}px`, scale: '1.03', offset: 0.7 },
        { translate: '0 0', scale: '1' },
      ],
      { duration: ms, easing: 'ease-out' }
    );
    slot
      .querySelector('.glint')
      ?.animate(
        [{ opacity: 0 }, { opacity: 1, offset: 0.35 }, { opacity: 0 }],
        { duration: glint, delay: ms * 0.3, easing: 'ease-in-out' }
      );
  };
  const puff = (slot: HTMLElement) => {
    const { ms, ease, reach, motes } = MOTION.puff,
      size = 2 * reach + 20,
      c = size / 2;
    const away = Array.from({ length: motes }, (_, i) => {
      const a = (i / motes) * 2 * Math.PI + 0.4;
      return [Math.cos(a) * reach, Math.sin(a) * reach];
    });
    const el = svgNode(
      size,
      size,
      away
        .map(
          (_, i) =>
            `<circle cx="${c}" cy="${c}" r="${4 + (i % 3)}" fill="${INK.white}" stroke="${INK.green}" stroke-width="1.4" style="transform-box:fill-box;transform-origin:center"/>`
        )
        .join('')
    );
    el.style.cssText = `position:absolute;left:50%;top:50%;margin:${-c}px 0 0 ${-c}px;pointer-events:none`;
    slot.appendChild(el);
    el.querySelectorAll<SVGCircleElement>('circle').forEach((dot, i) => {
      const [x, y] = away[i];
      dot.animate(
        [
          { transform: 'translate(0px, 0px) scale(.6)', opacity: 0.95 },
          {
            transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(1.3)`,
            opacity: 0,
          },
        ],
        { duration: ms, easing: ease }
      ).onfinish = () => {
        if (i === motes - 1) el.remove();
      };
    });
  };

  const fly = (
    name: Glyph,
    from: { x: number; y: number } | null,
    slot: HTMLElement
  ) => {
    const there = boxOf(slot),
      home = boxOf(body),
      k = viewport().k;
    const to = {
      x: there.left - home.left + there.width / 2,
      y: there.top - home.top + there.height / 2,
    };
    const start = from ?? { x: home.width / 2, y: home.height * 0.6 };
    const el = svgNode(44, 44, glyph(name, 22, 22, 34));
    el.style.cssText = 'position:absolute;left:0;top:0;margin:-22px 0 0 -22px';
    body.appendChild(el);
    const at = (p: { x: number; y: number }, s: number) => ({
      transform: `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) scale(${(s * k).toFixed(3)})`,
    });
    const up = { x: start.x, y: start.y - 40 * k },
      all = (FLY.burst + FLY.flight) * 1000;
    const a = el.animate(
      [
        { ...at(start, FLY.scale[0]), opacity: 0 },
        {
          ...at(up, FLY.scale[1]),
          opacity: 1,
          offset: FLY.burst / (FLY.burst + FLY.flight),
        },
        { ...at(to, FLY.scale[2]), opacity: 1 },
      ],
      { duration: all, easing: 'cubic-bezier(.4,0,.6,1)' }
    );
    a.onfinish = () => {
      el.remove();
      drop(slot);
    };
  };

  const cued = (c: Cue) => {
    switch (c.kind) {
      case 'lit':
        return flash.light(c.lit);
      case 'hit':
        return hits.hit(c.hit);
      case 'kick':
        return kick(parts.fire);
      case 'jolt':
        return void jolt(parts.vitals);
      case 'pop':
        return void pop(parts[c.part], c.k, c.ms);
      case 'fly':
        return fly('heal', c.from, parts.slots[c.slot]);
      case 'puff':
        return puff(parts.slots[c.slot]);
    }
  };

  return {
    wake(el: HTMLElement) {
      pop(el, MOTION.wake.swell * 1.1, MOTION.wake.ms);
    },
    draw(was: Juice, j: Juice) {
      if (j.cues !== was.cues) j.cues.forEach(cued);
      hits.draw(was.hitting, j.hitting);
      flash.draw(was.flashing, j.flashing);
    },
  };
}
