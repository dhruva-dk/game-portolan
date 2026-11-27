import { apply } from '../career/apply.ts';
import type { Command } from '../career/commands.ts';
import { YOURS, type CareerState, type Role } from '../career/state.ts';
import { dealView } from '../career/views/deal.ts';
import { negotiationView } from '../career/views/negotiation.ts';
import {
  peopleView,
  tableView,
  winterView,
} from '../career/views/offseason.ts';
import { moneyView, resultView } from '../career/views/result.ts';
import { teamView } from '../career/views/team.ts';
import { MOTION } from '../ui/base/house.ts';
import type { Refusal, ScreenArgument, ScreenName } from '../ui/lobby/port.ts';

// What the lobby shows, as one value. The career holds the facts; `stack`
// holds the screens open over the lobby, the top one last, each with the
// little state that is its own; `flow` is the run of pages after a race,
// which shows instead of the lobby. Nothing else decides what is on screen.

export type Frame =
  | { screen: 'team'; enlarged: Role | null; holder: number | null }
  | { screen: 'deal'; role: Role; enlarged: number | null }
  | {
      screen: 'negotiation';
      person: number;
      answerAt: number | null;
      closeAt: number | null;
    }
  | { screen: 'ship'; stop: number }
  | { screen: 'paint'; closeAt: number | null }
  | { screen: 'sponsors' }
  | { screen: 'opponents' }
  | { screen: 'planet'; landing: boolean }
  | { screen: 'settings' }
  | { screen: 'newCareer' };

export type Flow =
  | { screen: 'result'; step: number }
  | { screen: 'offseason'; page: number }
  | { screen: 'paper' };

type Nav = {
  stack: readonly Frame[];
  flow: Flow | null;
  folding: { id: string; at: number } | null;
  // When the last screen closed. The corner that was its X is Settings now,
  // under the same thumb, so a tap there a moment later was meant for the X.
  emptied: number | null;
};

export type World = { career: CareerState; nav: Nav };

export type NavEvent =
  | { type: 'Open'; screen: ScreenName; argument?: ScreenArgument }
  | { type: 'Close' }
  | { type: 'Enlarge'; card: Role | number | null }
  | { type: 'Send'; command: Command }
  | { type: 'Fold'; id: string }
  | { type: 'Landed' }
  | { type: 'Tick' };

export type Outcome = {
  world: World;
  refused: Refusal | null;
  applied: readonly Command[];
  said: string;
};

export const WAIT = {
  answer: MOTION.suspense.ms,
  signed: MOTION.signed.hold,
  painted: MOTION.painted.hold,
  fold: MOTION.uncle.fold + MOTION.uncle.away,
  corner: 450,
} as const;

const PARENT: Record<Frame['screen'], readonly (Frame['screen'] | null)[]> = {
  team: [null],
  ship: [null],
  planet: [null],
  sponsors: [null],
  opponents: [null],
  settings: [null],
  deal: ['team'],
  negotiation: ['team', 'deal'],
  paint: ['ship'],
  newCareer: ['settings'],
};

const FROM_LOBBY = new Set<ScreenName>([
  'team',
  'ship',
  'planet',
  'sponsors',
  'opponents',
  'settings',
]);

export function startNav(career: CareerState): Nav {
  return {
    stack: [],
    flow:
      career.unread && career.lastRace !== null
        ? { screen: 'result', step: 1 }
        : null,
    folding: null,
    emptied: null,
  };
}

export const topOf = (nav: Nav): Frame | null => nav.stack.at(-1) ?? null;

export const holding = (nav: Nav) =>
  nav.stack.some((f) => f.screen === 'negotiation' && f.answerAt !== null);

// The earliest moment the world changes on its own, or Infinity.
export function due(nav: Nav): number {
  let soonest = nav.folding?.at ?? Infinity;
  for (const f of nav.stack) {
    if (f.screen === 'negotiation' && f.answerAt !== null)
      soonest = Math.min(soonest, f.answerAt);
    if ((f.screen === 'negotiation' || f.screen === 'paint') && f.closeAt)
      soonest = Math.min(soonest, f.closeAt);
  }
  return soonest;
}

export type Framing = 'lifted' | 'beside' | 'ship' | null;

// Where the camera sits: set by the highest frame that has a say.
export function framing(nav: Nav): Framing {
  for (let i = nav.stack.length - 1; i >= 0; i--) {
    switch (nav.stack[i].screen) {
      case 'paint':
      case 'opponents':
      case 'newCareer':
        return 'beside';
      case 'ship':
        return 'ship';
      case 'team':
      case 'sponsors':
        return 'lifted';
    }
  }
  return null;
}

