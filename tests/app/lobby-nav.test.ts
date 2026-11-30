import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apply } from '../../src/career/apply.ts';
import type { Command } from '../../src/career/commands.ts';
import { ROLES, type CareerState, type Role } from '../../src/career/state.ts';
import { negotiationView } from '../../src/career/views/negotiation.ts';
import { teamSheetView } from '../../src/career/views/opponents.ts';
import { recorded, rehearsed } from '../../tools/career/staging.ts';
import {
  navigate,
  type NavEvent,
  type Outcome,
} from '../../src/app/lobby-nav.ts';
import { check, fit } from '../../src/app/lobby-fit.ts';
import {
  framing,
  startNav,
  topOf,
  type Frame,
  type World,
} from '../../src/app/lobby-frames.ts';
import type { ScreenName } from '../../src/ui/lobby/calls.ts';

const worldOf = (career: CareerState): World => ({
  career,
  nav: startNav(career),
});

const FIRST = rehearsed('test', 1);
const DRIVER = FIRST.teams[0].deals.driver?.candidates[0] ?? -1;
const SECOND = FIRST.teams[0].deals.driver?.candidates[1] ?? -1;

const screens = (w: World) => w.nav.stack.map((f) => f.screen);

function run(world: World, events: readonly NavEvent[]) {
  let last: Outcome = { world, refused: null, applied: [], said: '' };
  for (const event of events) {
    last = navigate(last.world, event);
    assert.deepEqual(check(last.world), [], `${event.type}: ${last.said}`);
  }
  return last;
}

const open = (screen: ScreenName, argument = {}): NavEvent => ({
  type: 'Open',
  screen,
  argument,
});
const CLOSE: NavEvent = { type: 'Close' };
const send = (command: Command): NavEvent => ({ type: 'Send', command });

function termsFor(
  career: CareerState,
  person: number,
  answer: 'signed' | 'countered' | 'refused'
) {
  const view = negotiationView(career, person);
  assert.ok(view);
  for (
    let wage = view.wage.least;
    wage <= view.wage.most;
    wage += view.wage.step
  ) {
    const terms = { ...view.terms, wage };
    const a = apply(career, { type: 'Offer', team: 0, person, terms });
    if (!a.ok) continue;
    const talk = a.state.teams[0].talks.find((t) => t.person === person);
    if (talk?.answer === answer) return terms;
  }
  throw new Error(`no wage gets ${answer} from ${person}`);
}

const offer = (
  career: CareerState,
  person: number,
  answer: 'signed' | 'countered' | 'refused'
) =>
  send({
    type: 'Offer',
    team: 0,
    person,
    terms: termsFor(career, person, answer),
  });

test('a career with an unread race starts in the result flow; one without starts at the lobby', () => {
  assert.deepEqual(startNav(FIRST), { stack: [], flow: null });
  const unread = recorded(FIRST);
  assert.deepEqual(startNav(unread).flow, { screen: 'result', step: 1 });
});

test('every screen the lobby opens closes back to the lobby with one X', () => {
  for (const screen of [
    'team',
    'ship',
    'sponsors',
    'opponents',
    'settings',
  ] as const) {
    const opened = run(worldOf(FIRST), [open(screen)]);
    assert.deepEqual(screens(opened.world), [screen], screen);
    const closed = run(opened.world, [CLOSE]);
    assert.deepEqual(screens(closed.world), [], screen);
    assert.equal(closed.said, `close ${screen}`);
  }
});

test('the planet closes at its X like any screen; it lands as it leaves', () => {
  const w = run(worldOf(FIRST), [open('planet')]).world;
  assert.deepEqual(w.nav.stack, [{ screen: 'planet' }]);
  const closed = run(w, [CLOSE]);
  assert.deepEqual(screens(closed.world), []);
  assert.equal(closed.said, 'close planet');
});

test('the X steps back one layer at a time: card, deal, team, then nothing', () => {
  const steps = run(worldOf(FIRST), [
    open('team'),
    open('deal', { role: 'driver' }),
    { type: 'Enlarge', card: SECOND },
  ]);
  assert.deepEqual(topOf(steps.world.nav), {
    screen: 'deal',
    role: 'driver',
    enlarged: SECOND,
  });
  const said: string[] = [];
  let w = steps.world;
  for (let i = 0; i < 4; i++) {
    const o = navigate(w, CLOSE);
    said.push(o.said);
    w = o.world;
    assert.deepEqual(check(w), []);
  }
  assert.deepEqual(said, [
    'deal card shrinks',
    'close deal',
    'close team',
    'SKIPPED: nothing open',
  ]);
});

