import type { Race, Status } from '../../play/status.ts';
import { clamp } from '../../math/scalar.ts';
import { pressable } from '../widgets/button.ts';
import { clock } from '../base/time-text.ts';
import { stormMark } from '../draw/glyphs.ts';
import { portrait, standInPortrait } from '../draw/gull.ts';
import { MOTION } from '../base/tokens.ts';
import {
  INK,
  PAPER,
  WASH,
  figure,
  glyph,
  paperDisc,
  r2,
  slip,
  svgNode,
} from '../draw/ink.ts';

const READINGS = {
  h: 34,
  gap: 5,
  clock: 66,
  afloat: 52,
  sea: 70,
  wing: 64,
  pause: 15,
  glyph: 18,
  figure: 20,
  at: 13,
  text: 25,
} as const;

export const seaShown = (share: number) => {
  const p = clamp(share) * 100;
  return p < 10 ? `${p.toFixed(1)}%` : `${Math.round(p)}%`;
};

export const seaTenths = (share: number) => Math.round(clamp(share) * 1000);

type Wingman = { id: number; share: number; sunk: boolean };

export function wingmanOf(race: Race | null): Wingman | null {
  const m = race?.mates[0];
  if (!m) return null;
  return {
    id: m.id,
    share: m.hullMax > 0 ? clamp(m.hull / m.hullMax) : 0,
    sunk: m.hull <= 0,
  };
}

function layout(wing: boolean) {
  const { gap, clock: c, afloat, sea, wing: w, pause } = READINGS;
  const x = { clock: 0, afloat: c + gap, sea: c + afloat + 2 * gap, wing: 0 };
  x.wing = x.sea + sea + gap;
  const button = (wing ? x.wing + w : x.wing - gap) + gap + pause + 1;
  return { x, button, width: button + pause + 2 };
}

export interface Readings {
  readonly portrait: number | null;
  readonly wing: boolean | null;
  readonly built: number;
  readonly second: number;
  readonly time: string;
  readonly near: boolean | null;
  readonly closing: boolean;
  readonly afloat: number;
  readonly percent: number;
  readonly sea: string;
  readonly popped: number;
  readonly pops: number;
  readonly heard: number;
  readonly flinches: number;
  readonly mate: number;
  readonly wingShare: number;
  readonly wingSunk: boolean | null;
}

export const unread: Readings = {
  portrait: null,
  wing: null,
  built: 0,
  second: -1,
  time: '',
  near: null,
  closing: false,
  afloat: -1,
  percent: -1,
  sea: '',
  popped: -Infinity,
  pops: 0,
  heard: 0,
  flinches: 0,
  mate: -1,
  wingShare: -1,
  wingSunk: null,
};

const rebuilt = (r: Readings, wing: boolean): Readings => ({
  ...r,
  wing,
  built: r.built + 1,
  second: -1,
  afloat: -1,
  percent: -1,
  wingShare: -1,
  near: null,
  wingSunk: null,
});

export const portraited = (r: Readings, seed: number | null): Readings =>
  seed === r.portrait
    ? r
    : r.wing === null
      ? { ...r, portrait: seed }
      : rebuilt({ ...r, portrait: seed }, r.wing);

export function read(was: Readings, s: Status, at: number): Readings {
  const w = wingmanOf(s.race);
  let r =
    was.wing === null || (w !== null) !== was.wing
      ? rebuilt(was, w !== null)
      : was;
  const t = Math.ceil(s.storm),
    near = s.closing || s.storm < 30;
  if (near !== r.near || t !== r.second)
    r = {
      ...r,
      closing: near !== r.near ? s.closing : r.closing,
      time: clock(s.storm),
      near,
      second: t,
    };
  if (s.afloat !== r.afloat) r = { ...r, afloat: s.afloat };
  const p = seaTenths(s.sea);
  if (p !== r.percent) {
    const pops =
      r.percent >= 0 && p > r.percent && at - r.popped > MOTION.sea.apart;
    r = {
      ...r,
      percent: p,
      sea: seaShown(s.sea),
      ...(pops && { popped: at, pops: r.pops + 1 }),
    };
  }
  let heard = r.heard,
    flinches = 0;
  for (const m of s.moments) {
    if (m.seq <= heard) continue;
    heard = m.seq;
    if (w && m.kind === 'struck' && m.ship === w.id && m.shield + m.hull > 0)
      flinches++;
  }
  if (heard !== r.heard || flinches > 0)
    r = { ...r, heard, flinches: r.flinches + flinches };
  if (!w) return r;
  if (w.id !== r.mate) r = { ...r, mate: w.id, wingSunk: null };
  const share = r2(w.share);
  if (share !== r.wingShare) r = { ...r, wingShare: share };
  if (w.sunk !== r.wingSunk) r = { ...r, wingSunk: w.sunk };
  return r;
}