const signed = (career: CareerState, person: number) =>
  negotiationView(career, person)?.answer === 'signed';

// The person on a seat's card (null for the owner's), or undefined with no card.
const cardOn = (career: CareerState, role: Role) => {
  const card = teamView(career).seats.find((s) => s.role === role)?.card;
  return card ? card.person : undefined;
};

// A team card stays enlarged only while it shows the same person.
const stillShown = (career: CareerState, f: Frame) =>
  f.screen !== 'team' ||
  f.enlarged === null ||
  cardOn(career, f.enlarged) === f.holder;

const candidates = (career: CareerState, role: Role) =>
  dealView(career, role).candidates.length;

function valid(career: CareerState, f: Frame): boolean {
  switch (f.screen) {
    case 'deal':
      return career.teams[YOURS].deals[f.role] !== null;
    case 'negotiation':
      return f.closeAt !== null || negotiationView(career, f.person) !== null;
    default:
      return true;
  }
}

// The frames the career still supports, each trimmed to what it can show.
export function fit(world: World): World {
  const { career, nav } = world;
  const kept: Frame[] = [];
  for (const f of nav.stack) {
    const under = kept.at(-1)?.screen ?? null;
    if (!PARENT[f.screen].includes(under) || !valid(career, f)) continue;
    if (f.screen === 'team' && !stillShown(career, f))
      kept.push({ ...f, enlarged: null, holder: null });
    else if (
      f.screen === 'deal' &&
      f.enlarged !== null &&
      f.enlarged >= candidates(career, f.role)
    )
      kept.push({ ...f, enlarged: null });
    else kept.push(f);
  }
  const flow = nav.flow !== null && !career.unread ? null : nav.flow;
  const same =
    flow === nav.flow &&
    kept.length === nav.stack.length &&
    kept.every((f, i) => f === nav.stack[i]);
  return same ? world : { career, nav: { ...nav, stack: kept, flow } };
}

// Every rule a world breaks; empty when it is sound.
export function check(world: World): string[] {
  const { career, nav } = world,
    broken: string[] = [];
  if (nav.flow !== null && nav.stack.length > 0)
    broken.push('a flow with screens open over the lobby');
  if (nav.flow !== null && !career.unread)
    broken.push('a flow over a career with nothing unread');
  const seen = new Set<string>();
  nav.stack.forEach((f, i) => {
    const under = i === 0 ? null : nav.stack[i - 1].screen;
    if (seen.has(f.screen)) broken.push(`${f.screen} open twice`);
    seen.add(f.screen);
    if (!PARENT[f.screen].includes(under))
      broken.push(`${f.screen} over ${under ?? 'the lobby'}`);
    if (!valid(career, f)) broken.push(`${f.screen} the career cannot show`);
    if (f.screen === 'team' && !stillShown(career, f))
      broken.push(`team enlarges a ${f.enlarged} card that changed`);
    if (f.screen === 'team' && f.enlarged === null && f.holder !== null)
      broken.push('team holds a person with no card enlarged');
    if (
      f.screen === 'deal' &&
      f.enlarged !== null &&
      f.enlarged >= candidates(career, f.role)
    )
      broken.push(`deal enlarges candidate ${f.enlarged} of fewer`);
    if (f.screen === 'negotiation' && f.answerAt !== null && f.closeAt !== null)
      broken.push('negotiation both waits and closes');
    if (
      f.screen === 'negotiation' &&
      f.closeAt !== null &&
      !signed(career, f.person)
    )
      broken.push('negotiation closes without a signature');
    if (f.screen === 'planet' && f.landing && i !== nav.stack.length - 1)
      broken.push('planet lands under another screen');
    if (
      (f.screen === 'negotiation' || f.screen === 'paint') &&
      (f.closeAt !== null ||
        (f.screen === 'negotiation' && f.answerAt !== null)) &&
      i !== nav.stack.length - 1
    )
      broken.push(`${f.screen} waits under another screen`);
  });
  return broken;
}

const withNav = (world: World, nav: Partial<Nav>): World => ({
  career: world.career,
  nav: { ...world.nav, ...nav },
});

const replaceTop = (world: World, top: Frame): World =>
  withNav(world, { stack: [...world.nav.stack.slice(0, -1), top] });

const push = (world: World, frame: Frame): World =>
  withNav(world, { stack: [...world.nav.stack, frame] });

const pop = (world: World): World =>
  withNav(world, { stack: world.nav.stack.slice(0, -1) });

// The top frame with its enlarged card put back, or null with none enlarged.
function shrunk(top: Frame): Frame | null {
  if (top.screen === 'team' && top.enlarged !== null)
    return { ...top, enlarged: null, holder: null };
  if (top.screen === 'deal' && top.enlarged !== null)
    return { ...top, enlarged: null };
  return null;
}