test('closing a negotiation goes back to the deal it came from, its card still enlarged', () => {
  const w = run(worldOf(FIRST), [
    open('team'),
    open('deal', { role: 'driver' }),
    { type: 'Enlarge', card: DRIVER },
    open('negotiation', { person: DRIVER }),
    CLOSE,
  ]).world;
  assert.deepEqual(w.nav.stack, [
    { screen: 'team', enlarged: null, holder: null },
    { screen: 'deal', role: 'driver', enlarged: DRIVER },
  ]);
});

test('paint closes to the ship and a new career closes to settings', () => {
  let w = run(worldOf(FIRST), [open('ship', { stop: 2 }), open('paint')]).world;
  assert.deepEqual(screens(w), ['ship', 'paint']);
  w = run(w, [CLOSE]).world;
  assert.deepEqual(w.nav.stack, [{ screen: 'ship', stop: 2 }]);
  w = run(worldOf(FIRST), [open('settings'), open('newCareer'), CLOSE]).world;
  assert.deepEqual(screens(w), ['settings']);
});

test('the ship steps between its stops, wrapping round at either end, and keeps its stop under paint', () => {
  const stop = (stop: number): NavEvent => ({ type: 'Stop', stop });
  let w = run(worldOf(FIRST), [open('ship', { stop: 2 }), stop(3)]).world;
  assert.deepEqual(w.nav.stack, [{ screen: 'ship', stop: 3 }]);
  w = run(w, [stop(-1)]).world;
  assert.deepEqual(w.nav.stack, [{ screen: 'ship', stop: 6 }]);
  w = run(w, [stop(7)]).world;
  assert.deepEqual(w.nav.stack, [{ screen: 'ship', stop: 0 }]);
  w = run(w, [stop(4), open('paint'), CLOSE]).world;
  assert.deepEqual(w.nav.stack, [{ screen: 'ship', stop: 4 }]);
  for (const ignored of [stop(4), stop(1.5)])
    assert.equal(navigate(w, ignored).world, w);
  const covered = run(w, [open('paint')]).world;
  assert.equal(navigate(covered, stop(2)).world, covered);
  const lobby = worldOf(FIRST);
  assert.match(navigate(lobby, stop(2)).said, /^SKIPPED/);
});

test('a screen opens only from where a rule allows, and a refused open changes nothing', () => {
  const lobby = worldOf(FIRST);
  const team = run(lobby, [open('team')]).world;
  const cases: [World, NavEvent, RegExp][] = [
    [lobby, open('deal', { role: 'driver' }), /deal opens over team only/],
    [lobby, open('negotiation', { person: DRIVER }), /over team or deal only/],
    [lobby, open('paint'), /paint opens over ship only/],
    [lobby, open('newCareer'), /newCareer opens over settings only/],
    [lobby, open('result'), /no rule opens result/],
    [team, open('team'), /team opens over the lobby only/],
    [team, open('ship'), /ship opens over the lobby only/],
    [team, open('deal'), /no role given/],
    [team, open('deal', { role: 'mechanic' }), /no deal for the mechanic seat/],
    [team, open('negotiation'), /no person given/],
    [team, open('negotiation', { person: 999999 }), /no one to talk to/],
  ];
  for (const [world, event, why] of cases) {
    const o = navigate(world, event);
    assert.equal(o.world, world, o.said);
    assert.match(o.said, why);
  }
});

test('an answered offer leaves the talk open with its answer in the career', () => {
  const w0 = run(worldOf(FIRST), [
    open('team'),
    open('deal', { role: 'driver' }),
    open('negotiation', { person: DRIVER }),
  ]).world;
  const sent = run(w0, [offer(FIRST, DRIVER, 'refused')]);
  assert.equal(sent.refused, null);
  assert.deepEqual(topOf(sent.world.nav), {
    screen: 'negotiation',
    person: DRIVER,
  });
  assert.equal(negotiationView(sent.world.career, DRIVER)?.answer, 'refused');
  const again = run(sent.world, [offer(sent.world.career, DRIVER, 'refused')]);
  assert.equal(again.refused, null, 'a second offer goes straight in');
});

