import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boltOf, boltStruck } from '../../src/render/sky/storm-bolt.ts';
import type { StormDraw } from '../../src/render/snapshot.ts';
import { R } from '../../src/math/sphere.ts';

const eye: [number, number, number] = [0, 0, R + 20];
const storm = (closing: boolean): StormDraw => ({
  center: [0, 0, 1],
  radius: 1,
  closing,
});

const quiet = (from: number) => {
  const probe = boltOf(false);
  for (let t = from; ; t += 0.05) {
    let dark = true;
    for (let s = t - 1.5; s < t + 1; s += 0.02) {
      boltStruck(probe, storm(false), s, eye, false);
      if (probe.flash.value > 0) dark = false;
    }
    if (dark) return t;
  }
};

test('a closing begun strikes at once at the edge nearest the eye; closing on, a pause and the first frame do not', () => {
  const bolt = boltOf(false);
  const lit = (t: number, closing: boolean) => {
    boltStruck(bolt, storm(closing), t, eye, false);
    return bolt.flash.value;
  };
  const t0 = quiet(10);
  assert.equal(lit(t0 - 1, true), 0, 'first frame: dark');
  for (let t = t0 - 1; t < t0; t += 1 / 30) lit(t, false);
  assert.equal(lit(t0, false), 0, 'held: dark');
  assert.ok(lit(t0 + 1 / 30, true) > 0, 'a closing begun: struck');
  let after = 0;
  for (let t = t0 + 2 / 30; t < t0 + 0.6; t += 1 / 30)
    after += lit(t, true) > 0 ? 1 : 0;
  assert.ok(after >= 3, `it flickers on: ${after} frames`);
  const t1 = quiet(t0 + 1);
  for (let t = t0 + 0.6; t < t1; t += 1 / 30) lit(t, true);
  assert.equal(lit(t1, true), 0, 'closing on: no second stroke');
  for (let k = 0; k < 90; k++) lit(t1 + 0.05, true);
  const t2 = quiet(t1 + 0.1);
  for (let t = t1 + 0.1; t < t2; t += 1 / 30) lit(t, true);
  assert.equal(lit(t2, true), 0, 'after a pause: none');
});

test('a new sea (the clock run back) strikes nothing, closing or not; its next closing does', () => {
  const bolt = boltOf(false);
  const lit = (t: number, closing: boolean) => {
    boltStruck(bolt, storm(closing), t, eye, false);
    return bolt.flash.value;
  };
  const t0 = quiet(40),
    t1 = quiet(10);
  for (let t = t0 - 1; t < t0; t += 1 / 30) lit(t, false);
  assert.equal(lit(t1, true), 0, 'a new sea, closing: dark');
  for (let t = t1; t < t1 + 0.6; t += 1 / 30)
    assert.equal(lit(t, true), 0, 'nor after');
  const t2 = quiet(t1 + 1);
  for (let t = t1 + 0.6; t < t2; t += 1 / 30) lit(t, false);
  assert.ok(lit(t2, true) > 0, 'its closing: struck');
});

test('the bolt is drawn over the whole planet never; held (?bolt), always', () => {
  const bolt = boltOf(false),
    held = boltOf(true);
  const t = quiet(10);
  boltStruck(bolt, storm(false), t - 1, eye, true);
  assert.equal(bolt.flash.value, 0);
  boltStruck(bolt, storm(true), t, eye, true);
  assert.equal(bolt.flash.value, 0, 'from over the whole planet: none');
  boltStruck(held, storm(false), t, eye, false);
  assert.ok(held.flash.value > 0);
});

test('the bolt, frame by frame to the bit: its flash, the eye inside and outside, closings begun and held, the clock run back', () => {
  let h = 0x811c9dc5;
  const f64 = new Float64Array(1),
    u32 = new Uint32Array(f64.buffer);
  const num = (x: number) => {
    f64[0] = x;
    for (const w of u32) h = Math.imul(h ^ w, 0x01000193) >>> 0;
  };
  const bolt = boltOf(false);
  const frame = (t: number, closing: boolean, a: number, out: number) => {
    const at: [number, number, number] = [
      Math.sin(a) * Math.sin(out),
      Math.cos(a) * Math.sin(out),
      Math.cos(out),
    ];
    boltStruck(
      bolt,
      storm(closing),
      t,
      [at[0] * (R + 20), at[1] * (R + 20), at[2] * (R + 20)],
      false
    );
    num(bolt.flash.value);
  };
  for (let f = 0; f < 3000; f++) {
    const t = f / 30;
    frame(
      t,
      Math.floor(t / 7) % 2 === 1,
      t * 0.3,
      0.6 + 0.8 * Math.sin(t * 0.11)
    );
  }
  for (let f = 0; f < 600; f++)
    frame(5 + f / 30, f > 200 && f < 400, f * 0.01, 1.4);
  assert.equal(h.toString(16).padStart(8, '0'), 'e543e695');
});
