import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apply } from '../../src/career/apply.ts';
import { matchSetup } from '../../src/career/fit.ts';
import { standInResult } from '../../src/career/standin.ts';
import { YOURS, type CareerState } from '../../src/career/state.ts';
import {
  FIRST_PLANET,
  begun,
  launchOf,
  marked,
  recordOf,
} from '../../src/app/launch.ts';
import { sailOrders } from '../../src/career/views/lobby.ts';
import { resultView } from '../../src/career/views/result.ts';
import { recorded, rehearsed } from '../../tools/career/staging.ts';

const options = {
  seed: 'harbor',
  name: 'Damp Ambition',
  livery: { dye: 0, pattern: 0 },
  emblem: 0,
};

const sent = (state: CareerState, ...commands: ReturnType<typeof sailOrders>) =>
  commands.reduce((now, c) => {
    const applied = apply(now, c);
    assert.ok(applied.ok, c.type);
    return applied.state;
  }, state);

test('with no career, launch builds the first planet and shows New Career', () => {
  assert.deepEqual(launchOf(null), { kind: 'new', planet: FIRST_PLANET });
  assert.equal(FIRST_PLANET, 'portolan');
});

test('a begun career is racing: launch sails race one on its planet', () => {
  const { state } = begun(options);
  const l = launchOf(state);
  assert.equal(l.kind, 'race');
  assert.equal(l.planet, `${options.seed}/1/1`);
});

test('an unread race shows the result flow over the next race’s planet', () => {
  const state = recorded(rehearsed('harbor', 0));
  assert.equal(state.unread, true);
  const l = launchOf(state);
  assert.equal(l.kind, 'flow');
  assert.equal(l.planet, 'harbor/1/2');
});

test('a read race shows the lobby on the next race’s planet; in the off-season, the next season’s first', () => {
  const lobby = launchOf(rehearsed('harbor', 3));
  assert.deepEqual([lobby.kind, lobby.planet], ['lobby', 'harbor/1/4']);
  const winter = rehearsed('harbor', 10);
  assert.equal(winter.phase, 'offseason');
  const l = launchOf(winter);
  assert.deepEqual([l.kind, l.planet], ['lobby', 'harbor/2/1']);
});

test('SAIL starts the race, finishing the off-season first in the off-season stop', () => {
  const lobby = rehearsed('harbor', 3);
  assert.deepEqual(
    sailOrders(lobby).map((c) => c.type),
    ['StartRace']
  );
  assert.equal(sent(lobby, ...sailOrders(lobby)).phase, 'racing');
  const winter = rehearsed('harbor', 10);
  assert.deepEqual(
    sailOrders(winter).map((c) => c.type),
    ['FinishOffseason', 'StartRace']
  );
  const racing = sent(winter, ...sailOrders(winter));
  assert.deepEqual(
    [racing.phase, racing.season, racing.race],
    ['racing', 2, 1]
  );
  assert.equal(launchOf(racing).planet, 'harbor/2/1');
});

test('a finished match records its real result for team 0, and the career is unread', () => {
  const racing = sent(
    rehearsed('harbor', 2),
    ...sailOrders(rehearsed('harbor', 2))
  );
  const result = standInResult(matchSetup(racing, { hands: 'player' }));
  const record = recordOf(result);
  assert.deepEqual(record, { type: 'RecordRace', team: YOURS, result });
  const after = sent(racing, record);
  assert.equal(after.unread, true);
  assert.equal(launchOf(after).kind, 'flow');
});

test('a forfeit is recorded as one: your first ship reads forfeited, with its flag, where a sinking by nobody reads the storm', () => {
  const racing = sent(
    rehearsed('harbor', 2),
    ...sailOrders(rehearsed('harbor', 2))
  );
  const raced = standInResult(matchSetup(racing, { hands: 'player' }));
  const result = {
    ...raced,
    ships: raced.ships.map((ship, id) =>
      id === 0 ? { ...ship, sunkAt: 30, sunkBy: null } : ship
    ),
  };
  assert.deepEqual(recordOf(result, true), {
    type: 'RecordRace',
    team: YOURS,
    result,
    forfeited: true,
  });
  const forfeited = sent(racing, recordOf(result, true));
  assert.equal(forfeited.lastRace?.ships[0].forfeited, true);
  assert.equal(forfeited.lastRace?.ships[1].forfeited, undefined);
  assert.deepEqual(resultView(forfeited)?.ships[0].fate, { kind: 'forfeit' });
  const stormed = sent(racing, recordOf(result));
  assert.equal(stormed.lastRace?.ships[0].forfeited, undefined);
  assert.deepEqual(resultView(stormed)?.ships[0].fate, { kind: 'storm' });
});

test('a forfeit is told only of a ship that sank with nobody credited, and must be true when told', () => {
  const racing = sent(
    rehearsed('harbor', 2),
    ...sailOrders(rehearsed('harbor', 2))
  );
  const result = standInResult(matchSetup(racing, { hands: 'player' }));
  const sunkBy = result.ships[0].sunkBy;
  const told = sent(racing, recordOf(result, true));
  assert.equal(
    told.lastRace?.ships[0].forfeited,
    sunkBy === null && result.ships[0].sunkAt !== null ? true : undefined
  );
  if (sunkBy !== null)
    assert.equal(resultView(told)?.ships[0].fate.kind, 'sunk');
  assert.deepEqual(
    apply(racing, { ...recordOf(result), forfeited: 'yes' } as never),
    { ok: false, reason: 'invalid' }
  );
});

test('a race keeps the career its marks were applied to and nothing else moves it', () => {
  const start = begun(options).state;
  const racing = { career: start };
  assert.equal(marked(racing, { type: 'Frame', at: 1 }), racing);
  const after = sent(start, { type: 'MarkSeen', team: YOURS, id: 'sea.steer' });
  assert.equal(
    marked(racing, { type: 'Applied', career: after }).career,
    after
  );
});
