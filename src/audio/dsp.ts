import { random } from '../math/random.ts';

const DECIBEL_BASE = 10;
const AMPLITUDE_DB = 20;
const BELOW_NYQUIST = 0.49;
const SHELF_DB = 40;
const BUTTERWORTH_Q = 0.707;
const BIQUAD_WORDS = 5;
const SWEEP_EVERY = 16;
const SEED_BITS = 31;
const BROWN_KEEP = 0.985;
const BROWN_STEP = 0.15;
const DETUNE = 0.01;
const T60_AMPLITUDE_RATIO = 1000;
const PHASE_SPREAD = 0.3;
const MODE_TAIL = 1.2;
const SLIP_JITTER = 0.25;
const SLIP_LEAST = 0.6;
const SLIP_SPREAD = 0.4;
const BUBBLE_BUNCHING = 1.6;
const BUBBLE_LIFE = 0.015;
const BUBBLE_LIFE_SPREAD = 0.04;
const BUBBLE_LEAST = 0.4;
const BUBBLE_SPREAD = 0.6;
const BUBBLE_RISE = 0.6;
const BUBBLE_DECAY = 0.4;
const BUBBLE_ATTACK = 0.002;
const BUBBLE_TAIL = 2.2;
const CRACKLE_GRAIN = 0.004;
const FINISH_ATTACK = 0.0015;
const FINISH_RELEASE = 0.02;
const DC_HZ = 5;
const PEAK = 0.9;

export type Samples = Float32Array<ArrayBuffer>;

export interface Take {
  x: Samples;
  rate: number;
  r: () => number;
}

export const take = (seconds: number, rate: number, seed: number): Take => ({
  x: new Float32Array(Math.ceil(seconds * rate)),
  rate,
  r: random(seed),
});

export const db = (d: number) => DECIBEL_BASE ** (d / AMPLITUDE_DB);

type Shape =
  | 'lowpass'
  | 'highpass'
  | 'bandpass'
  | 'peak'
  | 'lowshelf'
  | 'highshelf';

function design(
  c: Float64Array,
  shape: Shape,
  f: number,
  q: number,
  gain: number,
  rate: number
) {
  const w = (2 * Math.PI * Math.min(f, rate * BELOW_NYQUIST)) / rate,
    cos = Math.cos(w),
    sin = Math.sin(w);
  const alpha = sin / (2 * q),
    A = DECIBEL_BASE ** (gain / SHELF_DB);
  let b0 = 0,
    b1 = 0,
    b2 = 0,
    a0 = 1,
    a1 = 0,
    a2 = 0;
  if (shape === 'lowpass')
    [b0, b1, b2, a0, a1, a2] = [
      (1 - cos) / 2,
      1 - cos,
      (1 - cos) / 2,
      1 + alpha,
      -2 * cos,
      1 - alpha,
    ];
  else if (shape === 'highpass')
    [b0, b1, b2, a0, a1, a2] = [
      (1 + cos) / 2,
      -(1 + cos),
      (1 + cos) / 2,
      1 + alpha,
      -2 * cos,
      1 - alpha,
    ];
  else if (shape === 'bandpass')
    [b0, b1, b2, a0, a1, a2] = [
      alpha,
      0,
      -alpha,
      1 + alpha,
      -2 * cos,
      1 - alpha,
    ];
  else if (shape === 'peak')
    [b0, b1, b2, a0, a1, a2] = [
      1 + alpha * A,
      -2 * cos,
      1 - alpha * A,
      1 + alpha / A,
      -2 * cos,
      1 - alpha / A,
    ];
  else {
    const s = shape === 'lowshelf' ? 1 : -1,
      r = 2 * Math.sqrt(A) * alpha;
    b0 = A * (A + 1 - s * (A - 1) * cos + r);
    b1 = s * 2 * A * (A - 1 - s * (A + 1) * cos);
    b2 = A * (A + 1 - s * (A - 1) * cos - r);
    a0 = A + 1 + s * (A - 1) * cos + r;
    a1 = -s * 2 * (A - 1 + s * (A + 1) * cos);
    a2 = A + 1 + s * (A - 1) * cos - r;
  }
  c[0] = b0 / a0;
  c[1] = b1 / a0;
  c[2] = b2 / a0;
  c[3] = a1 / a0;
  c[4] = a2 / a0;
}

