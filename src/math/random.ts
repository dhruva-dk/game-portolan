import { HEX_RADIX } from './color.ts';

const MULBERRY_FIRST = 15;
const MULBERRY_SECOND = 7;
const MULBERRY_ODD = 61;
const MULBERRY_LAST = 14;
const GOLDEN = 0x9e3779b9;
const SECOND_SALT = 0x632be5ab;
const MURMUR_SECOND = 0xc2b2ae35;
const MURMUR_SHIFT = 13;
const WORD_HEX_DIGITS = 8;

export const MULBERRY_STEP = 0x6d2b79f5;
export const WORD_RANGE = 4294967296;
export const HALF_WORD = 16;
export const MURMUR_FIRST = 0x85ebca6b;
export const GOLDEN_PRIME = 0x9e3779b1;
export const FNV_OFFSET = 0x811c9dc5;
export const FNV_PRIME = 0x01000193;

export const STRIDE = 7919;

export function mulberry(a: number): number {
  let t = Math.imul(a ^ (a >>> MULBERRY_FIRST), a | 1);
  t ^= t + Math.imul(t ^ (t >>> MULBERRY_SECOND), t | MULBERRY_ODD);
  return (t ^ (t >>> MULBERRY_LAST)) >>> 0;
}

export function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + MULBERRY_STEP) >>> 0;
    return mulberry(a) / WORD_RANGE;
  };
}

export const fnv = (h: number, word: number) => Math.imul(h ^ word, FNV_PRIME);

export const hashText = (h: number) =>
  (h >>> 0).toString(HEX_RADIX).padStart(WORD_HEX_DIGITS, '0');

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
