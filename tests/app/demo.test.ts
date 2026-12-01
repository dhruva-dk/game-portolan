import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEMO, demoCareer, stageDemo } from '../../src/app/demo.ts';
import { SAID } from '../../src/career/guide.ts';
import { haggled } from '../../tools/career/staging.ts';
import { BACKUP_KEY, CAREER_KEY } from '../../src/app/save.ts';
import { memoryStore } from '../../tools/app/memory-store.ts';
import { matchSetup } from '../../src/career/fit.ts';
import { standings } from '../../src/career/rules/standing.ts';
import { personOf } from '../../src/career/people.ts';
import { LINES, YOURS, type Line } from '../../src/career/state.ts';
import { apply } from '../../src/career/apply.ts';
import { designOf } from '../../src/career/design.ts';
import { STAND_IN } from '../../src/career/tuning.ts';
import { createMatch } from '../../src/sim/engine.ts';
import { stormFor } from '../../src/sim/rules.ts';
import { closedBy } from '../../tools/sim/storm-end.ts';
import { EVEN_SHIP, setupOf } from '../sim/setups.ts';
import { waters } from '../sim/small.ts';

const staged = demoCareer();
if (staged === null) throw new Error('the demo career was refused');
const career = staged;

test('the demo opens in the lobby before race 6 of season 1, the team 8th of 40', () => {
  assert.equal(career.phase, 'lobby');
  assert.equal(career.season, 1);
  assert.equal(career.race, 6);
  assert.equal(career.teams.length, 40);
  assert.equal(standings(career)[YOURS], 8);
});

const rank = (line: Line): number =>
  1 +
  career.teams.filter(
    (t, i) =>
      i !== YOURS &&
      t.ships[0].fitted[line] > career.teams[YOURS].ships[0].fitted[line]
  ).length;

test('the demo ship is in the top five of the league in every part', () => {
  for (const line of LINES) assert.ok(rank(line) <= 5, `${line} ${rank(line)}`);
});

test('the demo team is rich and both its ships carry repeaters', () => {
  const team = career.teams[YOURS];
  assert.ok(
    team.balance > Math.max(...career.teams.slice(1).map((t) => t.balance)) * 2,
    `${team.balance}`
  );
  assert.deepEqual(
    team.ships.map((s) => s.gun),
    ['repeater', 'repeater']
  );
  assert.equal(team.pick, 'repeater');
});

test('the ship screen offers a hull upgrade, and only the hull is far behind its design', () => {
  const team = career.teams[YOURS];
  assert.ok(
    team.design.hull - team.ships[0].fitted.hull >= DEMO.hullAhead - 1e-9
  );
  const hull = apply(career, {
    type: 'Build',
    team: YOURS,
    slot: 0,
    line: 'hull',
  });
  assert.ok(hull.ok);
  assert.ok(
    hull.state.teams[YOURS].ships[0].fitted.hull > team.ships[0].fitted.hull
  );
  for (const line of LINES.filter((l) => l !== 'hull'))
    assert.ok(
      designOf(team, line) - team.ships[0].fitted[line] < DEMO.hullAhead / 2,
      line
    );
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

test('the demo career has seen every guide line, so no tip covers the demo', () => {
  assert.deepEqual([...career.seen].sort(), [...SAID].sort());
});

test('a rating-3 storm shuts at 300 s', () => {
  assert.equal(Math.round(closedBy(stormFor(3)) * 1e6) / 1e6, 300);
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
