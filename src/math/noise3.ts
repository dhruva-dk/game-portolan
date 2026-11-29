import { random } from './random.ts';

const KNUTH = 2654435761;
const NOISE_SALT = 11;
const TABLE = 256;
const TABLE_MASK = 255;
const TWICE_TABLE = 512;
const GRADIENTS = 12;
const XYZ = 3;
const FADE_QUINTIC = 6;
const FADE_QUARTIC = 15;
const FADE_CUBIC = 10;
const FADE_SLOPE = 30;

const G = new Float64Array([
  1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0, 1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0,
  -1, 0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1,
]);

interface Noise3 {
  value(x: number, y: number, z: number): number;
  withGradient(x: number, y: number, z: number, grad: Float64Array): number;
}

export function createNoise3(seed: number): Noise3 {
  const rand = random(seed * KNUTH + NOISE_SALT);
  const p = new Uint8Array(TABLE).map((_, i) => i);
  for (let i = TABLE_MASK; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  const perm = new Uint8Array(TWICE_TABLE).map((_, i) => p[i & 255]);
  const gi = new Uint8Array(TWICE_TABLE).map(
    (_, i) => (perm[i] % GRADIENTS) * XYZ
  );

  function noise(
    x: number,
    y: number,
    z: number,
    grad: Float64Array | null
  ): number {
    const xf = Math.floor(x),
      yf = Math.floor(y),
      zf = Math.floor(z);
    const X = xf & TABLE_MASK,
      Y = yf & TABLE_MASK,
      Z = zf & TABLE_MASK;
    const fx = x - xf,
      fy = y - yf,
      fz = z - zf;
    const A = perm[X] + Y,
      B = perm[X + 1] + Y;
    const AA = perm[A] + Z,
      AB = perm[A + 1] + Z,
      BA = perm[B] + Z,
      BB = perm[B + 1] + Z;
    const a = gi[AA],
      b = gi[BA],
      c = gi[AB],
      d = gi[BB],
      e = gi[AA + 1],
      f = gi[BA + 1],
      g = gi[AB + 1],
      h = gi[BB + 1];
    const gx = fx - 1,
      gy = fy - 1,
      gz = fz - 1;
    const va = G[a] * fx + G[a + 1] * fy + G[a + 2] * fz;
    const vb = G[b] * gx + G[b + 1] * fy + G[b + 2] * fz;
    const vc = G[c] * fx + G[c + 1] * gy + G[c + 2] * fz;
    const vd = G[d] * gx + G[d + 1] * gy + G[d + 2] * fz;
    const ve = G[e] * fx + G[e + 1] * fy + G[e + 2] * gz;
    const vf = G[f] * gx + G[f + 1] * fy + G[f + 2] * gz;
    const vg = G[g] * fx + G[g + 1] * gy + G[g + 2] * gz;
    const vh = G[h] * gx + G[h + 1] * gy + G[h + 2] * gz;
    const u =
        fx * fx * fx * (fx * (fx * FADE_QUINTIC - FADE_QUARTIC) + FADE_CUBIC),
      v = fy * fy * fy * (fy * (fy * FADE_QUINTIC - FADE_QUARTIC) + FADE_CUBIC);
    const w =
      fz * fz * fz * (fz * (fz * FADE_QUINTIC - FADE_QUARTIC) + FADE_CUBIC);
    const k1 = vb - va,
      k2 = vc - va,
      k3 = ve - va;
    const k4 = va - vb - vc + vd,
      k5 = va - vc - ve + vg,
      k6 = va - vb - ve + vf;
    const k7 = -va + vb + vc - vd + ve - vf - vg + vh;
    const value =
      va +
      u * k1 +
      v * k2 +
      w * k3 +
      u * v * k4 +
      v * w * k5 +
      w * u * k6 +
      u * v * w * k7;
    if (grad) {
      const du = FADE_SLOPE * fx * fx * (fx - 1) * (fx - 1),
        dv = FADE_SLOPE * fy * fy * (fy - 1) * (fy - 1),
        dw = FADE_SLOPE * fz * fz * (fz - 1) * (fz - 1);
      for (let i = 0; i < XYZ; i++) {
        const ga = G[a + i],
          g1 = G[b + i] - ga,
          g2 = G[c + i] - ga,
          g3 = G[e + i] - ga;
        const g4 = ga - G[b + i] - G[c + i] + G[d + i],
          g5 = ga - G[c + i] - G[e + i] + G[g + i],
          g6 = ga - G[b + i] - G[e + i] + G[f + i];
        const g7 =
          -ga +
          G[b + i] +
          G[c + i] -
          G[d + i] +
          G[e + i] -
          G[f + i] -
          G[g + i] +
          G[h + i];
        grad[i] =
          ga +
          u * g1 +
          v * g2 +
          w * g3 +
          u * v * g4 +
          v * w * g5 +
          w * u * g6 +
          u * v * w * g7;
      }
      grad[0] += du * (k1 + v * k4 + w * k6 + v * w * k7);
      grad[1] += dv * (k2 + u * k4 + w * k5 + u * w * k7);
      grad[2] += dw * (k3 + v * k5 + u * k6 + u * v * k7);
    }
    return value;
  }

  return {
    value: (x, y, z) => noise(x, y, z, null),
    withGradient: (x, y, z, grad) => noise(x, y, z, grad),
  };
}
