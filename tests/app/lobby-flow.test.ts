import { page } from '../ui/base/installed.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  clean,
  pinsFor,
  press,
  quiet,
  rested,
  run,
  seen,
  tap,
  taps,
} from '../ui/base/drive.ts';
import { home, lobbyOn } from './scene.ts';
import { recorded, rehearsed } from '../../tools/career/staging.ts';

const pinned = pinsFor(import.meta.url);
const { lobby } = await lobbyOn(recorded(rehearsed('x', 8)));

const FLOW = ['result', 'offseason', 'paper'];

const top = () =>
  page.document
    .querySelector('.ui')
    ?.children.filter(
      (el) =>
        !el.hidden &&
        !el.classList.contains('gone') &&
        FLOW.includes(el.getAttribute('data-ui') ?? '')
    )
    .at(-1) ?? null;

async function onward(): Promise<string> {
  if (taps().includes('continue')) {
    await tap('continue');
    return 'continue';
  }
  const el = top();
  if (!el) return 'none';
  await press(el);
  return el.getAttribute('data-ui') ?? '';
}

test('the season-end result shows from an unread race and rests', async () => {
  await rested();
  pinned('result', [seen('result')]);
  assert.deepEqual(clean(), []);
});

test('the result, the off-season pages and the paper step through by taps', async () => {
  const journal: string[] = [];
  for (let i = 0; i < 16; i++) {
    const by = await onward();
    if (by === 'none') break;
    await rested();
    journal.push(seen(`step ${i} by ${by}`));
    if (top()?.getAttribute('data-ui') === 'paper') break;
  }
  pinned('steps', journal);
});

test('the paper rests, then its links open and close', async () => {
  const journal: string[] = [];
  await run(3000);
  journal.push(seen('paper resting'));
  const link = taps().find((t) => /^link-/.test(t));
  if (link) {
    await tap(link);
    await quiet();
    journal.push(seen(`opened ${link}`));
  }
  await home(journal);
  pinned('paper', journal);
});

test('the paper leaves for the lobby by its continue', async () => {
  const journal: string[] = [];
  for (let i = 0; i < 4 && top(); i++) {
    journal.push(`by ${await onward()}`);
    await quiet();
    journal.push(seen(`left ${i}`));
  }
  assert.equal(top(), null);
  assert.deepEqual(clean(), []);
  pinned('lobby', journal);
  void lobby;
});
