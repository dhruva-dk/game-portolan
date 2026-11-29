import { test } from 'node:test';
import assert from 'node:assert/strict';
import { YOURS, type CareerState } from '../../src/career/state.ts';
import { rehearsed } from '../../tools/career/staging.ts';
import {
  createLobbyStore,
  stored,
  unstored,
} from '../../src/app/lobby-store.ts';
import { navigate, type NavEvent } from '../../src/app/lobby-nav.ts';
import type { SaveQueue } from '../../src/app/save.ts';

function store(career: CareerState) {
  const saves: [CareerState, CareerState][] = [];
  const steps: { saved: boolean; same: boolean }[] = [];
  const queue: SaveQueue = {
    save(previous, next) {
      saves.push([previous, next]);
      return Promise.resolve();
    },
    settled: () => Promise.resolve(),
  };
  const s = createLobbyStore(career, queue, ({ before, saved }) =>
    steps.push({ saved: saved !== null, same: before === s.world() })
  );
  return { s, saves, steps };
}

test('a nav event moves the world and tells the scene, but saves nothing', () => {
  const { s, saves, steps } = store(rehearsed('test', 1));
  const before = s.world();
  s.dispatch({ type: 'Open', screen: 'team' });
  assert.notEqual(s.world(), before);
  assert.equal(s.world().nav.stack[0]?.screen, 'team');
  assert.deepEqual(saves, []);
  assert.deepEqual(steps, [{ saved: false, same: false }]);
});

test('a command that changes the career saves the change from the career before it to the one after', () => {
  const { s, saves, steps } = store(rehearsed('test', 1));
  s.dispatch({ type: 'Send', command: { type: 'ForgetSeen', team: YOURS } });
  const forgotten = s.world().career;
  s.dispatch({
    type: 'Send',
    command: { type: 'MarkSeen', team: YOURS, id: 'lobby.welcome' },
  });
  assert.notEqual(s.world().career, forgotten);
  assert.equal(saves.at(-1)?.[0], forgotten);
  assert.equal(saves.at(-1)?.[1], s.world().career);
  assert.ok(steps.at(-1)?.saved);
  assert.ok(saves.every(([a, b]) => a !== b));
});

test('a refused command leaves the world as it was and saves nothing', () => {
  const { s, saves, steps } = store(rehearsed('test', 1));
  const before = s.world();
  const outcome = s.dispatch({
    type: 'Send',
    command: { type: 'BuyReport', team: YOURS, person: -1 },
  });
  assert.notEqual(outcome.refused, null);
  assert.equal(s.world(), before);
  assert.deepEqual(saves, []);
  assert.deepEqual(steps, [{ saved: false, same: true }]);
});

test('a step lands the outcome it was priced with, counts a version only when the career moves, and a step priced on a world already gone is priced again on the world it lands on', () => {
  const start = unstored(rehearsed('test', 1));
  const open: NavEvent = { type: 'Open', screen: 'team' };
  const forget: NavEvent = {
    type: 'Send',
    command: { type: 'ForgetSeen', team: YOURS },
  };
  const opened = navigate(start.world, open);
  const one = stored(start, {
    type: 'Step',
    event: open,
    before: start.world,
    outcome: opened,
  });
  assert.deepEqual(one.world, opened.world);
  assert.equal(one.step?.outcome, opened);
  assert.equal(one.version, 0);
  const stale = navigate(start.world, forget);
  const two = stored(one, {
    type: 'Step',
    event: forget,
    before: start.world,
    outcome: stale,
  });
  assert.notEqual(two.step?.outcome, stale);
  assert.equal(two.step?.before, one.world);
  assert.equal(two.world.nav.stack[0]?.screen, 'team');
  assert.equal(two.version, 1);
  assert.equal(stored(two, { type: 'Frame', at: 1 }), two);
});
