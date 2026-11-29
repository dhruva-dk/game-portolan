import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hexToLinear } from '../../src/math/color.ts';
import { lookOf, checkedLivery } from '../../src/play/livery-look.ts';
import { rivalLivery } from '../../tools/play/rival-livery.ts';
import {
  COLORS,
  EMBLEMS,
  LIVERY,
  PATTERNS,
  type Livery,
} from '../../src/livery/livery.ts';
import { FLEET_SIZE } from '../../src/sim/tuning.ts';

const SEEDS = [0, 1, 7, 1234, 0xdeadbeef, 4105590181];
const every = (f: (l: Livery) => void) => {
  for (let dye = 0; dye < COLORS.length; dye++)
    for (let pattern = 0; pattern < PATTERNS.length; pattern++)
      f({ dye, pattern });
};

test('the set: sixteen dyes, three patterns; hers by default vermilion, plain', () => {
  assert.equal(COLORS.length, 16);
  assert.deepEqual([...PATTERNS], ['plain', 'band', 'stripes']);
  const chosen = lookOf(LIVERY);
  assert.deepEqual(chosen.sail, [...hexToLinear('#D2332A')]);
  assert.deepEqual(chosen.paint, chosen.sail);
  assert.equal(chosen.pattern, 'plain');
});

test("a livery's look: its dye as paint and canvas, its pattern; one past the set is hers by default", () => {
  every((l) => {
    const look = lookOf(l);
    assert.deepEqual(look.paint, COLORS[l.dye]);
    assert.deepEqual(look.sail, COLORS[l.dye]);
    assert.equal(look.pattern, PATTERNS[l.pattern]);
  });
  for (const bad of [
    { dye: -1, pattern: 0 },
    { dye: 16, pattern: 1 },
    { dye: 2.5, pattern: 1 },
    { dye: Number.NaN, pattern: 9 },
  ])
    assert.deepEqual(checkedLivery(bad).dye, LIVERY.dye);
  assert.deepEqual(checkedLivery({ dye: 3, pattern: 7 }), {
    dye: 3,
    pattern: 0,
  });
  assert.deepEqual(checkedLivery({ dye: 5, pattern: 2 }), {
    dye: 5,
    pattern: 2,
  });
});

test('the seed deals every bot its own from the set, the same every time for the same seed', () => {
  assert.deepEqual(
    [1, 2, 3, 4, 5, 6].map((id) => {
      const { dye, pattern } = rivalLivery(1234, id, LIVERY);
      return { dye, pattern };
    }),
    [
      { dye: 12, pattern: 1 },
      { dye: 4, pattern: 2 },
      { dye: 12, pattern: 2 },
      { dye: 12, pattern: 2 },
      { dye: 9, pattern: 2 },
      { dye: 5, pattern: 0 },
    ]
  );
  for (const seed of SEEDS)
    for (let id = 1; id < FLEET_SIZE.most; id++) {
      const a = rivalLivery(seed, id, LIVERY);
      assert.deepEqual(
        checkedLivery(a),
        a,
        `seed ${seed} ship ${id}: ${JSON.stringify(a)}`
      );
    }
  const fleet = (seed: number) =>
    Array.from({ length: FLEET_SIZE.most - 1 }, (_, i) =>
      rivalLivery(seed, i + 1, LIVERY)
    );
  assert.notDeepEqual(fleet(1), fleet(2));
});

test('never her dye: whatever she wears, no bot of any seed wears it', () => {
  every((chosen) => {
    for (const seed of SEEDS)
      for (let id = 1; id < FLEET_SIZE.most; id++)
        assert.notEqual(rivalLivery(seed, id, chosen).dye, chosen.dye);
  });
});

test('the fleet is dealt across the whole set: every other dye and every pattern at sea in a race', () => {
  every((chosen) => {
    const dyes = new Set<number>(),
      patterns = new Set<number>();
    for (let id = 1; id < FLEET_SIZE.most; id++) {
      const l = rivalLivery(1234, id, chosen);
      dyes.add(l.dye);
      patterns.add(l.pattern);
    }
    assert.equal(dyes.size, COLORS.length - 1);
    assert.equal(patterns.size, PATTERNS.length);
  });
  const counts = new Array<number>(COLORS.length).fill(0);
  for (let seed = 0; seed < 200; seed++)
    for (let id = 1; id < FLEET_SIZE.most; id++)
      counts[rivalLivery(seed, id, LIVERY).dye]++;
  const others = counts.slice(1),
    mean = others.reduce((a, b) => a + b) / others.length;
  assert.equal(counts[0], 0);
  for (const n of others)
    assert.ok(Math.abs(n / mean - 1) < 0.1, `${n} of ${mean}`);
});

test('her pattern moves no bot: only her dye is kept from them', () => {
  for (let id = 1; id < FLEET_SIZE.most; id++) {
    const a = rivalLivery(99, id, { dye: 0, pattern: 0 }),
      b = rivalLivery(99, id, { dye: 0, pattern: 2 });
    assert.deepEqual(a, b, 'her pattern does not move the bots');
  }
});

test('a look wears the emblem its livery carries, the one it is given otherwise, and none for an emblem out of the set', () => {
  assert.equal(lookOf({ dye: 2, pattern: 1, emblem: 7 }, 3).emblem, 7);
  assert.equal(lookOf({ dye: 2, pattern: 1 }, 3).emblem, 3);
  assert.equal(lookOf({ dye: 2, pattern: 1 }).emblem, -1);
  assert.equal(lookOf({ dye: 2, pattern: 1, emblem: 12 }).emblem, -1);
  const seen = new Set(
    Array.from({ length: 79 }, (_, i) => rivalLivery(99, i + 1, LIVERY).emblem)
  );
  assert.equal(seen.size, EMBLEMS);
});
