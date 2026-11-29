import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BANDS,
  CASCADES,
  FETCH,
  PERIOD,
  SIZE,
} from '../../src/planet/sea/cascades.ts';
import { initialSpectrum, seaState } from '../../src/planet/sea/spectrum.ts';
import {
  createSwell,
  longModes,
  type Surface,
} from '../../src/planet/sea/swell.ts';
import { FREQUENCY, anchors, icosphere } from '../../src/planet/lattice.ts';
import { along, frameAt } from '../../src/math/sphere.ts';
import { fromLatLon } from '../../tools/math/lat-lon.ts';
import { createWind } from '../../src/planet/sky/wind.ts';

const all = anchors(icosphere(FREQUENCY), createWind(3), CASCADES[0]);
const open = () => -40;
const rms = (xs: number[]) =>
  Math.sqrt(xs.reduce((s, x) => s + x * x, 0) / xs.length);
const places = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    p: fromLatLon(Math.asin(2 * ((i * 0.618) % 1) - 1), i * 2.4),
    t: i * 1.37,
  }));

test('the modes kept hold nearly all the long waves', () => {
  for (const [wind, share] of [
    [7.6, 0.9],
    [10, 0.94],
    [15, 0.97],
  ]) {
    let total = 0;
    CASCADES.forEach((L, c) => {
      for (const v of initialSpectrum(
        SIZE,
        L,
        { wind, fetch: FETCH },
        c + 1,
        BANDS[c]
      ))
        total += v * v;
    });
    const m = longModes(wind);
    let kept = 0;
    for (let i = 0; i < m.length; i += 8)
      kept +=
        2 * (m[i + 4] ** 2 + m[i + 5] ** 2 + m[i + 6] ** 2 + m[i + 7] ** 2);
    assert.ok(kept / total > share, `wind ${wind}: ${kept / total}`);
  }
});

test('under a hull the kept modes read as all of them do, to a few centimeters', () => {
  const every = createSwell(all, open, 10, { count: Infinity }).at,
    kept = createSwell(all, open, 10).at;
  const err: number[] = [],
    height: number[] = [];
  for (const { p, t } of places(150)) {
    const f = frameAt(p);
    const under = [
      along(p, f.north, 10).p,
      along(p, f.north, -10).p,
      along(p, f.east, 3).p,
      along(p, f.east, -3).p,
    ];
    const mean = (s: Surface) => under.reduce((sum, q) => sum + s(q, t), 0) / 4;
    const truth = mean(every);
    err.push(truth - mean(kept));
    height.push(truth);
  }
  assert.ok(
    rms(err) < 0.1 && rms(err) < 0.2 * rms(height),
    `${rms(err)} m of ${rms(height)} m`
  );
});

test('the swell is as high as the sea state, repeats every PERIOD, and is cut by the depth', () => {
  const swell = createSwell(all, open, 10).at;
  const h = places(300).map(({ p, t }) => swell(p, t));
  assert.ok(
    Math.abs(rms(h) / (seaState(10, FETCH).hs / 4) - 0.95) < 0.12,
    `${rms(h)}`
  );
  for (const { p, t } of places(20))
    assert.ok(Math.abs(swell(p, t) - swell(p, t + PERIOD)) < 1e-6);
  const shallow = createSwell(all, () => -0.5, 10).at;
  for (const { p, t } of places(20)) {
    assert.ok(
      Math.abs(shallow(p, t)) <=
        Math.abs(swell(p, t)) * ((0.5 * 0.78) / seaState(10, FETCH).hs) + 0.05
    );
  }
});