const done = (world: World, said: string): Outcome => ({
  world,
  refused: null,
  applied: [],
  said,
});

function frameFor(
  world: World,
  screen: ScreenName,
  argument: ScreenArgument | undefined
): Frame | string {
  const top = topOf(world.nav),
    { career } = world;
  if (FROM_LOBBY.has(screen) && top !== null)
    return `${screen} opens from the lobby only`;
  switch (screen) {
    case 'team':
      return { screen, enlarged: null, holder: null };
    case 'ship':
      return { screen, stop: argument?.stop ?? 0 };
    case 'planet':
      return { screen, landing: false };
    case 'sponsors':
    case 'opponents':
    case 'settings':
      return { screen };
    case 'deal': {
      const role = argument?.role;
      if (top?.screen !== 'team') return 'deal opens over the team only';
      if (!role) return 'no role given';
      if (career.teams[YOURS].deals[role] === null)
        return `no deal for the ${role} seat`;
      return { screen, role, enlarged: null };
    }
    case 'negotiation': {
      const person = argument?.person;
      if (top?.screen !== 'team' && top?.screen !== 'deal')
        return 'negotiation opens over the team or a deal only';
      if (person === undefined) return 'no person given';
      if (negotiationView(career, person) === null)
        return `no one to talk to as ${person}`;
      return { screen, person, answerAt: null, closeAt: null };
    }
    case 'paint':
      if (top?.screen !== 'ship') return 'paint opens over the ship only';
      return { screen, closeAt: null };
    case 'newCareer':
      if (top?.screen !== 'settings')
        return 'a new career starts from settings only';
      return { screen };
    default:
      return `no rule opens ${screen} from ${top?.screen ?? 'the lobby'}`;
  }
}

function winterOpen(career: CareerState) {
  return (
    career.phase === 'offseason' &&
    tableView(career) !== null &&
    peopleView(career) !== null &&
    winterView(career) !== null
  );
}

function flowTo(
  world: World,
  screen: ScreenName,
  argument: ScreenArgument | undefined
): Outcome {
  const flow = world.nav.flow,
    { career } = world;
  if (flow === null) return done(world, 'SKIPPED: no flow');
  const at = flow.screen;
  const winter = winterOpen(career);
  if (at === 'result' && screen === 'result') {
    if (resultView(career) === null || moneyView(career) === null)
      return done(world, 'SKIPPED: no race to show');
    return done(
      withNav(world, { flow: { screen, step: argument?.step ?? 1 } }),
      `result step ${argument?.step ?? 1}`
    );
  }
  if (at === 'result' && screen === 'paper' && winter)
    return done(
      withNav(world, { flow: { screen: 'offseason', page: 1 } }),
      'offseason page 1'
    );
  const page = argument?.page ?? 1;
  if (at !== 'paper' && screen === 'offseason' && winter && page < 4)
    return done(
      withNav(world, {
        flow: { screen: 'offseason', page: Math.max(1, page) },
      }),
      `offseason page ${Math.max(1, page)}`
    );
  if (at !== 'paper' && (screen === 'paper' || screen === 'offseason'))
    return done(withNav(world, { flow: { screen: 'paper' } }), 'paper');
  return done(world, `SKIPPED: ${screen} is not next after ${at}`);
}

function send(world: World, command: Command, now: number): Outcome {
  const top = topOf(world.nav);
  const waiting =
    (top?.screen === 'negotiation' &&
      (top.answerAt !== null || top.closeAt !== null) &&
      (command.type === 'Offer' || command.type === 'AcceptCounter')) ||
    (top?.screen === 'paint' &&
      top.closeAt !== null &&
      command.type === 'Repaint');
  if (waiting)
    return {
      world,
      refused: 'busy',
      applied: [],
      said: `${command.type} refused: busy`,
    };
  const applied = apply(world.career, command);
  if (!applied.ok)
    return {
      world,
      refused: applied.reason,
      applied: [],
      said: `${command.type} refused: ${applied.reason}`,
    };
  let next: World = { career: applied.state, nav: world.nav };
  if (top?.screen === 'negotiation' && command.type === 'Offer')
    next = replaceTop(next, { ...top, answerAt: now + WAIT.answer });
  if (
    top?.screen === 'negotiation' &&
    command.type === 'AcceptCounter' &&
    signed(applied.state, top.person)
  )
    next = replaceTop(next, { ...top, closeAt: now + WAIT.signed });
  if (top?.screen === 'paint' && command.type === 'Repaint')
    next = replaceTop(next, { ...top, closeAt: now + WAIT.painted });
  return {
    world: fit(next),
    refused: null,
    applied: [command],
    said: `${command.type} applied`,
  };
}

