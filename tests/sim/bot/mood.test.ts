import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshMemory, sank, shot } from '../../../src/sim/bot/bot.ts';
import { DEFAULT_BRAIN, FIGHTING } from '../../../src/sim/bot/tuning.ts';
import { aggroOf, type Ctx } from '../../../src/sim/bot/context.ts';
import { mood } from '../../../src/sim/bot/fight.ts';
import { driver } from '../../../src/sim/bot/driver.ts';
import { fromLatLon } from '../../../tools/math/lat-lon.ts';
import { TENS } from '../setups.ts';

const ctx = (m = freshMemory(7, fromLatLon(0.1, 0.2))): Ctx => ({
  own: null as never,
  others: [],
  sea: null as never,
  m,
  b: DEFAULT_BRAIN,
  t: driver(TENS),
  foe: null,
  foeD: Infinity,
  seed: 7,
});

test('a mood stands at its temper till something befalls it', () => {
  const c = ctx();
  mood(c, 10);
  assert.equal(c.m.heat, 0);
  assert.equal(aggroOf(c), c.t.aggro);
});

test('a hundred hit points taken cool it; a ship sunk warms it; both settle back by half each `settle` s', () => {
  const c = ctx(shot(freshMemory(7, fromLatLon(0.1, 0.2)), 3, 100));
  mood(c, 0);
  assert.ok(Math.abs(c.m.heat + FIGHTING.hurt) < 1e-12);
  assert.equal(c.m.hurt, 0);
  mood(c, FIGHTING.settle);
  assert.ok(Math.abs(c.m.heat + FIGHTING.hurt / 2) < 1e-12);
  c.m = sank(c.m);
  mood(c, 0);
  assert.ok(Math.abs(c.m.heat - (FIGHTING.won - FIGHTING.hurt / 2)) < 1e-12);
});

test('its mood keeps within its band of its temper, and its aggro within 0..1', () => {
  const c = ctx(shot(freshMemory(7, fromLatLon(0.1, 0.2)), 3, 1000));
  mood(c, 0);
  assert.equal(c.m.heat, -FIGHTING.band);
  assert.ok(aggroOf(c) >= 0);
  for (let i = 0; i < 10; i++) c.m = sank(c.m);
  mood(c, 0);
  assert.equal(c.m.heat, FIGHTING.band);
  assert.ok(aggroOf(c) <= 1);
});