test('a signed offer closes the talk and the finished deal back to the team at once', () => {
  const w0 = run(worldOf(FIRST), [
    open('team'),
    open('deal', { role: 'driver' }),
    open('negotiation', { person: DRIVER }),
  ]).world;
  const sent = run(w0, [offer(FIRST, DRIVER, 'signed')]);
  assert.deepEqual(screens(sent.world), ['team']);
  assert.match(
    navigate(sent.world, open('negotiation', { person: DRIVER })).said,
    /has signed already/
  );
  const enlarged = run(sent.world, [{ type: 'Enlarge', card: 'driver' }]).world;
  assert.deepEqual(topOf(enlarged.nav), {
    screen: 'team',
    enlarged: 'driver',
    holder: DRIVER,
  });
});

test('an accepted counter signs and closes the talk at once', () => {
  const w0 = run(worldOf(FIRST), [
    open('team'),
    open('deal', { role: 'driver' }),
    open('negotiation', { person: DRIVER }),
    offer(FIRST, DRIVER, 'countered'),
  ]).world;
  assert.equal(topOf(w0.nav)?.screen, 'negotiation');
  const accepted = run(w0, [
    send({ type: 'AcceptCounter', team: 0, person: DRIVER }),
  ]);
  assert.equal(accepted.refused, null);
  assert.deepEqual(screens(accepted.world), ['team']);
});

const talkOf = (career: CareerState, person: number) =>
  career.teams[0].talks.find((t) => t.person === person) ?? null;

test('a signing offer leaves no talk for the X that follows: the driver sits in the seat and the X closes the team', () => {
  const w0 = run(worldOf(FIRST), [
    open('team'),
    open('deal', { role: 'driver' }),
    open('negotiation', { person: DRIVER }),
  ]).world;
  const sent = run(w0, [offer(FIRST, DRIVER, 'signed')]);
  assert.equal(sent.refused, null, sent.said);
  assert.equal(sent.world.career.teams[0].seats.driver, DRIVER);
  assert.ok(!screens(sent.world).includes('negotiation'));
  const closed = run(sent.world, [CLOSE]);
  assert.equal(closed.said, 'close team');
  assert.equal(closed.world.career, sent.world.career);
  assert.deepEqual(screens(closed.world), []);
  const back = run(closed.world, [open('team')]).world;
  assert.deepEqual(screens(back), ['team']);
  assert.equal(back.career.teams[0].seats.driver, DRIVER);
  assert.equal(negotiationView(back.career, DRIVER)?.answer, 'signed');
});

test('a burst of offers is each applied or refused with its reason, and the one that signs closes the talk in its own step', () => {
  let w = run(worldOf(FIRST), [
    open('team'),
    open('deal', { role: 'driver' }),
    open('negotiation', { person: DRIVER }),
  ]).world;
  const answers = [
    'refused',
    'countered',
    'signed',
    'signed',
    'signed',
  ] as const;
  const terms = answers.map((a) => termsFor(FIRST, DRIVER, a));
  const told: string[] = [];
  let answered = 0;
  for (const offered of terms) {
    const command: Command = {
      type: 'Offer',
      team: 0,
      person: DRIVER,
      terms: offered,
    };
    const o = run(w, [send(command)]);
    const talk = talkOf(o.world.career, DRIVER);
    if (o.refused === null) {
      assert.deepEqual(o.applied, [command], o.said);
      assert.notEqual(o.world.career, w.career);
      if (talk?.answer !== 'signed') answered++;
      told.push(`${talk?.answer}`);
    } else {
      assert.deepEqual(o.applied, []);
      assert.equal(o.world, w);
      assert.equal(o.said, `Offer refused: ${o.refused}`);
      told.push(`refused: ${o.refused}`);
    }
    assert.equal(talk?.attempts, answered, o.said);
    assert.equal(
      screens(o.world).includes('negotiation'),
      talk?.answer !== 'signed',
      o.said
    );
    w = o.world;
  }
  assert.deepEqual(told, [
    'refused',
    'countered',
    'signed',
    'refused: seat',
    'refused: seat',
  ]);
  assert.equal(w.career.teams[0].seats.driver, DRIVER);
  assert.deepEqual(screens(w), ['team']);
});