export function createReadings(host: HTMLElement, act: { pause(): void }) {
  const part = <T extends Element>(id: string) =>
    host.firstElementChild?.querySelector<T>(`#${id}`) ?? null;

  function build(withWing: boolean, seed: number | null) {
    const { x, button, width } = layout(withWing),
      R = READINGS,
      cy = R.h / 2,
      h = R.h - 4;
    const { wing: wx } = x,
      r = 12,
      fx = wx + 16,
      size = 2 * r + 2,
      bar = { x: wx + 32, w: R.wing - 38 };
    const chip = withWing
      ? `<g id="r-wing">${slip(wx, 2, R.wing, h)}` +
        `<clipPath id="r-wing-clip"><circle cx="${fx}" cy="${cy}" r="${r}"/></clipPath>` +
        `<g id="r-wing-face" class="face"><circle cx="${fx}" cy="${cy}" r="${r}" fill="${WASH.sea}"/>` +
        `<g clip-path="url(#r-wing-clip)"><g transform="translate(${fx - size / 2} ${cy - size / 2 + 1})">${seed === null ? standInPortrait(size) : portrait(seed, size)}</g></g>` +
        `<circle cx="${fx}" cy="${cy}" r="${r}" fill="none" stroke="${INK.iron}" stroke-width="1.2"/></g>` +
        `<rect x="${bar.x}" y="${cy - 4.5}" width="${bar.w}" height="9" fill="${PAPER}" stroke="${INK.iron}" stroke-width=".9"/>` +
        `<rect id="r-wing-fill" class="wing-fill" x="${bar.x + 1.5}" y="${cy - 3}" width="${bar.w - 3}" height="6" fill="${WASH.umber}" opacity=".88"/>` +
        `<g id="r-wing-cross" class="cross">${glyph('cross', fx, cy, 24, { ink: 'rubric' })}</g>` +
        '</g>'
      : '';
    const reading = (at: number, w: number, mark: string, id: string) =>
      slip(at + 1, 2, w, h) +
      mark +
      `<g id="${id}">${figure(at + R.text, cy, '', R.figure, { anchor: 'start' })}</g>`;
    host.replaceChildren(
      svgNode(
        width,
        R.h,
        reading(x.clock, R.clock, '<g id="r-storm"></g>', 'r-time') +
          reading(
            x.afloat,
            R.afloat,
            glyph('ship', x.afloat + R.at, cy, R.glyph),
            'r-afloat'
          ) +
          reading(
            x.sea,
            R.sea,
            glyph('territory', x.sea + R.at, cy, R.glyph + 1),
            'r-sea'
          ) +
          chip +
          `<g id="r-pause">${paperDisc(button, cy, R.pause)}${glyph('pause', button, cy, 14)}</g>`
      )
    );
    host.style.width = `${width}px`;
    host.style.height = `${READINGS.h}px`;
    pressable(part<SVGGElement>('r-pause'), () => act.pause(), 'pause');
  }

  const text = (id: string, value: string, fill?: string) => {
    const t = part<SVGTextElement>(id)?.querySelector('text');
    if (!t) return;
    t.textContent = value;
    if (fill) t.setAttribute('fill', fill);
  };

  const flinch = () => {
    const { ms, turn, shift } = MOTION.flinch;
    part<SVGGElement>('r-wing-face')?.animate(
      [
        { transform: 'none' },
        {
          transform: `translate(${-shift}px, ${shift / 2}px) rotate(${-turn}deg)`,
          offset: 0.2,
        },
        {
          transform: `translate(${shift / 2}px, 0) rotate(${turn / 2}deg)`,
          offset: 0.55,
        },
        { transform: 'none' },
      ],
      { duration: ms, easing: 'ease-out' }
    );
  };

  return (before: Readings, r: Readings) => {
    const fresh = r.built !== before.built,
      was = fresh ? rebuilt(before, r.wing ?? false) : before;
    if (fresh) build(r.wing ?? false, r.portrait);
    if (r.near !== null && (r.near !== was.near || r.second !== was.second)) {
      if (r.near !== was.near) {
        const g = part<SVGGElement>('r-storm');
        if (g)
          g.innerHTML = glyph(
            stormMark(r.closing),
            READINGS.at + 1,
            READINGS.h / 2,
            READINGS.glyph + 2,
            { ink: r.near ? 'storm' : 'iron' }
          );
      }
      text('r-time', r.time, r.near ? INK.storm : INK.iron);
    }
    if (r.afloat !== was.afloat) text('r-afloat', String(r.afloat));
    if (r.percent !== was.percent) {
      text('r-sea', r.sea);
      if (r.pops !== was.pops)
        part<SVGGElement>('r-sea')?.animate(
          [
            { transform: 'scale(1)' },
            { transform: `scale(${MOTION.sea.pop})`, fill: INK.green },
            { transform: 'scale(1)' },
          ],
          { duration: MOTION.sea.ms, easing: MOTION.sea.ease }
        );
    }
    for (let i = was.flinches; i < r.flinches; i++) flinch();
    if (r.wingShare !== was.wingShare && r.wingShare >= 0) {
      const fill = part<SVGRectElement>('r-wing-fill');
      if (fill) fill.style.transform = `scaleX(${r.wingShare})`;
    }
    if (r.wingSunk !== was.wingSunk && r.wingSunk !== null)
      part<SVGGElement>('r-wing')?.classList.toggle('sunk', r.wingSunk);
  };
}
