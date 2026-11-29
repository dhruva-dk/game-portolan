import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seaScreen, teamWon } from '../../src/app/race-phase.ts';

test("the sea's screen for the ear: sinking until the buttons are offered, sunk after; Settings from the pause", () => {
  const at = (
    phase: Parameters<typeof seaScreen>[0],
    o: Partial<Parameters<typeof seaScreen>[1]> = {}
  ) => seaScreen(phase, { offered: false, paused: 'playing', ...o });
  assert.equal(at('sailing'), 'match');
  assert.equal(at('sailing', { paused: 'paused' }), 'match');
  assert.equal(at('sailing', { paused: 'settings' }), 'settings');
  assert.equal(at('sunk'), 'sinking');
  assert.equal(at('sunk', { offered: true }), 'sunk');
  assert.equal(at('watching', { offered: true }), 'spectate');
  assert.equal(at('settling', { offered: true }), 'sunk');
  assert.equal(at('over', { offered: true }), 'sunk');
});

test('the salute is for your team taking the race: your ship first, or a teammate first while you watch', () => {
  const placed = (...places: number[]) => places.map((place) => ({ place }));
  const teams = [0, 1, 0, 1, 2];
  assert.equal(teamWon(placed(1, 2, 3, 4, 5), teams, 0), true);
  assert.equal(teamWon(placed(4, 2, 1, 3, 5), teams, 0), true);
  assert.equal(teamWon(placed(2, 1, 3, 4, 5), teams, 0), false);
  assert.equal(teamWon(placed(2, 3, 4, 5, 1), teams, 0), false);
  assert.equal(teamWon([], teams, 0), false);
});
