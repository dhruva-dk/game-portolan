import '../ui/base/installed.ts';
import { test } from 'node:test';
import { pinsFor, quiet, run, seen, tap, taps } from '../ui/base/drive.ts';
import { home, lobbyOn } from './scene.ts';
import { rehearsed } from '../../tools/career/staging.ts';

const pinned = pinsFor(import.meta.url);
await lobbyOn(rehearsed('x', 3));

const PATHS = {
  paint: [
    'ship',
    'paint',
    'dye-3',
    'pattern-1',
    'emblem-4',
    'dye-3',
    'dye-15',
    'repaint',
    'dye-2',
  ],
  ship: [
    'ship',
    'build-0',
    'build-1',
    'focus',
    'next-stop',
    'prev-stop',
    'stop-3',
    'stop-3',
    'stop-6',
  ],
  team: [
    'team',
    'scout-designer',
    'card-driver',
    'large',
    'card-designer',
    'card-mechanic',
    'release',
    'release',
  ],
  deal: [
    'team',
    'deal-driver',
    'candidate-0',
    'approach-0',
    'candidate-1',
    'report-1',
    'large',
    'candidate-2',
  ],
  negotiation: [
    'team',
    'deal-driver',
    'negotiate-0',
    'wage-plus',
    'wage-plus',
    'fee-minus',
    'clause-plus',
    'clause-minus',
    'seasons-2',
    'offer',
    'fee-plus',
    'offer',
  ],
  sponsors: [
    'sponsors',
    'offer-0',
    'slot-1',
    'offer-1',
    'slot-0',
    'offer-2',
    'slot-2',
    'slot-1',
  ],
  planet: ['next', 'close', 'next'],
} as const;

for (const [name, path] of Object.entries(PATHS))
  test(`the ${name} answers each tap in its path, in motion and settled`, async () => {
    const journal: string[] = [];
    for (const want of path) {
      if (!taps().includes(want)) {
        journal.push(`no ${want}`);
        continue;
      }
      await tap(want);
      await run(60);
      journal.push(seen(`${want} moving`, { now: true }));
      await quiet();
      journal.push(seen(want));
    }
    await home(journal);
    pinned(name, journal);
  });
