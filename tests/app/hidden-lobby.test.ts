import { page } from '../ui/base/installed.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  away,
  clean,
  look,
  pinsFor,
  quiet,
  rested,
  run,
  seen,
  tap,
  taps,
} from '../ui/base/drive.ts';
import { lobbyOn } from './scene.ts';
import { runRace } from '../../src/app/race-scene.ts';
import { rehearsed } from '../../tools/career/staging.ts';

const AWAY = 6000;
const pinned = pinsFor(import.meta.url);
const { scene, lobby, racers } = await lobbyOn(rehearsed('x', 0));

const said = () =>
  page.document
    .querySelectorAll('[data-said]:not(.folding)')
    .map((el) => el.getAttribute('data-said'));

test('a line due on a sheet still moving when the page hides comes once the page is back and the sheet has landed', async () => {
  for (let i = 0; i < 20 && !taps().includes('bubble'); i++) await run(500);
  await tap('bubble');
  await run(800);
  await tap('team');
  await run(100);
  const journal = [seen('team opening', { now: true })];
  const { hidden, back } = await away(AWAY);
  assert.ok(!hidden.some((l) => l.startsWith('[guide] says')));
  journal.push(...hidden, '-- back', ...back, seen('back', { now: true }));
  for (let i = 0; i < 10 && said().length === 0; i++) await run(100);
  assert.deepEqual(said(), ['team.seats']);
  await quiet();
  journal.push(seen('line'));
  assert.deepEqual(clean(), []);
  pinned('team', journal);
});

test('at sea a lingering line folds and the next is said while the page is hidden, so the page comes back to the next line', async () => {
  await tap('close');
  await rested();
  await tap('sail');
  await quiet();
  const marked: string[] = [];
  await runRace(scene.services, racers[0], {
    lobbyGone: lobby.leave(),
    seen: () => marked,
    mark: (id) => void marked.push(id),
    ended: () => undefined,
  });
  await quiet();
  for (let i = 0; i < 40 && said().length === 0; i++) await run(250);
  await run(1000);
  assert.deepEqual(said(), ['sea.steer']);
  const journal = [seen('line up', { now: true })];
  const { hidden, back } = await away(AWAY);
  assert.ok(hidden.includes('[guide] folds sea.steer'));
  assert.ok(hidden.includes('[guide] says sea.fire'));
  assert.deepEqual(look().bubbles, ['sea.fire']);
  journal.push(...hidden, '-- back', ...back, seen('back', { now: true }));
  await quiet();
  assert.deepEqual(marked, ['sea.steer']);
  assert.deepEqual(clean(), []);
  pinned('sea', journal);
});
