import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rehearsed } from '../src/app/rehearse.ts';
import { SAID, UNCLE, keyOf, linesOf, SPOKEN } from '../src/career/uncle.ts';
import { lobbyView } from '../src/career/views/lobby.ts';
import {
  PLAYER_SHIP,
  type Kit,
  type Moment,
  type Status,
} from '../src/play/player.ts';
import {
  UNCLE_AT_SEA,
  createSeaFacts,
  type Around,
} from '../src/app/noticed.ts';

type Now = Status & Kit;

const calm = (over: Partial<Now> = {}): Now =>
  ({
    arriving: 0,
    sunk: false,
    sea: 0,
    closing: false,
    moments: [],
    gust: 0,
    heals: [null, null, null],
    ...over,
  }) as Now;

const sailing: Around = { live: true, rival: null, offered: false };

const took = (ship: number): Moment =>
  ({
    seq: 1,
    time: 0,
    at: [0, 0, 1],
    ship,
    kind: 'took',
    heal: 'common',
    slot: 0,
    seen: null,
    bearing: 0,
    meters: 0,
    whence: null,
  }) as Moment;

const due = (facts: ReturnType<ReturnType<typeof createSeaFacts>>): string[] =>
  linesOf('sea', facts).map((line) => line.key);

test('every line has its own key, a place to point at and words to say', () => {
  const keys = SPOKEN.flatMap((screen) =>
    UNCLE[screen].map((line) => keyOf(screen, line.id))
  );
  assert.equal(new Set(keys).size, keys.length);
  assert.deepEqual([...SAID], keys);
  for (const screen of SPOKEN)
    for (const line of UNCLE[screen]) {
      assert.ok(line.at.length > 0, line.id);
      assert.ok(line.says.length > 0, line.id);
    }
});

test('lines come in the order of the table, with only those whose condition holds', () => {
  const fresh = linesOf('lobby', lobbyView(rehearsed('uncle', 0)));
  const later = linesOf('lobby', lobbyView(rehearsed('uncle', 3)));
  const order = (keys: string[]) =>
    keys.map((key) =>
      UNCLE.lobby.findIndex((l) => keyOf('lobby', l.id) === key)
    );
  for (const lines of [fresh, later]) {
    const at = order(lines.map((line) => line.key));
    assert.deepEqual(
      at,
      [...at].sort((a, b) => a - b)
    );
  }
  assert.ok(fresh.length < later.length);
});

test('at sea steer is due once the ship has arrived and the hands are live', () => {
  const facts = createSeaFacts();
  assert.ok(
    !due(facts(calm({ arriving: 0.4 }), sailing)).includes('sea.steer')
  );
  assert.ok(
    !due(facts(calm(), { ...sailing, live: false })).includes('sea.steer')
  );
  assert.ok(due(facts(calm(), sailing)).includes('sea.steer'));
});

test('fire is due once a rival has come near, and stays due after it leaves', () => {
  const facts = createSeaFacts();
  assert.ok(!due(facts(calm(), sailing)).includes('sea.fire'));
  const near = { ...sailing, rival: UNCLE_AT_SEA.near - 1 };
  assert.ok(due(facts(calm(), near)).includes('sea.fire'));
  assert.ok(due(facts(calm(), sailing)).includes('sea.fire'));
});

test('heal is due after our own ship is hit, not another', () => {
  const facts = createSeaFacts();
  assert.ok(
    !due(facts(calm({ moments: [took(PLAYER_SHIP + 1)] }), sailing)).includes(
      'sea.heal'
    )
  );
  assert.ok(
    due(facts(calm({ moments: [took(PLAYER_SHIP)] }), sailing)).includes(
      'sea.heal'
    )
  );
});

test('once sunk only the sunk line is due, and only when the bar is offered', () => {
  const facts = createSeaFacts();
  facts(calm({ closing: true, sea: 0.2, moments: [took(PLAYER_SHIP)] }), {
    ...sailing,
    rival: 1,
  });
  assert.deepEqual(due(facts(calm({ sunk: true }), sailing)), []);
  assert.deepEqual(
    due(facts(calm({ sunk: true }), { ...sailing, offered: true })),
    ['sea.sunk']
  );
});
