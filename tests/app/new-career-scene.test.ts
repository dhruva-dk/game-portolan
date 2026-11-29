import { page } from '../ui/base/installed.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  clean,
  pinsFor,
  rested,
  run,
  seen,
  tap,
  taps,
} from '../ui/base/drive.ts';
import { sceneOn } from './scene.ts';
import { FIRST_PLANET, type Begun } from '../../src/app/launch.ts';
import { runNewCareer } from '../../src/app/new-career-scene.ts';

const pinned = pinsFor(import.meta.url);
const scene = await sceneOn(FIRST_PLANET, {
  two: false,
  kept: false,
  baked: false,
});
const started: Begun[] = [];
let readied = 0;
runNewCareer(scene.services, null, {
  ready: async () => void readied++,
  started: (b) => void started.push(b),
  closed: () => assert.fail('a first career has no way back'),
});

test('nothing shows until the stage is baked, then the new career sheet arrives', async () => {
  await run(500);
  const before = seen('unbaked', { now: true });
  scene.bake();
  await rested();
  assert.equal(readied, 1);
  pinned('arrived', [before, seen('arrived')]);
});

test('the die rolls a seed, quick rolls settle, and a first career offers no back', async () => {
  const journal: string[] = [];
  assert.ok(!taps().includes('back'));
  await tap('roll');
  await rested();
  journal.push(seen('rolled'));
  await tap('roll');
  await run(60);
  await tap('roll');
  await rested();
  journal.push(seen('rolled twice quickly'));
  pinned('roll', journal);
});

test('a dye, a pattern and an emblem each repaint the ship and the sheet', async () => {
  const journal: string[] = [];
  for (const t of ['dye-3', 'pattern-1', 'emblem-2']) {
    await tap(t);
    await rested();
    journal.push(seen(`picked ${t}`));
  }
  pinned('livery', journal);
});

test('start, tapped twice, begins the career once and the sheet rests for the reload, with nothing moving', async () => {
  await tap('start');
  await run(40);
  await tap('start');
  await rested();
  assert.equal(started.length, 1);
  pinned('started', [
    `${started[0].state.phase} ${started[0].options.seed}`,
    seen('started'),
    ...clean(),
  ]);
  void page;
});
