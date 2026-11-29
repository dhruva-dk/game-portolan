const LEAST_FETCH = 50;
const HEIGHT_FETCH = 1.6e-3;
const HEIGHT_DEVELOPED = 0.21;
const PEAK_FETCH = 22;
const PEAK_DEVELOPED = 0.855;
const SIGMA_BELOW = 0.07;
const SIGMA_ABOVE = 0.09;
const PM_POWER = 5;
const PM_SHAPE = 1.25;
const PM_RATIO_POWER = 4;
const SPREAD_RISE_TO = 0.95;
const SPREAD_RISE_GAIN = 2.61;
const SPREAD_RISE_POWER = 1.3;
const SPREAD_FALL_TO = 1.6;
const SPREAD_FALL_GAIN = 2.28;
const SPREAD_TAIL_BASE = 10;
const SPREAD_TAIL_FLOOR = 0.4;
const SPREAD_TAIL_GAIN = 0.8393;
const SPREAD_TAIL_DECAY = 0.567;
const PEAK_REACH = 30;
const SPECTRUM_STEPS = 6000;
const SIGNIFICANT = 4;
const LIKENESS_MODES = 96;
const COX_MUNK_CALM = 0.003;
const COX_MUNK_WIND = 5.12e-3;
const WHITECAP_GAIN = 3.84e-6;
const WHITECAP_POWER = 3.41;
const QUANTILE_TAIL = 0.02425;
const MULBERRY_STEP = 0x6d2b79f5;
const MULBERRY_FIRST = 15;
const MULBERRY_SECOND = 7;
const MULBERRY_ODD = 61;
const MULBERRY_LAST = 14;
const WORD_RANGE = 4294967296;
const RGBA = 4;

export const G = 9.81;

export function seaState(wind: number, fetch: number) {
  const U = Math.max(wind, 0.5),
    F = Math.max(fetch, LEAST_FETCH);
  const hs = Math.min(
    HEIGHT_FETCH * U * Math.sqrt(F / G),
    (HEIGHT_DEVELOPED * U * U) / G
  );
  const peak = Math.max(
    PEAK_FETCH * Math.cbrt((G * G) / (U * F)),
    (PEAK_DEVELOPED * G) / U
  );
  return { hs, peak };
}

const GAMMA = 3.3;

function jonswap(w: number, peak: number): number {
  if (w <= 0) return 0;
  const sigma = w <= peak ? SIGMA_BELOW : SIGMA_ABOVE;
  const r = Math.exp(-((w - peak) ** 2) / (2 * sigma * sigma * peak * peak));
  return (
    ((G * G) / w ** PM_POWER) *
    Math.exp(-PM_SHAPE * (peak / w) ** PM_RATIO_POWER) *
    GAMMA ** r
  );
}

export function spread(w: number, peak: number, theta: number): number {
  const x = w / peak;
  const beta =
    x < SPREAD_RISE_TO
      ? SPREAD_RISE_GAIN * x ** SPREAD_RISE_POWER
      : x < SPREAD_FALL_TO
        ? SPREAD_FALL_GAIN * x ** -SPREAD_RISE_POWER
        : SPREAD_TAIL_BASE **
          (-SPREAD_TAIL_FLOOR +
            SPREAD_TAIL_GAIN * Math.exp(-SPREAD_TAIL_DECAY * Math.log(x * x)));
  const t = Math.atan2(Math.sin(theta), Math.cos(theta));
  const sech = 1 / Math.cosh(beta * t);
  return (beta / (2 * Math.tanh(beta * Math.PI))) * sech * sech;
}

function scale(hs: number, peak: number): number {
  let sum = 0;
  const top = peak * PEAK_REACH,
    steps = SPECTRUM_STEPS,
    dw = top / steps;
  for (let i = 1; i <= steps; i++) sum += jonswap(i * dw, peak) * dw;
  return (hs / SIGNIFICANT) ** 2 / sum;
}

export interface Sea {
  wind: number;
  fetch: number;
}

export function spectrum(sea: Sea): (kx: number, kz: number) => number {
  const { hs, peak } = seaState(sea.wind, sea.fetch);
  const alpha = scale(hs, peak);
  return (kx, kz) => {
    const k = Math.hypot(kx, kz);
    if (k === 0) return 0;
    const w = Math.sqrt(G * k);
    return (
      (alpha *
        jonswap(w, peak) *
        spread(w, peak, Math.atan2(kz, kx)) *
        (0.5 * Math.sqrt(G / k))) /
      k
    );
  };
}

