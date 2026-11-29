import { page } from '../ui/base/installed.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  clean,
  pinsFor,
  press,
  quiet,
  run,
  seen,
  tap,
  tapped,
  taps,
} from '../ui/base/drive.ts';
import { home, lobbyOn, shut } from './scene.ts';
import { rehearsed } from '../../tools/career/staging.ts';

const pinned = pinsFor(import.meta.url);
const { lobby, raced } = await lobbyOn(rehearsed('x', 3));

test('the lobby draws from the career and settles with nothing left behind', () => {
  pinned('lobby', [seen('lobby')]);
  assert.deepEqual(clean(), []);
});

for (const opener of [
  'team',
  'ship',
  'sponsors',
  'opponents',
  'standing',
  'settings',
  'next',
])
  test(`${opener} opens from the lobby and closes by its cross`, async () => {
    const journal: string[] = [];
    await tap(opener);
    await quiet();
    journal.push(seen(`opened ${opener}`));
    journal.push(`closed by ${await shut()}`);
    await quiet();
    journal.push(seen('closed'));
    await home(journal);
    pinned(`open-${opener}`, journal);
  });

for (const opener of ['team', 'ship', 'settings', 'next'])
  for (const at of [0, 60, 150])
    test(`${opener} closed ${at} ms into opening, then reopened`, async () => {
      const journal: string[] = [];
      await tap(opener);
      await run(at);
      journal.push(`closed by ${await shut()}`);
      await quiet();
      journal.push(seen('after quick close'));
      if (taps().includes(opener)) await tap(opener);
      await quiet();
      journal.push(seen('reopened'));
      await home(journal);
      pinned(`quick-${opener}-${at}`, journal);
    });

for (const opener of ['team', 'ship', 'sponsors', 'settings'])
  test(`${opener} tapped twice in a row opens once`, async () => {
    const journal: string[] = [];
    const el = tapped(opener);
    await press(el, { hold: 40 });
    await run(40);
    await press(el, { hold: 40 });
    journal.push(seen('double tapped', { now: true }));
    await quiet();
    journal.push(seen('settled'));
    await home(journal);
    pinned(`double-${opener}`, journal);
  });

for (const [a, b] of [
  ['team', 'ship'],
  ['ship', 'sponsors'],
  ['settings', 'team'],
  ['standing', 'ship'],
])
  for (const at of [40, 150])
    test(`${a} then ${b} ${at} ms later`, async () => {
      const journal: string[] = [];
      const second = tapped(b);
      await tap(a);
      await run(at);
      await press(second);
      journal.push(seen('two opens', { now: true }));
      await quiet();
      journal.push(seen('settled'));
      await home(journal);
      pinned(`two-${a}-${b}-${at}`, journal);
    });

for (const [name, path] of [
  ['team-deal-negotiation', ['team', 'deal-driver', 'candidate-0', 'talk']],
  ['ship-paint', ['ship', 'paint']],
  ['opponents-sheet-card', ['opponents', 'row-2', 'card-driver']],
] as const)
  test(`deep: ${name}`, async () => {
    const journal: string[] = [];
    for (const want of path) {
      const hit = taps().find((t) => t === want);
      if (!hit) {
        journal.push(`no ${want}`);
        continue;
      }
      await tap(hit);
      await quiet();
      journal.push(seen(`open ${hit}`));
    }
    await home(journal);
    pinned(`deep-${name}`, journal);
  });

test('sail saves the race start, hands the career to the race and the lobby leaves only the ink defs', async () => {
  await tap('sail');
  await quiet();
  await run(500);
  assert.deepEqual(raced, ['racing']);
  const left = lobby.leave();
  await quiet();
  await left;
  assert.deepEqual(
    page.document.querySelector('.ui')?.children.map((el) => el.localName),
    ['svg']
  );
  assert.deepEqual(clean(), []);
});