type Hz = number | ((t: number) => number);

export function filter(
  t: Take,
  shape: Shape,
  f: Hz,
  q = BUTTERWORTH_Q,
  gain = 0,
  from = 0,
  to = t.x.length
) {
  const c = new Float64Array(BIQUAD_WORDS),
    x = t.x;
  let x1 = 0,
    x2 = 0,
    y1 = 0,
    y2 = 0;
  if (typeof f === 'number') design(c, shape, f, q, gain, t.rate);
  for (let i = from; i < to; i++) {
    if (typeof f !== 'number' && (i - from) % SWEEP_EVERY === 0)
      design(c, shape, f(i / t.rate), q, gain, t.rate);
    const v = x[i],
      y = c[0] * v + c[1] * x1 + c[2] * x2 - c[3] * y1 - c[4] * y2;
    x2 = x1;
    x1 = v;
    y2 = y1;
    y1 = y;
    x[i] = y;
  }
  return t;
}

export function mix(t: Take, layer: Take, at = 0, gain = 1) {
  const o = Math.round(at * t.rate);
  for (let i = 0; i < layer.x.length && o + i < t.x.length; i++)
    if (o + i >= 0) t.x[o + i] += layer.x[i] * gain;
  return t;
}

export const layer = (t: Take, seconds = t.x.length / t.rate): Take =>
  take(seconds, t.rate, Math.floor(t.r() * 2 ** SEED_BITS));

export function noise(t: Take, env: (s: number) => number = () => 1) {
  for (let i = 0; i < t.x.length; i++)
    t.x[i] += (t.r() * 2 - 1) * env(i / t.rate);
  return t;
}

export function brown(t: Take, env: (s: number) => number = () => 1) {
  let y = 0;
  for (let i = 0; i < t.x.length; i++) {
    y = BROWN_KEEP * y + (t.r() * 2 - 1) * BROWN_STEP;
    t.x[i] += y * env(i / t.rate);
  }
  return t;
}

export function modes(
  t: Take,
  list: readonly (readonly [number, number, number])[],
  at = 0,
  detune = DETUNE
) {
  const o = Math.round(at * t.rate);
  for (const [f, t60, a] of list) {
    const hz = f * (1 + (t.r() * 2 - 1) * detune),
      k = Math.log(T60_AMPLITUDE_RATIO) / t60,
      phase = t.r() * PHASE_SPREAD;
    const n = Math.min(t.x.length - o, Math.ceil(t60 * MODE_TAIL * t.rate));
    for (let i = 0; i < n; i++) {
      const s = i / t.rate;
      t.x[o + i] +=
        a * Math.exp(-k * s) * Math.sin(2 * Math.PI * hz * s + phase);
    }
  }
  return t;
}

export function tone(
  t: Take,
  f: (s: number) => number,
  env: (s: number) => number,
  at = 0,
  seconds = t.x.length / t.rate - at
) {
  const o = Math.round(at * t.rate),
    n = Math.min(t.x.length - o, Math.ceil(seconds * t.rate));
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const s = i / t.rate;
    phase += (2 * Math.PI * f(s)) / t.rate;
    t.x[o + i] += Math.sin(phase) * env(s);
  }
  return t;
}

