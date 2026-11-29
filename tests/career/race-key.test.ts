import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  OFFSEASON_RACE,
  knowledgeYear,
  raceKey,
} from '../../src/career/race-key.ts';
import { LEAGUE } from '../../src/career/tuning.ts';

test('the off-season stop draws with race 11 and the next knowledge year', () => {
  assert.equal(OFFSEASON_RACE, LEAGUE.racesPerSeason + 1);
  assert.equal(raceKey({ race: 4, phase: 'lobby' }), 4);
  assert.equal(raceKey({ race: 4, phase: 'racing' }), 4);
  assert.equal(raceKey({ race: 10, phase: 'offseason' }), OFFSEASON_RACE);
  assert.equal(knowledgeYear({ season: 3, phase: 'lobby' }), 3);
  assert.equal(knowledgeYear({ season: 3, phase: 'racing' }), 3);
  assert.equal(knowledgeYear({ season: 3, phase: 'offseason' }), 4);
});