test('after three refusals the X still leads all the way back to the lobby', () => {
  let w = run(worldOf(FIRST), [
    open('team'),
    open('deal', { role: 'driver' }),
    open('negotiation', { person: DRIVER }),
  ]).world;
  for (let i = 0; i < 3; i++)
    w = run(w, [offer(w.career, DRIVER, 'refused')]).world;
  const fourth = navigate(
    w,
    send({
      type: 'Offer',
      team: 0,
      person: DRIVER,
      terms: termsFor(FIRST, DRIVER, 'signed'),
    })
  );
  assert.equal(fourth.refused, 'attempts');
  assert.equal(fourth.world, w);
  const said = [CLOSE, CLOSE, CLOSE].map((e) => {
    const o = navigate(w, e);
    w = o.world;
    return o.said;
  });
  assert.deepEqual(said, ['close negotiation', 'close deal', 'close team']);
});

test('a repaint closes the paint screen to the ship; a plain X does too', () => {
  const w0 = run(worldOf(FIRST), [open('ship'), open('paint')]).world;
  const team = FIRST.teams[0];
  const sent = run(w0, [
    send({
      type: 'Repaint',
      team: 0,
      livery: { ...team.livery, dye: (team.livery.dye + 1) % 4 },
      emblem: team.emblem,
    }),
  ]);
  assert.equal(sent.refused, null, sent.said);
  assert.deepEqual(screens(sent.world), ['ship']);
  assert.notDeepEqual(sent.world.career.teams[0].livery, team.livery);
  assert.deepEqual(screens(run(w0, [CLOSE]).world), ['ship']);
});

test('a guide line is marked seen the moment it is tapped', () => {
  const seen = run(worldOf(FIRST), [
    send({ type: 'MarkSeen', team: 0, id: 'lobby.sail' }),
  ]);
  assert.deepEqual(seen.applied, [
    { type: 'MarkSeen', team: 0, id: 'lobby.sail' },
  ]);
  assert.ok(seen.world.career.seen.includes('lobby.sail'));
});

test('a released seat shrinks the enlarged card that showed it', () => {
  let w = run(worldOf(FIRST), [
    open('team'),
    open('deal', { role: 'driver' }),
    open('negotiation', { person: DRIVER }),
    offer(FIRST, DRIVER, 'signed'),
    { type: 'Enlarge', card: 'driver' },
  ]).world;
  const released = navigate(
    w,
    send({ type: 'Release', team: 0, person: DRIVER })
  );
  assert.equal(released.refused, null, released.said);
  assert.deepEqual(released.world.nav.stack, [
    { screen: 'team', enlarged: null, holder: null },
  ]);
});

test('after the last race of a season the flow walks the result, the ledger and the three winter pages, then the paper', () => {
  const season = recorded(rehearsed('test', 9));
  assert.equal(season.phase, 'offseason');
  let w = worldOf(season);
  const steps = [
    open('result', { step: 2 }),
    open('paper'),
    open('offseason', { page: 2 }),
    open('offseason', { page: 3 }),
    open('offseason', { page: 4 }),
  ];
  const flows = steps.map((e) => (w = run(w, [e]).world).nav.flow);
  assert.deepEqual(flows, [
    { screen: 'result', step: 2 },
    { screen: 'offseason', page: 1 },
    { screen: 'offseason', page: 2 },
    { screen: 'offseason', page: 3 },
    { screen: 'paper', sheet: null },
  ]);
});

test('the result flow ignores the X, steps on through its pages, and ends when the race is read', () => {
  const unread = recorded(FIRST);
  let w = worldOf(unread);
  assert.match(navigate(w, CLOSE).said, /in the result flow/);
  w = run(w, [open('result', { step: 2 })]).world;
  assert.deepEqual(w.nav.flow, { screen: 'result', step: 2 });
  w = run(w, [open('paper')]).world;
  assert.equal(
    w.nav.flow?.screen,
    unread.phase === 'offseason' ? 'offseason' : 'paper'
  );
  w = run(w, [open('paper'), open('team')]).world;
  assert.deepEqual(w.nav.flow, { screen: 'paper', sheet: null });
  assert.deepEqual(screens(w), []);
  w = run(w, [send({ type: 'MarkRead', team: 0 })]).world;
  assert.equal(w.nav.flow, null);
  assert.deepEqual(screens(run(w, [open('team')]).world), ['team']);
});

