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
  tapped,
  taps,
} from '../ui/base/drive.ts';
import { lobbyOn } from './scene.ts';
import { recorded, rehearsed } from '../../tools/career/staging.ts';

const pinned = pinsFor(import.meta.url);
await lobbyOn(recorded(rehearsed('x', 8)), { settle: false });
await run(100);

test('the result flow tapped through every 90 ms, each tap held 30 ms, ends where the taps leave it, with nothing stuck', async () => {
  const journal: string[] = [];
  for (let i = 0; i < 12; i++) {
    const shown = page.document
      .querySelector('.ui')
      ?.children.filter((el) => !el.hidden && el.hasAttribute('data-ui'))
      .at(-1);
    const el = taps().includes('continue') ? tapped('continue') : shown;
    if (el) await press(el, { hold: 30 });
    await run(90);
    journal.push(seen(`tap ${i}`, { now: true }));
  }
  await quiet();
  journal.push(seen('settled'));
  await run(3000);
  journal.push(seen('later'));
  assert.deepEqual(
    clean().filter((x) => !x.startsWith('timer landed rest')),
    []
  );
  pinned('quick', journal);
});