type Band = [number, number];

const banded =
  (S: (kx: number, kz: number) => number, [lo, hi]: Band) =>
  (kx: number, kz: number) => {
    const k = Math.hypot(kx, kz);
    return k >= lo && k < hi ? S(kx, kz) : 0;
  };

export function meanSquareSlope(
  N: number,
  L: number,
  sea: Sea,
  band: Band
): number {
  const S = banded(spectrum(sea), band),
    dk = (2 * Math.PI) / L;
  let sum = 0;
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const kx = (x - N / 2) * dk,
        kz = (y - N / 2) * dk;
      sum += (kx * kx + kz * kz) * S(kx, kz) * dk * dk;
    }
  return sum;
}

export function likeness(
  N: number,
  L: number,
  sea: Sea,
  band: Band,
  modes = LIKENESS_MODES
): (x: number, z: number) => number {
  const S = banded(spectrum(sea), band),
    dk = (2 * Math.PI) / L;
  const all: [number, number, number][] = [];
  let total = 0;
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const kx = (x - N / 2) * dk,
        kz = (y - N / 2) * dk;
      const s = (S(kx, kz) + S(-kx, -kz)) / 2;
      if (s > 0) all.push([kx, kz, s]);
      total += s;
    }
  const top = all.sort((a, b) => b[2] - a[2]).slice(0, modes);
  return (x, z) => {
    let sum = 0;
    for (const [kx, kz, s] of top) sum += s * Math.cos(kx * x + kz * z);
    return total > 0 ? sum / total : 0;
  };
}

export const coxMunk = (wind: number) => COX_MUNK_CALM + COX_MUNK_WIND * wind;

export const whitecaps = (wind: number) =>
  Math.min(WHITECAP_GAIN * Math.max(wind, 0) ** WHITECAP_POWER, 0.5);

const CENTRAL_TOP = [
  -39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269,
  -30.66479806614716, 2.506628277459239,
];

const CENTRAL_BOTTOM = [
  -54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972,
  -13.28068155288572,
];

const TAIL_TOP = [
  -0.007784894002430293, -0.3223964580411365, -2.400758277161838,
  -2.549732539343734, 4.374664141464968, 2.938163982698783,
];

const TAIL_BOTTOM = [
  0.007784695709041462, 0.3224671290700398, 2.445134137142996,
  3.754408661907416,
];

export function normalQuantile(p: number): number {
  const a = CENTRAL_TOP,
    b = CENTRAL_BOTTOM,
    c = TAIL_TOP,
    d = TAIL_BOTTOM;
  const lo = QUANTILE_TAIL;
  if (p < lo) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  if (p > 1 - lo) return -normalQuantile(1 - p);
  const q = p - 0.5,
    r = q * q;
  return (
    ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) *
      q) /
    (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
  );
}

function normals(seed: number) {
  let s = seed >>> 0;
  const uniform = () => {
    s = (s + MULBERRY_STEP) >>> 0;
    let t = Math.imul(s ^ (s >>> MULBERRY_FIRST), 1 | s);
    t = (t + Math.imul(t ^ (t >>> MULBERRY_SECOND), MULBERRY_ODD | t)) ^ t;
    return (((t ^ (t >>> MULBERRY_LAST)) >>> 0) + 0.5) / WORD_RANGE;
  };
  return () =>
    Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform());
}

export function initialSpectrum(
  N: number,
  L: number,
  sea: Sea,
  seed = 1,
  band: Band = [0, Infinity]
): Float32Array {
  const S = banded(spectrum(sea), band),
    dk = (2 * Math.PI) / L,
    gauss = normals(seed);
  const h0 = new Float64Array(N * N * 2);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const a = (dk * Math.sqrt(S((x - N / 2) * dk, (y - N / 2) * dk))) / 2;
      h0[(y * N + x) * 2] = gauss() * a;
      h0[(y * N + x) * 2 + 1] = gauss() * a;
    }
  const out = new Float32Array(N * N * RGBA);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = y * N + x,
        j = ((N - y) % N) * N + ((N - x) % N);
      out[i * 4] = h0[i * 2];
      out[i * 4 + 1] = h0[i * 2 + 1];
      out[i * 4 + 2] = h0[j * 2];
      out[i * 4 + 3] = -h0[j * 2 + 1];
    }
  return out;
}