test('the camera framing follows the highest screen that has one', () => {
  const at = (...events: NavEvent[]) =>
    framing(run(worldOf(FIRST), events).world.nav);
  assert.equal(at(), null);
  assert.equal(at(open('team')), 'lifted');
  assert.equal(at(open('team'), open('deal', { role: 'driver' })), 'lifted');
  assert.equal(at(open('ship')), 'ship');
  assert.equal(at(open('ship'), open('paint')), 'beside');
  assert.equal(at(open('opponents')), 'beside');
  assert.equal(at(open('sponsors')), 'lifted');
  assert.equal(at(open('settings')), null);
  assert.equal(at(open('settings'), open('newCareer')), 'beside');
  assert.equal(at(open('planet')), null);
});

test('an enlarged deal card names its person: it stays with them if the pile reorders and shrinks if they leave it', () => {
  const w = run(worldOf(FIRST), [
    open('team'),
    open('deal', { role: 'driver' }),
    { type: 'Enlarge', card: SECOND },
  ]).world;
  const dealt = (candidates: number[]): CareerState => ({
    ...FIRST,
    teams: FIRST.teams.map((t, i) =>
      i === 0
        ? {
            ...t,
            deals: {
              ...t.deals,
              driver: t.deals.driver && { ...t.deals.driver, candidates },
            },
          }
        : t
    ),
  });
  const pile = FIRST.teams[0].deals.driver?.candidates ?? [];
  const reordered = fit({ career: dealt([...pile].reverse()), nav: w.nav });
  assert.equal(reordered.nav, w.nav);
  const without = fit({
    career: dealt(pile.filter((p) => p !== SECOND)),
    nav: w.nav,
  });
  assert.deepEqual(topOf(without.nav), {
    screen: 'deal',
    role: 'driver',
    enlarged: null,
  });
});

test('fit drops what the career no longer has and leaves a sound world untouched', () => {
  const w = run(worldOf(FIRST), [
    open('team'),
    open('deal', { role: 'driver' }),
  ]).world;
  assert.equal(fit(w), w);
  const dealless: CareerState = {
    ...FIRST,
    teams: FIRST.teams.map((t, i) =>
      i === 0 ? { ...t, deals: { ...t.deals, driver: null } } : t
    ),
  };
  const fitted = fit({ career: dealless, nav: w.nav });
  assert.deepEqual(screens(fitted), ['team']);
  assert.equal(fit(fitted), fitted);
  const broken = check({ career: dealless, nav: w.nav });
  assert.deepEqual(broken, ['screens open that the career no longer supports']);
  const twice = check({
    career: FIRST,
    nav: {
      ...w.nav,
      stack: [
        { screen: 'team', enlarged: null, holder: null },
        { screen: 'team', enlarged: null, holder: null },
      ],
    },
  });
  assert.ok(twice.includes('team open twice'));
  assert.ok(twice.includes('team over team'));
});

const shownCard = (career: CareerState, team: number) =>
  teamSheetView(career, team).cards.findIndex((c) => c.card !== null);

test('a team sheet opens inside opponents, swaps on a new team, and the X shrinks its card, closes it, then opponents', () => {
  let w = run(worldOf(FIRST), [
    open('opponents'),
    open('teamSheet', { team: 1 }),
  ]).world;
  assert.deepEqual(topOf(w.nav), {
    screen: 'opponents',
    sheet: { team: 1, enlarged: null },
  });
  const first = shownCard(FIRST, 1);
  w = run(w, [{ type: 'Enlarge', card: first }]).world;
  assert.deepEqual(topOf(w.nav), {
    screen: 'opponents',
    sheet: { team: 1, enlarged: first },
  });
  w = run(w, [open('teamSheet', { team: 2 })]).world;
  assert.deepEqual(topOf(w.nav), {
    screen: 'opponents',
    sheet: { team: 2, enlarged: null },
  });
  const card = shownCard(FIRST, 2),
    person = teamSheetView(FIRST, 2).cards[card].card?.person;
  w = run(w, [open('teamSheet', { team: 2, person })]).world;
  assert.deepEqual(topOf(w.nav), {
    screen: 'opponents',
    sheet: { team: 2, enlarged: card },
  });
  w = run(w, [CLOSE]).world;
  assert.deepEqual(topOf(w.nav), {
    screen: 'opponents',
    sheet: { team: 2, enlarged: null },
  });
  w = run(w, [CLOSE]).world;
  assert.deepEqual(topOf(w.nav), { screen: 'opponents', sheet: null });
  w = run(w, [CLOSE]).world;
  assert.deepEqual(screens(w), []);
});

