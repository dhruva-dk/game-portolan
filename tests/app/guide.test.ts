import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rehearsed } from '../../tools/career/staging.ts';
import { GUIDE_LINES, linesOf } from '../../src/career/guide.ts';
import {
  SAID,
  SPOKEN,
  keyOf,
  type Spoken,
} from '../../src/career/guide/said.ts';
import { placePoints } from '../../src/career/rules/standing.ts';
import {
  CONTRACTS,
  ECONOMY,
  LEAGUE,
  NEGOTIATION,
  POINTS,
  RACE_MONEY,
  REPAINT,
  REPOSSESSION,
  SCOUTING,
  SPONSORS,
} from '../../src/career/tuning.ts';
import { LINES } from '../../src/career/state.ts';
import { KINDS } from '../../src/sim/gun-kinds.ts';
import { MATCH_END, TRICKS } from '../../src/sim/tuning.ts';
import { lobbyView } from '../../src/career/views/lobby.ts';
import { PLAYER_SHIP, type Kit, type Status } from '../../src/play/status.ts';
import { type Moment } from '../../src/play/deed.ts';
import {
  GUIDE_AT_SEA,
  createSeaFacts,
  factsAtSea,
  seenAtSea,
  unseen,
  type Around,
} from '../../src/app/race-guide-facts.ts';

type Now = Status & Kit;

const calm = (over: Partial<Now> = {}): Now =>
  ({
    arriving: 0,
    sunk: false,
    sea: 0,
    closing: false,
    final: false,
    outside: 0,
    cut: false,
    crate: null,
    hull: 100,
    hullMax: 100,
    gun: null,
    reticle: null,
    moments: [],
    gust: 0,
    heals: [null, null, null],
    using: null,
    ...over,
  }) as Now;

const sailing: Around = {
  live: true,
  rival: null,
  offered: false,
  watching: false,
  refused: false,
  clock: 0,
};

let seq = 0;
const moment = (deed: Partial<Moment>): Moment =>
  ({
    seq: ++seq,
    time: 0,
    at: [0, 0, 1],
    ship: PLAYER_SHIP,
    seen: null,
    bearing: 0,
    meters: 0,
    whence: null,
    ...deed,
  }) as Moment;

const took = (ship: number): Moment =>
  moment({ ship, kind: 'took', heal: 'common', slot: 0 });

const due = (facts: ReturnType<ReturnType<typeof createSeaFacts>>): string[] =>
  linesOf('sea', facts).map((line) => line.key);

test('every line has its own key, a place to point at and words to say', () => {
  const keys = SPOKEN.flatMap((screen) =>
    GUIDE_LINES[screen].map((line) => keyOf(screen, line.id))
  );
  assert.equal(new Set(keys).size, keys.length);
  assert.deepEqual([...SAID], keys);
  for (const screen of SPOKEN)
    for (const line of GUIDE_LINES[screen]) {
      assert.ok(line.at.length > 0, line.id);
      assert.ok(line.says.length > 0, line.id);
    }
});

const NUMBERS = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
];

const says = (screen: Spoken, id: string) =>
  GUIDE_LINES[screen].find((line) => line.id === id)?.says ?? '';

test('every figure the guide quotes is the one the rules use', () => {
  const quoted: [Spoken, string, string][] = [
    ['lobby', 'welcome', 'Forty teams'],
    ['lobby', 'race', `${NUMBERS[LEAGUE.racesPerSeason]} races a season`],
    [
      'lobby',
      'debt',
      `${NUMBERS[Math.round(RACE_MONEY.interest * 100)]} percent`,
    ],
    ['lobby', 'brink', `minus ${NUMBERS[-REPOSSESSION.below / 1000]} thousand`],
    ['team', 'loops', `Under ${NUMBERS[TRICKS.loops.needs]} territory`],
    ['team', 'renew', `${NUMBERS[CONTRACTS.renewWithin]} races before`],
    ['deal', 'approach', `${SCOUTING.approach} puts anyone`],
    ['negotiation', 'tries', `${NUMBERS[NEGOTIATION.attempts]} tries`],
    ['negotiation', 'reserve', `${NUMBERS[CONTRACTS.reserveRaces]} races`],
    ['ship', 'stops', `${NUMBERS[LINES.length]} parts`],
    ['ship', 'kinds', `${NUMBERS[KINDS.length]} guns`],
    ['ship', 'paint', REPAINT.cost.toLocaleString('en')],
    [
      'result',
      'interest',
      `${NUMBERS[Math.round(RACE_MONEY.interest * 100)]} percent`,
    ],
    ['sponsors', 'slots', `${NUMBERS[SPONSORS.slots]} slots`],
    [
      'opponents',
      'points',
      `top forty places score. plus ${NUMBERS[POINTS.perSinking]}`,
    ],
    ['sea', 'final', `${NUMBERS[MATCH_END.overtime / 60]} minutes`],
  ];
  assert.equal(LEAGUE.teams * LEAGUE.shipsPerTeam, 80);
  assert.match(says('sea', 'goal'), /^Eighty ships/);
  assert.equal(LEAGUE.teams, 40);
  assert.equal(MATCH_END.afloatAt, 4);
  assert.equal(POINTS.lastScoring, 40);
  assert.equal(placePoints(POINTS.lastScoring), 1);
  assert.equal(ECONOMY.winter, 0.2);
  assert.equal(CONTRACTS.releaseShare, 0.5);
  assert.equal(NEGOTIATION.feeWeight, 1.5);
  assert.equal(RACE_MONEY.interest, 0.05);
  for (const [screen, id, figure] of quoted)
    assert.match(
      says(screen, id).toLowerCase(),
      new RegExp(figure.toLowerCase()),
      `${screen}.${id}`
    );
});

