import { page } from '../ui/base/installed.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clean, host, quiet, run, seen, tap, taps } from '../ui/base/drive.ts';
import {
  recordingAudio,
  standInStage,
  type Heard,
  type Shown,
} from './scene.ts';
import { compose } from '../../src/app/compose.ts';
import { BACKUP_KEY, CAREER_KEY } from '../../src/app/save.ts';
import { memoryStore } from '../../tools/app/memory-store.ts';
import { rehearsed } from '../../tools/career/staging.ts';
import type { Store } from '../../src/app/settings-store.ts';

const kept = (): Store => {
  const entries = new Map<string, string>();
  return {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => void entries.set(key, value),
  };
};

const saved = JSON.stringify(rehearsed('x', 3));
const heard: Heard = [],
  reloads: string[] = [],
  stages: Shown[] = [];

await compose({
  host,
  store: memoryStore({ [CAREER_KEY]: saved, [BACKUP_KEY]: saved }),
  device: kept(),
  session: kept(),
  demo: false,
  random: () => 0.5,
  reload: () => void reloads.push('reload'),
  async stage(setup) {
    const shown = standInStage(setup.name, setup.seed);
    shown.bake();
    stages.push(shown);
    return shown.stage;
  },
  audio: () => recordingAudio(heard),
});

const layer = () => page.document.querySelector('.ui');
const shownScreens = () =>
  (layer()?.children ?? [])
    .filter((el) => !el.hidden && el.hasAttribute('data-ui'))
    .map((el) => el.getAttribute('data-ui'));

test('a saved career launches into the lobby on its next planet, under a cover that lifts', async () => {
  await quiet();
  await run(1000);
  await quiet();
  assert.equal(stages.length, 1);
  assert.equal(stages[0].stage.name, 'x/1/4');
  assert.ok(shownScreens().includes('lobby'));
  for (const name of ['team', 'ship', 'sponsors', 'sail'])
    assert.ok(taps().includes(name), `${name} among ${taps().join(' ')}`);
  assert.ok(seen('launched').startsWith('launched'));
  assert.ok(heard.some((h) => h.startsWith('level')));
});

test('a lobby screen opens from the lobby and closes back to it', async () => {
  await tap('team');
  await quiet();
  assert.ok(shownScreens().includes('team'));
  assert.ok(taps().includes('close'));
  await tap('close');
  await quiet();
  assert.ok(!shownScreens().includes('team'));
  assert.ok(taps().includes('sail'));
});

test('sail leaves the lobby and starts the race: the sea draws and its controls come up', async () => {
  const before = stages[0].drawn.length;
  await tap('sail');
  await quiet();
  await run(2000);
  await quiet();
  assert.ok(stages[0].drawn.length > before);
  assert.ok(taps().includes('pause'), taps().join(' '));
  assert.ok(!shownScreens().includes('lobby'));
  assert.deepEqual(reloads, []);
  assert.deepEqual(clean(), []);
});