test('a team sheet opens only where one is held, for a team that exists', () => {
  const lobby = worldOf(FIRST);
  const over = navigate(lobby, open('teamSheet', { team: 1 }));
  assert.match(over.said, /^SKIPPED/);
  assert.equal(over.world, lobby);
  const team = run(lobby, [open('team')]).world;
  assert.equal(navigate(team, open('teamSheet', { team: 1 })).world, team);
  const opponents = run(lobby, [open('opponents')]).world;
  for (const argument of [{}, { team: 99 }, { team: -1 }])
    assert.equal(
      navigate(opponents, open('teamSheet', argument)).world,
      opponents
    );
  const blank = navigate(opponents, { type: 'Enlarge', card: 0 });
  assert.equal(blank.world, opponents);
});

test('the paper holds team sheets too, and with none open its X is ignored', () => {
  let w = run(worldOf(recorded(FIRST)), [open('paper'), open('paper')]).world;
  assert.equal(w.nav.flow?.screen, 'paper');
  w = run(w, [open('teamSheet', { team: 1 })]).world;
  assert.deepEqual(w.nav.flow, {
    screen: 'paper',
    sheet: { team: 1, enlarged: null },
  });
  const card = shownCard(w.career, 1);
  w = run(w, [{ type: 'Enlarge', card }]).world;
  assert.deepEqual(w.nav.flow, {
    screen: 'paper',
    sheet: { team: 1, enlarged: card },
  });
  w = run(w, [{ type: 'Enlarge', card: null }]).world;
  assert.deepEqual(w.nav.flow, {
    screen: 'paper',
    sheet: { team: 1, enlarged: null },
  });
  w = run(w, [
    open('teamSheet', {
      team: 1,
      person: teamSheetView(w.career, 1).cards[card].card?.person,
    }),
    CLOSE,
    CLOSE,
  ]).world;
  assert.deepEqual(w.nav.flow, { screen: 'paper', sheet: null });
  const ignored = navigate(w, CLOSE);
  assert.match(ignored.said, /^SKIPPED/);
  assert.equal(ignored.world, w);
});

test('a team sheet keeps only what the career still shows', () => {
  const at = (sheet: { team: number; enlarged: number | null }): World => ({
    career: FIRST,
    nav: { stack: [{ screen: 'opponents', sheet }], flow: null },
  });
  assert.deepEqual(topOf(fit(at({ team: 1, enlarged: 99 })).nav), {
    screen: 'opponents',
    sheet: { team: 1, enlarged: null },
  });
  assert.deepEqual(topOf(fit(at({ team: 99, enlarged: null })).nav), {
    screen: 'opponents',
    sheet: null,
  });
  const sound = at({ team: 1, enlarged: shownCard(FIRST, 1) });
  assert.equal(fit(sound), sound);
});

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ALL: ScreenName[] = [
  'ship',
  'paint',
  'team',
  'deal',
  'negotiation',
  'sponsors',
  'opponents',
  'teamSheet',
  'planet',
  'settings',
  'result',
  'offseason',
  'paper',
  'newCareer',
];

function people(w: World): number[] {
  const team = w.career.teams[0];
  return [
    ...ROLES.flatMap((r) => team.deals[r]?.candidates ?? []),
    ...ROLES.flatMap((r) => (team.seats[r] === null ? [] : [team.seats[r]])),
    -1,
    123456,
  ];
}