test('lines come in the order of the table, with only those whose condition holds', () => {
  const fresh = linesOf('lobby', lobbyView(rehearsed('guide', 0)));
  const later = linesOf('lobby', lobbyView(rehearsed('guide', 3)));
  const order = (keys: string[]) =>
    keys.map((key) =>
      GUIDE_LINES.lobby.findIndex((l) => keyOf('lobby', l.id) === key)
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
  const near = { ...sailing, rival: GUIDE_AT_SEA.near - 1 };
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
    ['sea.sunk', 'sea.watch']
  );
  assert.deepEqual(
    due(
      facts(calm({ sunk: true }), { ...sailing, offered: true, watching: true })
    ),
    ['sea.sunk', 'sea.watch', 'sea.switch']
  );
});

test('the timed lines count from when the hands go live, not from the start', () => {
  const facts = createSeaFacts();
  facts(calm({ arriving: 0.5 }), { ...sailing, live: false, clock: 30 });
  facts(calm(), { ...sailing, clock: 40 });
  assert.ok(
    !due(facts(calm(), { ...sailing, clock: 49 })).includes('sea.goal')
  );
  assert.ok(due(facts(calm(), { ...sailing, clock: 50 })).includes('sea.goal'));
});

test('paint gives way to home once a loop is closed, for good', () => {
  const facts = createSeaFacts();
  facts(calm(), sailing);
  const late = { ...sailing, clock: 20 };
  assert.ok(due(facts(calm(), late)).includes('sea.paint'));
  const home = due(facts(calm({ sea: 0.01 }), late));
  assert.ok(home.includes('sea.home') && !home.includes('sea.paint'));
  assert.ok(!due(facts(calm(), late)).includes('sea.paint'));
});

test('a shot of ours out of reach is too far; a rival firing is not', () => {
  const facts = createSeaFacts();
  const short = { fall: null, reach: false, spread: 0, lob: false };
  facts(
    calm({
      reticle: short,
      moments: [moment({ ship: PLAYER_SHIP + 1, kind: 'fired' })],
    }),
    sailing
  );
  assert.ok(
    !due(facts(calm({ reticle: short }), sailing)).includes('sea.range')
  );
  const ours = facts(
    calm({ reticle: short, moments: [moment({ kind: 'fired' })] }),
    sailing
  );
  assert.ok(due(ours).includes('sea.range'));
});

test('a ram counts whether we struck or were struck, a ball does not', () => {
  const facts = createSeaFacts();
  const ball = moment({ kind: 'struck', ship: PLAYER_SHIP, by: 9, ram: false });
  const hit = due(facts(calm({ moments: [ball] }), sailing));
  assert.ok(hit.includes('sea.shield') && !hit.includes('sea.ram'));
  const ram = moment({ kind: 'struck', ship: 9, by: PLAYER_SHIP, ram: true });
  assert.ok(due(facts(calm({ moments: [ram] }), sailing)).includes('sea.ram'));
});

test('water lost only counts as the storm eating it once the storm closes', () => {
  const facts = createSeaFacts();
  facts(calm({ sea: 0.2 }), sailing);
  assert.ok(!due(facts(calm({ sea: 0.1 }), sailing)).includes('sea.wiped'));
  facts(calm({ sea: 0.1, closing: true }), sailing);
  assert.ok(
    due(facts(calm({ sea: 0.05, closing: true }), sailing)).includes(
      'sea.wiped'
    )
  );
});

test('what was seen at sea is kept from frame to frame: moments are heard once, nothing is kept before the hands go live but the last sea, and a frame that changes nothing keeps the same value', () => {
  const before = seenAtSea(unseen, {
    type: 'Heard',
    now: calm({ sea: 0.3, moments: [took(PLAYER_SHIP)] }),
    around: { ...sailing, live: false },
  });
  assert.deepEqual([before.took, before.since, before.sea], [false, null, 0.3]);
  const live = seenAtSea(before, {
    type: 'Heard',
    now: calm({ moments: [took(PLAYER_SHIP)] }),
    around: { ...sailing, clock: 12 },
  });
  assert.deepEqual([live.took, live.since], [true, 12]);
  const again = seenAtSea(live, {
    type: 'Heard',
    now: calm({ sea: 0 }),
    around: { ...sailing, clock: 13 },
  });
  assert.deepEqual(again, live);
  assert.equal(seenAtSea(again, { type: 'Frame', at: 1 }), again);
  assert.equal(factsAtSea(again, calm(), { ...sailing, clock: 20 }).time, 8);
});
