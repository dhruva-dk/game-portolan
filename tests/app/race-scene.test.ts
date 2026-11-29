import { page } from '../ui/base/installed.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canvasCalls, fingerprint } from '../ui/base/dom.ts';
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
import { lobbyOn } from './scene.ts';
import { runRace } from '../../src/app/race-scene.ts';
import { rehearsed } from '../../tools/career/staging.ts';

const pinned = pinsFor(import.meta.url);
const { scene, lobby, racers } = await lobbyOn(rehearsed('x', 3));
await tap('sail');
await quiet();
const marked: string[] = [],
  ended: { forfeited: boolean; ships: number }[] = [];
let ending: (() => Promise<void>) | null = null;
const racing = runRace(scene.services, racers[0], {
  lobbyGone: lobby.leave(),
  seen: () => marked,
  mark: (id) => void marked.push(id),
  ended: (end) => {
    ended.push({ forfeited: end.forfeited, ships: end.result.ships.length });
    ending = end.settle;
  },
});
await racing;
await quiet();
await run(2000);

const drawn = () => scene.drawn.length;

async function drawings(ms = 500): Promise<string[]> {
  const canvases = page.document.querySelectorAll('canvas');
  const from = canvases.map((c) => canvasCalls(c).length);
  await run(ms);
  return canvases
    .map((c, i) => canvasCalls(c).slice(from[i]))
    .filter((calls) => calls.length > 0)
    .map(
      (calls) => `canvas ${calls.length} ${fingerprint(JSON.stringify(calls))}`
    );
}

test('the race comes in under the veil once the lobby has gone and the sea draws', async () => {
  assert.ok(drawn() > 0);
  pinned('begun', [seen('sailing', { now: true }), ...(await drawings())]);
});

test('pause opens the sheet, settings and back come and go, resume lets the sea run', async () => {
  const journal: string[] = [];
  await tap('pause');
  await quiet();
  journal.push(seen('paused'));
  await tap('settings');
  await quiet();
  journal.push(seen('settings'));
  await tap('leftHanded');
  await quiet();
  journal.push(seen('left handed'));
  await tap('back');
  await quiet();
  journal.push(seen('back'));
  await tap('resume');
  await quiet();
  journal.push(seen('resumed', { now: true }));
  pinned('pause', journal);
});

test('the map opens over the sea, draws the globe and closes', async () => {
  const journal: string[] = [];
  const map = page.document.querySelector('.piece.top.right');
  assert.ok(map);
  await press(map);
  await quiet();
  journal.push(seen('map', { now: true }));
  journal.push(...(await drawings()));
  const shut = page.document.querySelector('[data-close]');
  assert.ok(shut);
  await press(shut);
  await quiet();
  journal.push(seen('closed', { now: true }));
  pinned('map', journal);
});

test('a hidden page pauses the race without a tap', async () => {
  page.hide(true);
  await run(500);
  page.hide(false);
  await quiet();
  const journal = [seen('back from hidden')];
  await tap('resume');
  await quiet();
  journal.push(seen('resumed', { now: true }));
  pinned('hidden', journal);
});

test('forfeit from the pause, tapped twice, sinks the ship, the result settles the sea and the race ends as forfeited, leaving nothing behind', async () => {
  const journal: string[] = [];
  await tap('pause');
  await quiet();
  await tap('forfeit');
  await quiet();
  journal.push(seen('armed'));
  await run(600);
  await tap('forfeit');
  await quiet();
  journal.push(seen('forfeited', { now: true }));
  for (let i = 0; i < 20 && !taps().includes('settle'); i++) await run(500);
  journal.push(seen('offered', { now: true }));
  await tap('settle');
  for (let i = 0; i < 120 && ended.length === 0; i++) await run(500);
  assert.deepEqual(
    ended.map((e) => e.forfeited),
    [true]
  );
  const held = ending?.();
  await rested();
  await held;
  journal.push(seen('ended'), ...clean());
  pinned('forfeit', journal);
});