function randomEvent(w: World, pick: () => number): NavEvent {
  const one = <T>(xs: readonly T[]): T => xs[Math.floor(pick() * xs.length)];
  const top = topOf(w.nav);
  const person = top?.screen === 'negotiation' ? top.person : one(people(w));
  const roll = pick();
  if (roll < 0.25)
    return open(one(ALL), {
      role: one([...ROLES, undefined]),
      person: one(people(w)),
      step: one([1, 2, 3]),
      page: one([1, 2, 3, 4]),
      stop: one([0, 1, 2]),
      team: one([0, 1, 2, 99]),
    });
  if (roll < 0.45) return CLOSE;
  if (roll < 0.55)
    return {
      type: 'Enlarge',
      card: one<Role | number | null>([
        ...ROLES,
        ...people(w),
        0,
        1,
        2,
        3,
        null,
      ]),
    };
  if (roll < 0.6) return { type: 'Stop', stop: one([-1, 0, 3, 6, 7, 1.5]) };
  const view = negotiationView(w.career, person);
  const wage = view
    ? view.wage.least + view.wage.step * Math.floor(pick() * 80)
    : 100;
  const commands: Command[] = [
    {
      type: 'Offer',
      team: 0,
      person,
      terms: { ...(view?.terms ?? { seasons: 1, fee: 0, clause: 0 }), wage },
    },
    { type: 'AcceptCounter', team: 0, person },
    { type: 'BuyReport', team: 0, person },
    { type: 'Approach', team: 0, person },
    { type: 'Release', team: 0, person },
    { type: 'SetScoutSeat', team: 0, role: one(ROLES) },
    { type: 'MarkRead', team: 0 },
    { type: 'MarkSeen', team: 0, id: one(['lobby.sail', 'lobby.opening']) },
    {
      type: 'Repaint',
      team: 0,
      livery: { ...w.career.teams[0].livery, dye: Math.floor(pick() * 4) },
      emblem: w.career.teams[0].emblem,
    },
  ];
  return send(one(commands));
}

function home(world: World) {
  let w = world;
  for (let i = 0; i < 12; i++) {
    if (w.nav.stack.length === 0) return;
    w = navigate(w, CLOSE).world;
    assert.deepEqual(check(w), []);
  }
  assert.fail(`stuck at ${screens(w).join(' > ')}`);
}

test('thousands of random events never break the world, and the X always leads home', () => {
  const careers = [
    rehearsed('test', 0),
    FIRST,
    rehearsed('test', 3),
    rehearsed('pennant', 5),
    recorded(rehearsed('test', 2)),
  ];
  careers.forEach((career, c) => {
    const pick = rng(1000 + c);
    let w = worldOf(career);
    assert.deepEqual(check(w), []);
    for (let i = 0; i < 1500; i++) {
      const event = randomEvent(w, pick);
      const o = navigate(w, event);
      const why = `career ${c} step ${i}: ${JSON.stringify(event).slice(0, 120)} → ${o.said}`;
      assert.deepEqual(check(o.world), [], why);
      if (o.refused !== null || o.said.startsWith('SKIPPED'))
        assert.equal(o.world, w, `a refusal changed the world: ${why}`);
      if (o.world.career !== w.career) assert.ok(o.applied.length > 0, why);
      assert.equal(fit(o.world), o.world, `not fitted: ${why}`);
      if (i % 25 === 0 && o.world.nav.flow === null) home(o.world);
      w = o.world;
    }
  });
});

test('the same events give the same world, and the world given is never changed', () => {
  const pick = rng(7);
  const events: NavEvent[] = [];
  let w = worldOf(FIRST);
  for (let i = 0; i < 300; i++) {
    const event = randomEvent(w, pick);
    events.push(event);
    w = navigate(w, event).world;
  }
  let replay = worldOf(FIRST);
  for (const event of events) {
    const before = JSON.stringify(replay);
    const next = navigate(replay, event).world;
    assert.equal(
      JSON.stringify(replay),
      before,
      'navigate changed the world it was given'
    );
    replay = next;
  }
  assert.deepEqual(replay, w);
});

test('frames are plain data that survive a trip through JSON', () => {
  const frames: Frame[] = run(worldOf(FIRST), [
    open('team'),
    open('deal', { role: 'driver' }),
    open('negotiation', { person: DRIVER }),
  ]).world.nav.stack.slice();
  assert.deepEqual(JSON.parse(JSON.stringify(frames)), frames);
});
