import { test } from 'node:test';
import assert from 'node:assert/strict';
import { linearToSrgbRgb } from '../../src/math/color.ts';
import {
  CREAM,
  FOAM,
  SEA_DEEP,
  SEA_MIDDLE,
  SEA_SHALLOW,
  STORM,
} from '../../src/render/palette.ts';
import { COLORS } from '../../src/livery/livery.ts';
import type { Vec3 } from '../../src/math/sphere.ts';

function hsl(c: Vec3) {
  const s = linearToSrgbRgb(c);
  const hi = Math.max(...s),
    lo = Math.min(...s),
    l = (hi + lo) / 2,
    d = hi - lo;
  const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d > 0)
    h =
      hi === s[0]
        ? ((s[1] - s[2]) / d + 6) % 6
        : hi === s[1]
          ? (s[2] - s[0]) / d + 2
          : (s[0] - s[1]) / d + 4;
  return { h: h * 60, s: sat, l };
}
const apart = (a: Vec3, b: Vec3) => {
  const x = hsl(a),
    y = hsl(b);
  const p = (c: typeof x) => [
    c.s * (1 - Math.abs(2 * c.l - 1)) * Math.cos((c.h * Math.PI) / 180),
    c.s * (1 - Math.abs(2 * c.l - 1)) * Math.sin((c.h * Math.PI) / 180),
    c.l,
  ];
  const [u, v] = [p(x), p(y)];
  return Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]);
};

test('every dye stands apart from every other, and from the sea, the foam and the storm', () => {
  for (let i = 0; i < COLORS.length; i++) {
    for (let j = i + 1; j < COLORS.length; j++)
      assert.ok(
        apart(COLORS[i], COLORS[j]) > 0.15,
        `dyes ${i} and ${j}: ${apart(COLORS[i], COLORS[j]).toFixed(3)}`
      );
    for (const [name, c] of Object.entries({
      SEA_SHALLOW,
      SEA_MIDDLE,
      SEA_DEEP,
      FOAM,
      CREAM,
      STORM: STORM.lit,
    }))
      assert.ok(
        apart(COLORS[i], [...c]) > 0.18,
        `dye ${i} near ${name}: ${apart(COLORS[i], [...c]).toFixed(3)}`
      );
    const { h, s } = hsl(COLORS[i]);
    if (s > 0.2)
      assert.ok(h < 150 || h > 295, `dye ${i}'s hue ${h.toFixed(0)}°`);
  }
});
