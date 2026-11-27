import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apply } from '../src/career/apply.ts';
import type { Command } from '../src/career/commands.ts';
import { ROLES, type CareerState, type Role } from '../src/career/state.ts';
import { negotiationView } from '../src/career/views/negotiation.ts';
import { recorded, rehearsed } from '../src/app/rehearse.ts';
import {
  WAIT,
  check,
  due,
  fit,
  framing,
  holding,
  navigate,
  startNav,
  topOf,
  type Frame,
  type NavEvent,
  type Outcome,
  type World,
} from '../src/app/nav.ts';
import type { ScreenName } from '../src/ui/lobby/port.ts';

const worldOf = (career: CareerState): World => ({
  career,
  nav: startNav(career),
});

// A lobby one race in: an empty team and a deal for the driver's seat.
const FIRST = rehearsed('test', 1);
const DRIVER = FIRST.teams[0].deals.driver?.candidates[0] ?? -1;

const screens = (w: World) => w.nav.stack.map((f) => f.screen);

// Steps a world through events, asserting it stays sound after each one.
function run(world: World, events: readonly NavEvent[], start = 0) {
  let now = start,
    last: Outcome = { world, refused: null, applied: [], said: '' };
  for (const event of events) {
    last = navigate(last.world, event, now);
    assert.deepEqual(check(last.world), [], `${event.type}: ${last.said}`);
    now += 1;
  }
  return last;
}

const open = (screen: ScreenName, argument = {}): NavEvent => ({
  type: 'Open',
  screen,
  argument,
});
const CLOSE: NavEvent = { type: 'Close' };
const TICK: NavEvent = { type: 'Tick' };
const send = (command: Command): NavEvent => ({ type: 'Send', command });

// Terms the person answers the way asked: the least wage that gets it.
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
  assert.deepEqual(startNav(FIRST), {
    stack: [],
    flow: null,
    folding: null,
    emptied: null,
  });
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

test('the planet stays open while it lands, ignores the X and other screens until then, and leaves on landing', () => {
  let w = run(worldOf(FIRST), [open('planet'), CLOSE]).world;
  assert.deepEqual(w.nav.stack, [{ screen: 'planet', landing: true }]);
  for (const event of [CLOSE, open('team'), open('planet')]) {
    const o = navigate(w, event, 0);
    assert.equal(o.world, w, o.said);
    assert.match(o.said, /^SKIPPED: the planet is landing$/);
  }
  w = run(w, [{ type: 'Landed' }]).world;
  assert.deepEqual(screens(w), []);
  assert.match(navigate(w, { type: 'Landed' }, 0).said, /nothing landing/);
});

