import type { Vec3 } from './sphere.ts';

const TABLE_BITS = 12;
const KEY_WORDS = 6;
const XYZ = 3;
const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;
const HALF_WORD = 16;

export function remembered(
  read: (p: Vec3) => number,
  bits = TABLE_BITS
): (p: Vec3) => number {
  const size = 1 << bits,
    mask = size - 1;
  const keys = new Uint32Array(size * KEY_WORDS),
    held = new Uint8Array(size),
    values = new Float64Array(size);
  const word = new Float64Array(XYZ),
    half = new Uint32Array(word.buffer);
  return (p) => {
    word[0] = p[0];
    word[1] = p[1];
    word[2] = p[2];
    let h = FNV_OFFSET;
    for (let i = 0; i < KEY_WORDS; i++) h = Math.imul(h ^ half[i], FNV_PRIME);
    const at = (h ^ (h >>> HALF_WORD)) & mask,
      k = at * KEY_WORDS;
    if (
      held[at] &&
      keys[k] === half[0] &&
      keys[k + 1] === half[1] &&
      keys[k + 2] === half[2] &&
      keys[k + 3] === half[3] &&
      keys[k + 4] === half[4] &&
      keys[k + 5] === half[5]
    )
      return values[at];
    const v = read(p);
    for (let i = 0; i < KEY_WORDS; i++) keys[k + i] = half[i];
    held[at] = 1;
    values[at] = v;
    return v;
  };
}
