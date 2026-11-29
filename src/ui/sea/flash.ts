import { clamp } from '../../math/scalar.ts';
import { INK, LIGHT } from '../draw/ink.ts';

export interface Flash {
  color: string;
  alpha: number;
  hold?: number;
  decay: number;
  mode?: 'add' | 'tint';
}
interface Vignette {
  color: string;
  alpha: number;
  reach: number;
  attack?: number;
  hold?: number;
  decay: number;
  aimed?: boolean;
}

export const SCREEN = {
  fire: { flash: { color: LIGHT.warm, alpha: 0.1, hold: 0.033, decay: 0.16 } },
  hit: { flash: { color: LIGHT.white, alpha: 0.08, decay: 0.12 } },
  shieldHit: { flash: { color: LIGHT.ice, alpha: 0.04, decay: 0.12 } },
  shieldBreak: {
    flash: { color: LIGHT.ice, alpha: 0.28, decay: 0.22 },
    vignette: { color: LIGHT.azure, alpha: 0.35, reach: 0.45, decay: 0.4 },
  },
  shieldLost: {
    flash: { color: LIGHT.ice, alpha: 0.22, decay: 0.25 },
    vignette: {
      color: LIGHT.azure,
      alpha: 0.55,
      reach: 0.55,
      hold: 0.08,
      decay: 0.6,
      aimed: true,
    },
  },
  hurt: {
    flash: {
      color: LIGHT.red,
      alpha: 0.14,
      hold: 0.02,
      decay: 0.3,
      mode: 'tint',
    },
    vignette: {
      color: INK.scarlet,
      alpha: 0.6,
      reach: 0.5,
      attack: 0.02,
      hold: 0.06,
      decay: 0.65,
      aimed: true,
    },
  },
  sink: { flash: { color: LIGHT.white, alpha: 0.2, decay: 0.3 } },
  gust: {
    vignette: { color: LIGHT.ice, alpha: 0.22, reach: 0.35, decay: 0.5 },
  },
  repair: {
    flash: { color: LIGHT.mint, alpha: 0.06, decay: 0.2 },
    vignette: { color: LIGHT.green, alpha: 0.18, reach: 0.4, decay: 0.5 },
  },
} as const satisfies Record<string, { flash?: Flash; vignette?: Vignette }>;

export const PICKUP = {
  flash: [0, 0, 0.05, 0.08, 0.14],
  decay: [0, 0, 0.18, 0.25, 0.4],
  vignette: [0, 0, 0, 0.2, 0.34],
  fades: [0, 0, 0, 0.5, 0.9],
} as const;

export const BIG = 3,
  SAFE = 0.12;

const LOW_HULL = {
  start: 0.3,
  floor: 0.05,
  bpm: [72, 128],
  color: INK.scarlet,
  rest: [0.1, 0.32],
  beat: [0.12, 0.28],
  reach: [0.42, 0.6],
  dub: 0.15,
  pulse: 0.12,
  lag: 0.18,
  rise: 2,
  fade: 9,
  gone: 0.001,
} as const;

const HELD_AT_MOST = 0.9;
const RIM = { attack: 0.03, aim: 55 } as const;

export const capped = (alpha: number, recent: number) =>
  alpha > SAFE && recent >= BIG ? SAFE : alpha;

export function heartbeat(t: number, bpm: number, dub: number): number {
  const p = ((t * bpm) / 60) % 1,
    pulse = (x: number) =>
      x >= 0 && x < LOW_HULL.pulse
        ? Math.sin((x / LOW_HULL.pulse) * Math.PI)
        : 0;
  return Math.max(pulse(p), pulse(p - LOW_HULL.lag) * dub);
}

export function lowHull(share: number): { k: number; bpm: number } {
  const k = clamp((LOW_HULL.start - share) / (LOW_HULL.start - LOW_HULL.floor));
  return {
    k: share > LOW_HULL.start || share <= 0 ? 0 : k,
    bpm: LOW_HULL.bpm[0] + (LOW_HULL.bpm[1] - LOW_HULL.bpm[0]) * k,
  };
}

export interface Flashing {
  readonly big: readonly number[];
  readonly beat: number;
  readonly low: number;
  readonly reached: number;
  readonly heart: string;
}

export const unflashed: Flashing = {
  big: [],
  beat: 0,
  low: 0,
  reached: -1,
  heart: '0',
};