test('the X steps back one layer at a time: card, deal, team, then nothing', () => {
  const steps = run(worldOf(FIRST), [
    open('team'),
    open('deal', { role: 'driver' }),
    { type: 'Enlarge', card: 1 },
  ]);
  assert.deepEqual(topOf(steps.world.nav), {
    screen: 'deal',
    role: 'driver',
    enlarged: 1,
  });
  const said: string[] = [];
  let w = steps.world;
  for (let i = 0; i < 4; i++) {
    const o = navigate(w, CLOSE, i);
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

test('a tap on the corner just after the last X closed does not open settings', () => {
  const at = (w: World, event: NavEvent, now: number) => {
    const out = navigate(w, event, now);
    assert.deepEqual(check(out.world), []);
    return out;
  };
  const team = at(worldOf(FIRST), open('team'), 0).world;
  const closed = at(team, CLOSE, 1000).world;
  assert.equal(closed.nav.emptied, 1000);
  const soon = at(closed, open('settings'), 1000 + WAIT.corner - 1);
  assert.equal(soon.world, closed);
  assert.match(soon.said, /meant for the X/);
  assert.deepEqual(
    screens(at(closed, open('settings'), 1000 + WAIT.corner).world),
    ['settings']
  );
  // Only the corner shares the X's place: the other buttons open at once.
  assert.deepEqual(screens(at(closed, open('ship'), 1001).world), ['ship']);
  // A card shrinking leaves screens open, so it is not the last X.
  const big = at(team, { type: 'Enlarge', card: 'driver' }, 10).world;
  assert.equal(at(big, CLOSE, 20).world.nav.emptied, null);
  // The planet's X empties the lobby when it lands, not when it is tapped.
  const planet = at(worldOf(FIRST), open('planet'), 0).world;
  const landing = at(planet, CLOSE, 100).world;
  assert.equal(landing.nav.emptied, null);
  const landed = at(landing, { type: 'Landed' }, 1050).world;
  assert.equal(landed.nav.emptied, 1050);
  assert.equal(at(landed, open('settings'), 1100).world, landed);
});

test('closing a negotiation goes back to the deal it came from, its card still enlarged', () => {
  const w = run(worldOf(FIRST), [
    open('team'),
    open('deal', { role: 'driver' }),
    { type: 'Enlarge', card: 0 },
    open('negotiation', { person: DRIVER }),
    CLOSE,
  ]).world;
  assert.deepEqual(w.nav.stack, [
    { screen: 'team', enlarged: null, holder: null },
    { screen: 'deal', role: 'driver', enlarged: 0 },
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

test('a screen opens only from where a rule allows, and a refused open changes nothing', () => {
  const lobby = worldOf(FIRST);
  const team = run(lobby, [open('team')]).world;
  const cases: [World, NavEvent, RegExp][] = [
    [lobby, open('deal', { role: 'driver' }), /deal opens over the team only/],
    [lobby, open('negotiation', { person: DRIVER }), /over the team or a deal/],
    [lobby, open('paint'), /paint opens over the ship only/],
    [lobby, open('newCareer'), /from settings only/],
    [lobby, open('result'), /no rule opens result/],
    [team, open('team'), /team opens from the lobby only/],
    [team, open('ship'), /ship opens from the lobby only/],
    [team, open('deal'), /no role given/],
    [team, open('deal', { role: 'mechanic' }), /no deal for the mechanic seat/],
    [team, open('negotiation'), /no person given/],
    [team, open('negotiation', { person: 999999 }), /no one to talk to/],
  ];
  for (const [world, event, why] of cases) {
    const o = navigate(world, event, 0);
    assert.equal(o.world, world, o.said);
    assert.match(o.said, why);
  }
});

test('an offer waits for its answer: a second offer is busy, and the answer lands on time', () => {
  const w0 = run(worldOf(FIRST), [
    open('team'),
    open('deal', { role: 'driver' }),
    open('negotiation', { person: DRIVER }),
  ]).world;
  const sent = navigate(w0, offer(FIRST, DRIVER, 'refused'), 100);
  assert.equal(sent.refused, null);
  assert.deepEqual(topOf(sent.world.nav), {
    screen: 'negotiation',
    person: DRIVER,
    answerAt: 100 + WAIT.answer,
    closeAt: null,
  });
  assert.ok(holding(sent.world.nav));
  assert.equal(due(sent.world.nav), 100 + WAIT.answer);
  const again = navigate(sent.world, offer(FIRST, DRIVER, 'refused'), 101);
  assert.equal(again.refused, 'busy');
  assert.equal(again.world, sent.world);
  const early = navigate(sent.world, TICK, 100 + WAIT.answer - 1);
  assert.equal(early.world, sent.world);
  const landed = navigate(sent.world, TICK, 100 + WAIT.answer);
  assert.equal(topOf(landed.world.nav)?.screen, 'negotiation');
  assert.equal(due(landed.world.nav), Infinity);
  assert.ok(!holding(landed.world.nav));
});

test('a signed offer lands, holds, then closes the negotiation and the finished deal back to the team', () => {
  const w0 = run(worldOf(FIRST), [
    open('team'),
    open('deal', { role: 'driver' }),
    open('negotiation', { person: DRIVER }),
  ]).world;
  const sent = run(w0, [offer(FIRST, DRIVER, 'signed')], 0).world;
  assert.deepEqual(
    screens(sent),
    ['team', 'negotiation'],
    'the deal ended with the signature'
  );
  const landed = navigate(sent, TICK, WAIT.answer).world;
  const top = topOf(landed.nav);
  assert.ok(top?.screen === 'negotiation');
  assert.equal(top.closeAt, WAIT.answer + WAIT.signed);
  assert.equal(
    navigate(landed, offer(FIRST, DRIVER, 'signed'), WAIT.answer).refused,
    'busy'
  );
  assert.equal(
    navigate(landed, TICK, WAIT.answer + WAIT.signed - 1).world,
    landed
  );
  const closed = navigate(landed, TICK, WAIT.answer + WAIT.signed);
  assert.deepEqual(screens(closed.world), ['team']);
  assert.equal(closed.said, 'negotiation closes itself');
  const enlarged = run(closed.world, [
    { type: 'Enlarge', card: 'driver' },
  ]).world;
  assert.deepEqual(topOf(enlarged.nav), {
    screen: 'team',
    enlarged: 'driver',
    holder: DRIVER,
  });
});

test('an accepted counter signs at once and closes after the hold, with no wait for an answer', () => {
  const w0 = run(worldOf(FIRST), [
    open('team'),
    open('deal', { role: 'driver' }),
    open('negotiation', { person: DRIVER }),
    offer(FIRST, DRIVER, 'countered'),
  ]).world;
  const landed = navigate(w0, TICK, 10_000).world;
  const top = topOf(landed.nav);
  assert.ok(top?.screen === 'negotiation' && top.closeAt === null);
  const accepted = navigate(
    landed,
    send({ type: 'AcceptCounter', team: 0, person: DRIVER }),
    20_000
  );
  assert.equal(accepted.refused, null);
  const after = topOf(accepted.world.nav);
  assert.ok(after?.screen === 'negotiation');
  assert.equal(after.answerAt, null);
  assert.equal(after.closeAt, 20_000 + WAIT.signed);
  assert.deepEqual(
    screens(navigate(accepted.world, TICK, 20_000 + WAIT.signed).world),
    ['team']
  );
});

test('after three refusals the X still leads all the way back to the lobby', () => {
  let w = run(worldOf(FIRST), [
    open('team'),
    open('deal', { role: 'driver' }),
    open('negotiation', { person: DRIVER }),
  ]).world;
  for (let i = 0; i < 3; i++) {
    w = navigate(w, offer(w.career, DRIVER, 'refused'), i * 1000).world;
    w = navigate(w, TICK, i * 1000 + WAIT.answer).world;
    assert.deepEqual(check(w), []);
  }
  const fourth = navigate(
    w,
    send({
      type: 'Offer',
      team: 0,
      person: DRIVER,
      terms: termsFor(FIRST, DRIVER, 'signed'),
    }),
    9000
  );
  assert.equal(fourth.refused, 'attempts');
  assert.equal(fourth.world, w);
  const said = [CLOSE, CLOSE, CLOSE].map((e) => {
    const o = navigate(w, e, 9000);
    w = o.world;
    return o.said;
  });
  assert.deepEqual(said, ['close negotiation', 'close deal', 'close team']);
});

test('a repaint holds the paint screen, refuses another, then closes to the ship', () => {
  const w0 = run(worldOf(FIRST), [open('ship'), open('paint')]).world;
  const team = FIRST.teams[0];
  const repaint = send({
    type: 'Repaint',
    team: 0,
    livery: { ...team.livery, dye: (team.livery.dye + 1) % 4 },
    emblem: team.emblem,
  });
  const sent = navigate(w0, repaint, 0);
  assert.equal(sent.refused, null, sent.said);
  assert.equal(navigate(sent.world, repaint, 1).refused, 'busy');
  assert.equal(due(sent.world.nav), WAIT.painted);
  assert.deepEqual(screens(navigate(sent.world, TICK, WAIT.painted).world), [
    'ship',
  ]);
});

test("uncle's bubble folds first and is marked seen only when the fold is over", () => {
  const w0 = worldOf(FIRST);
  const folding = navigate(w0, { type: 'Fold', id: 'ship' }, 50).world;
  assert.deepEqual(folding.nav.folding, { id: 'ship', at: 50 + WAIT.fold });
  assert.match(
    navigate(folding, { type: 'Fold', id: 'ship' }, 51).said,
    /already folding/
  );
  assert.ok(!folding.career.seen.includes('ship'));
  const seen = navigate(folding, TICK, 50 + WAIT.fold);
  assert.deepEqual(seen.applied, [{ type: 'MarkSeen', team: 0, id: 'ship' }]);
  assert.ok(seen.world.career.seen.includes('ship'));
  assert.equal(seen.world.nav.folding, null);
});

test('a released seat shrinks the enlarged card that showed it', () => {
  let w = run(worldOf(FIRST), [
    open('team'),
    open('deal', { role: 'driver' }),
    open('negotiation', { person: DRIVER }),
    offer(FIRST, DRIVER, 'signed'),
  ]).world;
  w = navigate(w, TICK, 1e9).world;
  w = navigate(w, TICK, 2e9).world;
  w = run(w, [{ type: 'Enlarge', card: 'driver' }]).world;
  const released = navigate(
    w,
    send({ type: 'Release', team: 0, person: DRIVER }),
    0
  );
  assert.equal(released.refused, null, released.said);
  assert.deepEqual(released.world.nav.stack, [
    { screen: 'team', enlarged: null, holder: null },
  ]);
});

test('the result flow ignores the X, steps on through its pages, and ends when the race is read', () => {
  const unread = recorded(FIRST);
  let w = worldOf(unread);
  assert.match(navigate(w, CLOSE, 0).said, /in the result flow/);
  w = run(w, [open('result', { step: 2 })]).world;
  assert.deepEqual(w.nav.flow, { screen: 'result', step: 2 });
  w = run(w, [open('paper')]).world;
  assert.equal(
    w.nav.flow?.screen,
    unread.phase === 'offseason' ? 'offseason' : 'paper'
  );
  w = run(w, [open('paper'), open('team')]).world;
  assert.deepEqual(w.nav.flow, { screen: 'paper' });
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
  assert.deepEqual(broken, ['deal the career cannot show']);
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

// A seeded run of random events against several careers: after every one the
// world is sound, a refusal changes nothing, waiting things settle, and the X
// always leads home.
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
    });
  if (roll < 0.45) return CLOSE;
  if (roll < 0.55)
    return {
      type: 'Enlarge',
      card: one<Role | number | null>([...ROLES, 0, 1, 2, 3, -1, null]),
    };
  if (roll < 0.62) return TICK;
  if (roll < 0.65) return { type: 'Landed' };
  if (roll < 0.68)
    return { type: 'Fold', id: one(['ship', 'team', 'sponsors']) };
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
    { type: 'MarkSeen', team: 0, id: one(['ship', 'team']) },
    {
      type: 'Repaint',
      team: 0,
      livery: { ...w.career.teams[0].livery, dye: Math.floor(pick() * 4) },
      emblem: w.career.teams[0].emblem,
    },
  ];
  return send(one(commands));
}

// Close, land and wait until nothing is open, or fail.
function home(world: World, now: number) {
  let w = world;
  for (let i = 0; i < 12; i++) {
    if (w.nav.stack.length === 0) return;
    const top = topOf(w.nav);
    const event: NavEvent =
      top?.screen === 'planet' && top.landing
        ? { type: 'Landed' }
        : due(w.nav) < Infinity
          ? TICK
          : CLOSE;
    w = navigate(w, event, now + 1e6 * (i + 1)).world;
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
    let w = worldOf(career),
      now = 0;
    assert.deepEqual(check(w), []);
    for (let i = 0; i < 1500; i++) {
      const event = randomEvent(w, pick);
      now += Math.floor(pick() * 900);
      const o = navigate(w, event, now);
      const why = `career ${c} step ${i}: ${JSON.stringify(event).slice(0, 120)} → ${o.said}`;
      assert.deepEqual(check(o.world), [], why);
      if (o.refused !== null || o.said.startsWith('SKIPPED'))
        assert.equal(o.world, w, `a refusal changed the world: ${why}`);
      if (o.world.career !== w.career) assert.ok(o.applied.length > 0, why);
      assert.equal(fit(o.world), o.world, `not fitted: ${why}`);
      assert.ok(
        due(o.world.nav) > now || event.type !== 'Tick' || o.world !== w,
        why
      );
      if (i % 25 === 0 && o.world.nav.flow === null) home(o.world, now);
      w = o.world;
    }
  });
});

test('the same events at the same times give the same world, and the world given is never changed', () => {
  const pick = rng(7);
  const events: [NavEvent, number][] = [];
  let w = worldOf(FIRST),
    now = 0;
  for (let i = 0; i < 300; i++) {
    const event = randomEvent(w, pick);
    now += Math.floor(pick() * 900);
    events.push([event, now]);
    w = navigate(w, event, now).world;
  }
  let replay = worldOf(FIRST);
  for (const [event, at] of events) {
    const before = JSON.stringify(replay);
    const next = navigate(replay, event, at).world;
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
