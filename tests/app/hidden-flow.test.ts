import { page } from '../ui/base/installed.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  away,
  clean,
  look,
  pinsFor,
  press,
  quiet,
  rested,
  run,
  seen,
  tap,
  taps,
} from '../ui/base/drive.ts';
import { lobbyOn } from './scene.ts';
import { recorded, rehearsed } from '../../tools/career/staging.ts';

const AWAY = 6000;
const pinned = pinsFor(import.meta.url);
await lobbyOn(recorded(rehearsed('x', 8)), { settle: false });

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

async function hiddenAndBack(
  label: string
): Promise<{ journal: string[]; hidden: string[] }> {
  const journal = [seen(`${label} hiding`, { now: true })];
  const { hidden, back } = await away(AWAY);
  journal.push(...hidden, '-- back', ...back, seen('back', { now: true }));
  await rested();
  journal.push(seen('rested'));
  assert.deepEqual(clean(), []);
  return { journal, hidden };
}

test('a result page landing when the page hides rests while hidden and says its line once back', async () => {
  await run(600);
  assert.deepEqual(look().timers, ['landed rest']);
  const { journal, hidden } = await hiddenAndBack('result landing');
  assert.deepEqual(hidden, ['[timer] fire landed rest']);
  assert.deepEqual(look().bubbles, ['result.placing']);
  pinned('result', journal);
});

test('the paper tossed just before the page hides is gone when the page is back, and the lobby says its line', async () => {
  for (let i = 0; i < 16 && top()?.getAttribute('data-ui') !== 'paper'; i++) {
    if (taps().includes('continue')) await tap('continue');
    else {
      const el = top();
      if (!el) break;
      await press(el);
    }
    await rested();
  }
  await run(2500);
  await quiet();
  await tap('continue');
  await run(120);
  assert.ok(look().leftover.some((x) => x.includes('tossed')));
  const { journal } = await hiddenAndBack('paper mid-toss');
  assert.equal(top(), null);
  assert.deepEqual(look().bubbles, ['lobby.opening']);
  pinned('paper', journal);
});
