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
  taps,
} from '../ui/base/drive.ts';
import { lobbyOn } from './scene.ts';
import { recorded, rehearsed } from '../../tools/career/staging.ts';

const pinned = pinsFor(import.meta.url);
const { lobby } = await lobbyOn(recorded(rehearsed('x', 9)), { settle: false });
lobby.open('offseason', { page: 1 });
await quiet();

test('the off-season opens on its first page and steps page by page to the lobby', async () => {
  const journal: string[] = [];
  journal.push(seen('page 1'));
  for (let i = 0; i < 10; i++) {
    const shown = page.document
      .querySelector('.ui')
      ?.children.filter((el) => !el.hidden && el.hasAttribute('data-ui'))
      .at(-1);
    if (!shown || shown.getAttribute('data-ui') === 'lobby') break;
    if (taps().includes('continue')) await tap('continue');
    else await press(shown);
    await quiet();
    journal.push(seen(`continued ${i}`));
  }
  await run(2000);
  journal.push(seen('rested'));
  assert.deepEqual(clean(), []);
  pinned('pages', journal);
});