export type Lit =
  | {
      readonly kind: 'flash';
      readonly tint: boolean;
      readonly color: string;
      readonly alpha: number;
      readonly offset: number;
      readonly all: number;
    }
  | {
      readonly kind: 'vignette';
      readonly background: string;
      readonly alpha: number;
      readonly attack: number;
      readonly hold: number;
      readonly all: number;
    };

export function flashOf(
  f: Flashing,
  flash: Flash,
  strength: number,
  at: number
): { flashing: Flashing; lit: Lit | null } {
  const t = at / 1000,
    big = f.big.filter((b) => b > t - 1);
  const kept = big.length === f.big.length ? f : { ...f, big };
  const alpha = capped(flash.alpha * strength, big.length);
  if (alpha <= 0) return { flashing: kept, lit: null };
  const hold = flash.hold ?? 0,
    all = (hold + flash.decay) * 1000;
  return {
    flashing: alpha > SAFE ? { ...kept, big: [...big, t] } : kept,
    lit: {
      kind: 'flash',
      tint: flash.mode === 'tint',
      color: flash.color,
      alpha,
      offset: Math.min(HELD_AT_MOST, (hold * 1000) / all),
      all,
    },
  };
}

export function vignetteOf(v: Vignette, strength = 1, bearing?: number): Lit {
  const aimed = v.aimed && bearing !== undefined;
  const cx = aimed ? 50 + Math.sin(bearing) * RIM.aim : 50,
    cy = aimed ? 50 - Math.cos(bearing) * RIM.aim : 50;
  const inner = Math.round((1 - v.reach) * 100);
  const attack = (v.attack ?? RIM.attack) * 1000,
    hold = (v.hold ?? 0) * 1000;
  return {
    kind: 'vignette',
    background: `radial-gradient(ellipse at ${cx.toFixed(0)}% ${cy.toFixed(0)}%, transparent ${inner}%, ${v.color} 135%)`,
    alpha: Math.min(1, v.alpha * strength),
    attack,
    hold,
    all: attack + hold + v.decay * 1000,
  };
}

export function beating(
  f: Flashing,
  dt: number,
  share: number,
  shown: boolean
): Flashing {
  const { k, bpm } = lowHull(shown ? share : 1);
  const low =
    k > f.low
      ? Math.min(k, f.low + dt * LOW_HULL.rise)
      : Math.max(k, f.low - dt / LOW_HULL.fade);
  if (low <= LOW_HULL.gone)
    return low === f.low && f.heart === '0' ? f : { ...f, low, heart: '0' };
  const beat = f.beat + dt,
    b = heartbeat(beat, bpm, LOW_HULL.dub),
    reach = LOW_HULL.reach[0] + (LOW_HULL.reach[1] - LOW_HULL.reach[0]) * low;
  const alpha =
    LOW_HULL.rest[0] +
    (LOW_HULL.rest[1] - LOW_HULL.rest[0]) * low +
    (LOW_HULL.beat[0] + (LOW_HULL.beat[1] - LOW_HULL.beat[0]) * low) * b;
  return {
    ...f,
    low,
    beat,
    reached: Math.round((1 - reach) * 100),
    heart: Math.min(1, alpha * low).toFixed(3),
  };
}

export function createFlash(parent: HTMLElement) {
  const layer = (css: string) => {
    const el = document.createElement('div');
    el.style.cssText = `position:absolute;inset:0;pointer-events:none;opacity:0;${css}`;
    parent.prepend(el);
    return el;
  };
  const wash = layer(''),
    tint = layer(''),
    rim = layer(''),
    heart = layer('');

  return {
    light(l: Lit) {
      if (l.kind === 'flash') {
        const el = l.tint ? tint : wash;
        el.style.background = l.color;
        el.animate(
          [
            { opacity: l.alpha },
            { opacity: l.alpha, offset: l.offset },
            { opacity: 0 },
          ],
          { duration: l.all, easing: 'ease-out' }
        );
        return;
      }
      rim.style.background = l.background;
      rim.animate(
        [
          { opacity: 0 },
          { opacity: l.alpha, offset: l.attack / l.all },
          { opacity: l.alpha, offset: (l.attack + l.hold) / l.all },
          { opacity: 0 },
        ],
        { duration: l.all, easing: 'ease-out' }
      );
    },
    draw(was: Flashing, f: Flashing) {
      if (f.reached !== was.reached)
        heart.style.background = `radial-gradient(ellipse at 50% 50%, transparent ${f.reached}%, ${LOW_HULL.color} 135%)`;
      if (f.heart !== was.heart) heart.style.opacity = f.heart;
    },
  };
}
