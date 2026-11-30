import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEMO, demoCareer, demoRace, stageDemo } from '../../src/app/demo.ts';
import { haggled } from '../../tools/career/staging.ts';
import { BACKUP_KEY, CAREER_KEY } from '../../src/app/save.ts';
import { memoryStore } from '../../tools/app/memory-store.ts';
import { matchSetup } from '../../src/career/fit.ts';
import { standings } from '../../src/career/rules/standing.ts';
import { personOf } from '../../src/career/people.ts';
import { YOURS } from '../../src/career/state.ts';
import { STAND_IN } from '../../src/career/tuning.ts';
import { createMatch } from '../../src/sim/engine.ts';
import { stormFor } from '../../src/sim/rules.ts';
import { closedBy } from '../../tools/sim/storm-end.ts';
import { EVEN_SHIP, setupOf } from '../sim/setups.ts';
import { waters } from '../sim/small.ts';

const staged = demoCareer();
if (staged === null) throw new Error('the demo career was refused');
const career = staged;

test('the demo opens in the lobby before race 6 of season 1, the team 25th of 40', () => {
  assert.equal(career.phase, 'lobby');
  assert.equal(career.season, 1);
  assert.equal(career.race, 6);
  assert.equal(career.teams.length, 40);
  assert.equal(standings(career)[YOURS], 25);
});

test('the demo has no driver signed, so the stand-in sails the second ship', () => {
  assert.equal(career.teams[YOURS].seats.driver, null);
  const second = matchSetup(career, { hands: 'player' }).ships.find(
    (s) => s.team === YOURS && s.slot === 1
  );
  assert.deepEqual(second?.hands, STAND_IN);
});

test('the driver the demo approached heads its shortlist, and the shortlist is otherwise the deal', () => {
  const shortlist = career.teams[YOURS].deals.driver?.candidates ?? [];
  assert.equal(shortlist[0], DEMO.approach);
  assert.deepEqual(
    personOf(career, DEMO.approach)?.stats,
    [16, 14, 13, 13, 12, 15]
  );
});

test('every driver on the demo shortlist can refuse, counter and sign', () => {
  const shortlist = career.teams[YOURS].deals.driver?.candidates ?? [];
  assert.equal(shortlist.length, 3);
  for (const person of shortlist)
    for (const answer of ['refuse', 'counter', 'sign'] as const)
      assert.doesNotThrow(() => haggled(career, person, [answer]));
});

test('the demo race keeps every ship but the player at its fitted hull and runs the storm four times as fast', () => {
  const fitted = matchSetup(career, { hands: 'player' }),
    staged = demoRace(fitted);
  assert.equal(staged.stormSpeed, 4);
  staged.ships.forEach((ship, id) =>
    assert.equal(
      ship.hullPoints,
      ship.hands === 'player'
        ? fitted.ships[id].hullPoints / 4
        : fitted.ships[id].hullPoints
    )
  );
});

test('a rating-3 storm shuts at 300 s, and at four times the speed at 75 s', () => {
  assert.equal(Math.round(closedBy(stormFor(3)) * 1e6) / 1e6, 300);
  assert.equal(Math.round(closedBy(stormFor(3, 4)) * 1e6) / 1e6, 75);
  assert.equal(
    Math.round(stormFor(3, 4).phases[0].wait * 1e3) / 1e3,
    Math.round(((60 * 300) / 458 / 4) * 1e3) / 1e3
  );
});

test('a match refuses a storm speed that is not a positive number', () => {
  for (const stormSpeed of [0, -1, Number.NaN])
    assert.throws(
      () =>
        createMatch(
          {
            ...setupOf(1, { teams: 2, perTeam: 1, values: EVEN_SHIP }),
            stormSpeed,
          },
          waters
        ),
      RangeError
    );
});

test('the demo save is written once a session, and not over the career it has since become', async () => {
  const store = memoryStore(),
    kept = new Map<string, string>();
  const session = {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
  };
  await stageDemo(store, session);
  const first = await store.read(CAREER_KEY);
  assert.equal(first, JSON.stringify(career));
  assert.equal(await store.read(BACKUP_KEY), first);
  await store.write({ [CAREER_KEY]: 'raced on' });
  await stageDemo(store, session);
  assert.equal(await store.read(CAREER_KEY), 'raced on');
  assert.equal(kept.get(DEMO.session), 'staged');
});