export function slips(
  t: Take,
  rate: (s: number) => number,
  env: (s: number) => number,
  at: number,
  seconds: number,
  jitter = SLIP_JITTER
) {
  let s = 0;
  while (s < seconds) {
    const i = Math.round((at + s) * t.rate);
    if (i >= t.x.length) break;
    t.x[i] +=
      env(s) * (SLIP_LEAST + SLIP_SPREAD * t.r()) * (t.r() < 0.5 ? -1 : 1);
    s += (1 + (t.r() * 2 - 1) * jitter) / Math.max(1, rate(s));
  }
  return t;
}

export function bubbles(
  t: Take,
  count: number,
  at: number,
  spread: number,
  low: number,
  high: number,
  gain: number
) {
  for (let b = 0; b < count; b++) {
    const when = at + spread * t.r() ** BUBBLE_BUNCHING,
      f0 = low + (high - low) * t.r(),
      life = BUBBLE_LIFE + BUBBLE_LIFE_SPREAD * t.r(),
      a = gain * (BUBBLE_LEAST + BUBBLE_SPREAD * t.r());
    tone(
      t,
      (s) => f0 * (1 + (s / life) * BUBBLE_RISE),
      (s) =>
        a *
        Math.exp(-s / (life * BUBBLE_DECAY)) *
        Math.min(1, s / BUBBLE_ATTACK),
      when,
      life * BUBBLE_TAIL
    );
  }
  return t;
}

export function crackle(
  t: Take,
  count: number,
  at: number,
  spread: number,
  gain: number,
  grain = CRACKLE_GRAIN
) {
  for (let k = 0; k < count; k++) {
    const when = at + spread * t.r() ** 2,
      a = gain * t.r(),
      o = Math.round(when * t.rate),
      n = Math.ceil(grain * t.rate * (0.5 + t.r()));
    for (let i = 0; i < n && o + i < t.x.length; i++)
      t.x[o + i] += a * (t.r() * 2 - 1) * (1 - i / n);
  }
  return t;
}

export function echoes(
  t: Take,
  list: readonly (readonly [number, number])[]
): Take {
  const wet = layer(t);
  for (const [d, g] of list) {
    const o = Math.round(d * t.rate);
    for (let i = 0; i + o < t.x.length; i++) wet.x[i + o] += t.x[i] * g;
  }
  return wet;
}

export function saturate(t: Take, drive: number) {
  const k = Math.tanh(drive);
  for (let i = 0; i < t.x.length; i++) t.x[i] = Math.tanh(t.x[i] * drive) / k;
  return t;
}

export function finish(
  t: Take,
  attack = FINISH_ATTACK,
  release = FINISH_RELEASE
) {
  const x = t.x,
    n = x.length,
    k = 1 - (2 * Math.PI * DC_HZ) / t.rate;
  const a = Math.max(1, Math.round(attack * t.rate)),
    r = Math.max(1, Math.round(release * t.rate));
  let x1 = 0,
    y1 = 0;
  for (let i = 0; i < n; i++) {
    const y = x[i] - x1 + k * y1;
    x1 = x[i];
    y1 = y;
    x[i] = y * Math.min(1, i / a, (n - 1 - i) / r);
  }
  return t;
}

export function normal(t: Take, peak = PEAK) {
  let m = 0;
  for (let i = 0; i < t.x.length; i++) m = Math.max(m, Math.abs(t.x[i]));
  if (m > 0) for (let i = 0; i < t.x.length; i++) t.x[i] *= peak / m;
  return t;
}

export const ar = (a: number, tau: number) => (s: number) =>
  s < a ? s / a : Math.exp(-(s - a) / tau);
export const fall =
  (tau: number, at = 0) =>
  (s: number) =>
    s < at ? 0 : Math.exp(-(s - at) / tau);
export const swell = (up: number, end: number, down: number) => (s: number) =>
  s < up
    ? 0.5 - 0.5 * Math.cos((Math.PI * s) / up)
    : s > end
      ? 0
      : s > end - down
        ? 0.5 + 0.5 * Math.cos((Math.PI * (s - end + down)) / down)
        : 1;
