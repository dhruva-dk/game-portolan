import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ColorManagement, Vector3 } from 'three';
import {
  COLORS,
  DYES,
  LIVERY,
  MARKS,
  markOn,
} from '../../src/livery/livery.ts';

const lum = (c: readonly number[]) => {
  const k = ColorManagement.getLuminanceCoefficients(new Vector3());
  return k.x * c[0] + k.y * c[1] + k.z * c[2];
};
const contrast = (a: readonly number[], b: readonly number[]) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test('every dye has its marks in an ink that stands out on it: cream on the dark, tar on the light', () => {
  for (const d of DYES) {
    assert.deepEqual(d.mark, [...markOn(d.color)]);
    const c = contrast(d.color, d.mark);
    assert.ok(c >= 3, `${d.name}'s marks ${c.toFixed(2)} : 1`);
    const other = d.mark[0] === MARKS.light[0] ? MARKS.dark : MARKS.light;
    assert.ok(c >= contrast(d.color, other), `${d.name}: the other ink`);
  }
  const ink = (name: string) => DYES.find((d) => d.name === name)?.mark;
  for (const name of ['lemon', 'peach', 'chartreuse', 'rose', 'ochre'])
    assert.deepEqual(ink(name), [...MARKS.dark], name);
  for (const name of ['vermilion', 'oxblood', 'murrey', 'charcoal'])
    assert.deepEqual(ink(name), [...MARKS.light], name);
});

test('every dye has a name of its own, and its color is the set’s', () => {
  assert.equal(new Set(DYES.map((d) => d.name)).size, DYES.length);
  assert.deepEqual(
    DYES.map((d) => d.color),
    COLORS
  );
  assert.equal(DYES[LIVERY.dye].name, 'vermilion');
});
