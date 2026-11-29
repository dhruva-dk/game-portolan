import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  YOU,
  runCareer,
  stateHash,
  type CareerRun,
  type Told,
} from '../../tools/career/career.ts';
import { runCareers } from '../../tools/career/pool.ts';

const SEED = 'test';

test('three races of a career, bots at every helm and real matches, sailed twice in parallel workers, end in the same state', async () => {
  const run: CareerRun = { seed: SEED, races: 3, standin: false, you: YOU };
  const [first, second] = await runCareers([run, run], 2);
  assert.equal(first.season, 1);
  assert.equal(first.race, 4);
  assert.equal(first.phase, 'lobby');
  assert.equal(first.lastRace?.race, 3);
  assert.deepEqual(second, first);
});

test('a full season with the stand-in, sailed twice, ends in the same state', () => {
  const run: CareerRun = { seed: SEED, races: 10, standin: true, you: YOU };
  const first = runCareer(run);
  const second = runCareer(run);
  assert.equal(first.phase, 'offseason');
  assert.equal(first.lastRace?.race, 10);
  assert.notEqual(first.lastOffseason, null);
  assert.deepEqual(second, first);
});

test('two stand-in seasons end in one known state, and each season tells what your team did', () => {
  const told: Told[] = [];
  const state = runCareer(
    { seed: SEED, races: 20, standin: true, you: YOU },
    (t) => told.push(t)
  );
  assert.equal(stateHash(state), '4efd3413');
  assert.deepEqual(
    told.flatMap((t) =>
      t.kind === 'season'
        ? [[t.figures.acted, t.figures.repossessions, t.figures.rivals]]
        : []
    ),
    [
      [{ hired: 38, built: 40, signed: 40 }, 0, 0],
      [{ hired: 39, built: 40, signed: 40 }, 0, 0],
    ]
  );
  assert.equal(told.filter((t) => t.kind === 'race').length, 20);
});
