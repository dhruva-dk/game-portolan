import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  GUIDE_LINES,
  linesOf,
  withLinesRenamed,
} from '../../src/career/guide.ts';
import { lineOf } from '../../tools/career/lines.ts';
import { rehearsed } from '../../tools/career/staging.ts';
import {
  LINE_IDS,
  RENAMED_LINES,
  SAID,
  SPOKEN,
  keyOf,
} from '../../src/career/guide/said.ts';
import type { SeaFacts } from '../../src/career/guide/sea.ts';

const QUIET: SeaFacts = {
  live: false,
  sunk: false,
  offered: false,
  watching: false,
  time: 0,
  near: false,
  locked: false,
  sprint: false,
  refused: false,
  looped: false,
  crate: false,
  took: false,
  struck: false,
  healing: false,
  rare: false,
  closing: false,
  final: false,
  outside: false,
  wiped: false,
  wide: false,
  aground: false,
  smoking: false,
  rammed: false,
  cut: false,
};

test('a line asked for by its id is the line its table holds, said whether or not its facts call for it', () => {
  const called = new Set(linesOf('sea', QUIET).map((l) => l.key));
  let uncalled = 0;
  for (const line of GUIDE_LINES.sea) {
    const said = lineOf('sea', line.id, QUIET);
    assert.ok(said, line.id);
    assert.equal(said.key, keyOf('sea', line.id));
    assert.equal(said.says, line.says);
    assert.equal(said.closes, line.closes ?? null);
    if (!called.has(said.key)) uncalled++;
  }
  assert.ok(uncalled > 0, 'some lines are not called for by quiet facts');
  assert.equal(lineOf('sea', 'no such line', QUIET), null);
});

test('every screen says its lines under the ids the career knows, in the same order', () => {
  for (const screen of SPOKEN)
    assert.deepEqual(
      GUIDE_LINES[screen].map((line) => line.id),
      LINE_IDS[screen],
      screen
    );
});

test('a save from before the line ids were renamed hears the same lines: each old id becomes a line still said, in its place', () => {
  for (const [old, now] of RENAMED_LINES) {
    assert.equal(SAID.has(old), false, old);
    assert.equal(SAID.has(now), true, now);
  }
  const state = rehearsed('guide', 0),
    old = {
      ...state,
      seen: ['lobby.opening', 'team.uncleSeat', 'planet.berths'],
    };
  assert.deepEqual(withLinesRenamed(old), {
    ...state,
    seen: ['lobby.opening', 'team.standInSeat', 'planet.places'],
  });
  assert.deepEqual(withLinesRenamed(state), state);
});
