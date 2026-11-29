import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bakeDue, createTables } from '../../src/render/sky/tables.ts';

test('the sky tables, frame by frame to the bit: the air baked a pass a frame unless it is the first, the view and the ambient baked when the sun moves or the air is done, the haze kept within its step', () => {
  const tables = createTables();
  const seen: unknown[] = [];
  let h = 0x811c9dc5;
  const f64 = new Float64Array(1),
    u32 = new Uint32Array(f64.buffer);
  const word = (n: number) => (h = Math.imul(h ^ (n >>> 0), 0x01000193) >>> 0);
  const num = (x: number) => {
    f64[0] = x;
    for (const w of u32) word(w);
  };
  const frame = (sunY: number, haze: number) => {
    const due = bakeDue(tables.bake, sunY, haze);
    word(due.length);
    for (const k of due) {
      if (!seen.includes(k)) seen.push(k);
      word(seen.indexOf(k));
    }
    num(tables.haze.value);
  };
  for (let f = 0; f < 400; f++)
    frame(Math.sin(f / 90), 1 + 0.2 * Math.sin(f / 37) + (f > 300 ? 0.5 : 0));
  for (let f = 0; f < 60; f++) frame(0.3, 1.004);
  for (let f = 0; f < 60; f++) frame(0.3 + f * 1e-5, 1.2);
  assert.equal(seen.length, 4);
  assert.equal(h.toString(16).padStart(8, '0'), 'a2145b89');
});
