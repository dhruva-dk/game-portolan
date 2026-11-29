const MULBERRY_STEP = 0x6d2b79f5;
const MULBERRY_FIRST = 15;
const MULBERRY_SECOND = 7;
const MULBERRY_ODD = 61;
const MULBERRY_LAST = 14;
const WORD_RANGE = 4294967296;
const GOLDEN = 0x9e3779b9;
const MURMUR_FIRST = 0x85ebca6b;
const SECOND_SALT = 0x632be5ab;
const MURMUR_SECOND = 0xc2b2ae35;
const HALF_WORD = 16;
const MURMUR_SHIFT = 13;

export const STRIDE = 7919;

export function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + MULBERRY_STEP) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> MULBERRY_FIRST), t | 1);
    t ^= t + Math.imul(t ^ (t >>> MULBERRY_SECOND), t | MULBERRY_ODD);
    return ((t ^ (t >>> MULBERRY_LAST)) >>> 0) / WORD_RANGE;
  };
}

export function hash(a: number, b: number): number {
  let h =
    Math.imul((a >>> 0) ^ GOLDEN, MURMUR_FIRST) ^
    Math.imul((b >>> 0) + SECOND_SALT, MURMUR_SECOND);
  h ^= h >>> HALF_WORD;
  h = Math.imul(h, MURMUR_FIRST);
  h ^= h >>> MURMUR_SHIFT;
  h = Math.imul(h, MURMUR_SECOND);
  return (h ^ (h >>> HALF_WORD)) >>> 0;
}

export const hash01 = (a: number, b: number) => hash(a, b) / WORD_RANGE;
