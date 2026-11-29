import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lapped } from '../../tools/sim/step.ts';
import { record } from '../../tools/sim/log.ts';
import { watch } from '../../tools/sim/metrics.ts';
import { STILL } from '../../tools/sim/still.ts';
import type { Lines } from '../../tools/out.ts';
import { SECOND, crowded, fighting, smallSea, waters } from './small.ts';
import { TENS } from './setups.ts';

const kept = (into: unknown[]): Lines => ({
  write: (value) => void into.push(value),
  count: () => into.length,
  close: () => undefined,
});

const digest = (value: unknown) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 8);

interface Sailed {
  events: { type: string }[];
  ships: unknown[];
  kept: { invariants: unknown; cost: Record<string, unknown> };
  account: unknown;
}

function sailed(seconds: number): Sailed {
  const m = crowded(smallSea(31, () => TENS, { teams: 6, storm: fighting })),
    events: { type: string }[] = [],
    ships: unknown[] = [];
  const log = record(
      m.view,
      m.state,
      (p) => -waters.depth(p),
      kept(events),
      kept(ships)
    ),
    seen = watch(m.view, m.state, waters.depth, new Set([0]));
  log.start(31, { rules: 'small' });
  log.second();
  for (let k = 1; k <= seconds * SECOND && !m.done; k++) {
    log.before();
    lapped(m.state, STILL, log.lap);
    const did = m.view.last();
    log.after(did);
    seen.step(did);
    if (k % SECOND === 0) {
      seen.second(k / SECOND);
      log.second();
    }
  }
  return {
    events,
    ships,
    kept: log.end(),
    account: seen.end(seconds * SECOND, 1),
  };
}

const run = sailed(120);

test('the match log writes each start, shot, hit, splash, loot, claim, heal, mind, storm and sinking as an event and each ship every second, as it did', () => {
  const types = new Map<string, number>();
  for (const e of run.events) types.set(e.type, (types.get(e.type) ?? 0) + 1);
  assert.deepEqual(Object.fromEntries(types), {
    start: 1,
    loot: 28,
    laid: 11,
    storm: 1,
    mind: 110,
    shot: 148,
    hit: 36,
    splash: 112,
    sunk: 4,
    claim: 27,
    heal: 8,
  });
  assert.equal(run.ships.length, 327);
  assert.deepEqual(
    [digest(run.events), digest(run.ships), digest(run.kept.invariants)],
    ['f0fcb2f2', '9f2d0eb2', '611f7516']
  );
  assert.deepEqual(Object.keys(run.kept.cost), [
    'command',
    'sail',
    'fight',
    'hold',
    'ride',
    'sink',
    'step',
  ]);
});

test('the match account of shots, hits, loot, modes and where each ship was pinned is what it was', () => {
  assert.equal(digest(run.account), 'e9432142');
});