function tick(world: World, now: number): Outcome {
  let next = world;
  const applied: Command[] = [],
    said: string[] = [];
  const top = topOf(next.nav);
  if (
    top?.screen === 'negotiation' &&
    top.answerAt !== null &&
    top.answerAt <= now
  ) {
    const sealed = signed(next.career, top.person);
    next = replaceTop(next, {
      ...top,
      answerAt: null,
      closeAt: sealed ? top.answerAt + WAIT.signed : null,
    });
    said.push(sealed ? 'the answer lands: signed' : 'the answer lands');
  }
  const after = topOf(next.nav);
  if (
    (after?.screen === 'negotiation' || after?.screen === 'paint') &&
    after.closeAt !== null &&
    after.closeAt <= now
  ) {
    next = pop(next);
    said.push(`${after.screen} closes itself`);
  }
  const folding = next.nav.folding;
  if (folding !== null && folding.at <= now) {
    const command: Command = { type: 'MarkSeen', team: YOURS, id: folding.id };
    const seen = apply(next.career, command);
    next = {
      career: seen.ok ? seen.state : next.career,
      nav: { ...next.nav, folding: null },
    };
    if (seen.ok) applied.push(command);
    said.push(`uncle folds ${folding.id}`);
  }
  return {
    world: fit(next),
    refused: null,
    applied,
    said: said.join('; ') || 'nothing due',
  };
}

// The one place the lobby's state changes. Pure: the same world, event and
// time always give the same outcome.
export function navigate(world: World, event: NavEvent, now: number): Outcome {
  const outcome = step(world, event, now);
  const was = world.nav.stack.length,
    is = outcome.world.nav.stack.length;
  if (was === 0 || is > 0) return outcome;
  return { ...outcome, world: withNav(outcome.world, { emptied: now }) };
}

function step(world: World, event: NavEvent, now: number): Outcome {
  const { nav } = world,
    top = topOf(nav);
  switch (event.type) {
    case 'Open': {
      if (nav.flow !== null) return flowTo(world, event.screen, event.argument);
      if (top?.screen === 'planet' && top.landing)
        return done(world, 'SKIPPED: the planet is landing');
      if (
        event.screen === 'settings' &&
        nav.emptied !== null &&
        now - nav.emptied < WAIT.corner
      )
        return done(world, 'SKIPPED: a tap meant for the X that just closed');
      const frame = frameFor(world, event.screen, event.argument);
      if (typeof frame === 'string') return done(world, `SKIPPED: ${frame}`);
      return done(push(world, frame), `open ${event.screen}`);
    }
    case 'Close': {
      if (nav.flow !== null)
        return done(world, `SKIPPED: in the ${nav.flow.screen} flow`);
      if (top === null) return done(world, 'SKIPPED: nothing open');
      if (top.screen === 'planet')
        return top.landing
          ? done(world, 'SKIPPED: the planet is landing')
          : done(replaceTop(world, { ...top, landing: true }), 'planet lands');
      const small = shrunk(top);
      if (small !== null)
        return done(replaceTop(world, small), `${top.screen} card shrinks`);
      return done(fit(pop(world)), `close ${top.screen}`);
    }
    case 'Enlarge': {
      const card = event.card;
      if (top === null) return done(world, 'SKIPPED: nothing to enlarge on');
      if (card === null) {
        const small = shrunk(top);
        return small === null
          ? done(world, 'SKIPPED: nothing enlarged')
          : done(replaceTop(world, small), `${top.screen} card shrinks`);
      }
      if (top.screen === 'team' && typeof card === 'string') {
        const holder = cardOn(world.career, card);
        if (holder !== undefined)
          return done(
            replaceTop(world, { ...top, enlarged: card, holder }),
            `enlarge ${card}`
          );
      }
      if (
        top.screen === 'deal' &&
        typeof card === 'number' &&
        card >= 0 &&
        card < candidates(world.career, top.role)
      )
        return done(
          replaceTop(world, { ...top, enlarged: card }),
          `enlarge ${card}`
        );
      return done(world, `SKIPPED: nothing to enlarge as ${card}`);
    }
    case 'Send':
      return send(world, event.command, now);
    case 'Fold':
      if (nav.folding !== null) return done(world, 'SKIPPED: already folding');
      return done(
        withNav(world, { folding: { id: event.id, at: now + WAIT.fold } }),
        `fold ${event.id}`
      );
    case 'Landed':
      if (top?.screen !== 'planet' || !top.landing)
        return done(world, 'SKIPPED: nothing landing');
      return done(pop(world), 'planet landed');
    case 'Tick':
      return tick(world, now);
  }
}
