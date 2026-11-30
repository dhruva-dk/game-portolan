import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apply } from '../src/career/apply.ts';
import type { CareerState } from '../src/career/state.ts';
import { negotiationView } from '../src/career/views/negotiation.ts';
import { rehearsed } from '../src/app/rehearse.ts';
import {
  check,
  navigate,
  startNav,
  type NavEvent,
  type World,
} from '../src/app/nav.ts';

const FIRST = rehearsed('test', 1);
const DRIVER = FIRST.teams[0].deals.driver?.candidates[0] ?? -1;

const worldOf = (career: CareerState): World => ({
  career,
  nav: startNav(career),
});

const screens = (w: World) => w.nav.stack.map((f) => f.screen).join(',');

const go = (world: World, event: NavEvent, now: number) =>
  (
    navigate as (
      w: World,
      e: NavEvent,
      now: number
    ) => ReturnType<typeof navigate>
  )(world, event, now);

function termsFor(answer: 'signed' | 'countered' | 'refused') {
  const view = negotiationView(FIRST, DRIVER);
  assert.ok(view);
  for (
    let wage = view.wage.least;
    wage <= view.wage.most;
    wage += view.wage.step
  ) {
    const terms = { ...view.terms, wage };
    const a = apply(FIRST, { type: 'Offer', team: 0, person: DRIVER, terms });
    if (!a.ok) continue;
    const talk = a.state.teams[0].talks.find((t) => t.person === DRIVER);
    if (talk?.answer === answer) return terms;
  }
  throw new Error(`no wage gets ${answer}`);
}

const offer = (answer: 'signed' | 'countered' | 'refused'): NavEvent => ({
  type: 'Send',
  command: { type: 'Offer', team: 0, person: DRIVER, terms: termsFor(answer) },
});

function talking(): World {
  let w = worldOf(FIRST);
  const events: NavEvent[] = [
    { type: 'Open', screen: 'team', argument: {} },
    { type: 'Open', screen: 'deal', argument: { role: 'driver' } },
    { type: 'Open', screen: 'negotiation', argument: { person: DRIVER } },
  ];
  events.forEach((e, i) => {
    w = go(w, e, i).world;
    assert.deepEqual(check(w), []);
  });
  return w;
}

function story(start: World, events: readonly [NavEvent, number][]) {
  let w = start;
  return events.map(([event, now]) => {
    const o = go(w, event, now);
    assert.deepEqual(check(o.world), [], o.said);
    w = o.world;
    const seat = w.career.teams[0].seats.driver === DRIVER ? 'seated' : 'empty';
    return `${o.said} | ${screens(w)} | driver ${seat}`;
  });
}

test('offer then close: the signing offer ends the talk in its own step, so the X that follows closes the team', () => {
  const told = story(talking(), [
    [offer('signed'), 100],
    [{ type: 'Close' }, 150],
  ]);
  assert.deepEqual(told, [
    'Offer applied | team | driver seated',
    'close team |  | driver seated',
  ]);
});

test('a burst of offers: each goes in or is refused for a reason of the career, and the one that signs ends the talk at once', () => {
  const told = story(talking(), [
    [offer('refused'), 100],
    [offer('countered'), 101],
    [offer('signed'), 102],
    [offer('signed'), 103],
    [offer('signed'), 104],
  ]);
  assert.deepEqual(told, [
    'Offer applied | team,deal,negotiation | driver empty',
    'Offer applied | team,deal,negotiation | driver empty',
    'Offer applied | team | driver seated',
    'Offer refused: seat | team | driver seated',
    'Offer refused: seat | team | driver seated',
  ]);
});
