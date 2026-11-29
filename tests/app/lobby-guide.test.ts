import { page } from '../ui/base/installed.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  clean,
  pinsFor,
  quiet,
  rested,
  run,
  seen,
  tap,
  taps,
} from '../ui/base/drive.ts';
import { home, lobbyOn } from './scene.ts';
import { rehearsed } from '../../tools/career/staging.ts';

const pinned = pinsFor(import.meta.url);
await lobbyOn(rehearsed('x', 0));

const said = () =>
  page.document
    .querySelectorAll('[data-said]')
    .map((el) => el.getAttribute('data-said'));

async function heard(most = 20): Promise<string[]> {
  const lines: string[] = [];
  for (let i = 0; i < most && said().length === 0; i++) await run(500);
  return lines.concat(said() as string[]);
}

test('a first lobby says its first guide line once the room is still', async () => {
  const first = await heard();
  assert.ok(first.length > 0);
  pinned('first', [seen('first line', { now: true })]);
});

test('tapping the bubble moves the guide on, line by line, until it falls silent', async () => {
  const journal: string[] = [];
  for (let i = 0; i < 12 && taps().includes('bubble'); i++) {
    await tap('bubble');
    await quiet();
    journal.push(seen(`tapped ${i}`, { now: true }));
    await heard(4);
  }
  await rested();
  journal.push(seen('silent'));
  pinned('lines', journal);
});

test('a screen opened under a line, and closed again, leaves no bubble behind', async () => {
  const journal: string[] = [];
  await tap('team');
  await run(80);
  journal.push(seen('opening team', { now: true }));
  await quiet();
  journal.push(seen('team'));
  await home(journal);
  pinned('away', journal);
});

test('the guide button replays the lines and the replay can be walked through', async () => {
  const journal: string[] = [];
  await tap('guide');
  await quiet();
  journal.push(seen('replay', { now: true }));
  for (let i = 0; i < 12 && taps().includes('bubble'); i++) {
    await tap('bubble');
    await quiet();
    journal.push(seen(`replayed ${i}`, { now: true }));
    await heard(4);
  }
  await rested();
  journal.push(seen('replayed'));
  assert.deepEqual(clean(), []);
  pinned('replay', journal);
});
