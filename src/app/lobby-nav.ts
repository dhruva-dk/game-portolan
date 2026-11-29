import { apply } from '../career/apply.ts';
import type { Command } from '../career/commands.ts';
import { LINES, YOURS, type CareerState, type Role } from '../career/state.ts';
import { dealView } from '../career/views/deal.ts';
import { negotiationView } from '../career/views/negotiation.ts';
import { teamSheetView } from '../career/views/opponents.ts';
import {
  peopleView,
  tableView,
  winterView,
} from '../career/views/offseason.ts';
import { moneyView, resultView } from '../career/views/result.ts';
import { teamView } from '../career/views/team.ts';
import type { Refusal, ScreenArgument, ScreenName } from '../ui/lobby/port.ts';

// What the lobby shows, as one value. The career holds the facts; `stack`
// holds the screens open over the lobby, the top one last, each with the
// little state that is its own; `flow` is the run of pages after a race,
// which shows instead of the lobby. Nothing else decides what is on screen.

export type Sheet = { team: number; enlarged: number | null };

export type Frame =
  | { screen: 'team'; enlarged: Role | null; holder: number | null }
  | { screen: 'deal'; role: Role; enlarged: number | null }
  | { screen: 'negotiation'; person: number }
  | { screen: 'ship'; stop: number }
  | { screen: 'paint' }
  | { screen: 'sponsors' }
  | { screen: 'opponents'; sheet: Sheet | null }
  | { screen: 'planet' }
  | { screen: 'settings' }
  | { screen: 'newCareer' };

export type Flow =
  | { screen: 'result'; step: number }
  | { screen: 'offseason'; page: number }
  | { screen: 'paper'; sheet: Sheet | null };

type Nav = { stack: readonly Frame[]; flow: Flow | null };

export type World = { career: CareerState; nav: Nav };

export type NavEvent =
  | { type: 'Open'; screen: ScreenName; argument?: ScreenArgument }
  | { type: 'Close' }
  | { type: 'Enlarge'; card: Role | number | null }
  | { type: 'Stop'; stop: number }
  | { type: 'Send'; command: Command };

export type Outcome = {
  world: World;
  refused: Refusal | null;
  applied: readonly Command[];
  said: string;
};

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

const SCREENS = new Set<string>(Object.keys(PARENT));

const isScreen = (name: ScreenName): name is Frame['screen'] =>
  SCREENS.has(name);

export function startNav(career: CareerState): Nav {
  return {
    stack: [],
    flow:
      career.unread && career.lastRace !== null
        ? { screen: 'result', step: 1 }
        : null,
  };
}

export const topOf = (nav: Nav): Frame | null => nav.stack.at(-1) ?? null;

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

export const signed = (career: CareerState, person: number) =>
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

const candidate = (career: CareerState, role: Role, person: number) =>
  dealView(career, role).candidates.some((c) => c.card.person === person);

const hasTeam = (career: CareerState, team: number) =>
  Number.isInteger(team) && team >= 0 && team < career.teams.length;

const shows = (career: CareerState, team: number, card: number) =>
  teamSheetView(career, team).cards[card]?.card != null;

function fitSheet(career: CareerState, sheet: Sheet | null): Sheet | null {
  if (sheet === null) return null;
  if (!hasTeam(career, sheet.team)) return null;
  if (sheet.enlarged !== null && !shows(career, sheet.team, sheet.enlarged))
    return { ...sheet, enlarged: null };
  return sheet;
}

function valid(career: CareerState, f: Frame): boolean {
  switch (f.screen) {
    case 'deal':
      return career.teams[YOURS].deals[f.role] !== null;
    case 'negotiation':
      return (
        negotiationView(career, f.person) !== null && !signed(career, f.person)
      );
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
      !candidate(career, f.role, f.enlarged)
    )
      kept.push({ ...f, enlarged: null });
    else if (f.screen === 'opponents' && fitSheet(career, f.sheet) !== f.sheet)
      kept.push({ ...f, sheet: fitSheet(career, f.sheet) });
    else kept.push(f);
  }
  const read = nav.flow !== null && !career.unread ? null : nav.flow;
  const flow =
    read?.screen === 'paper' && fitSheet(career, read.sheet) !== read.sheet
      ? { ...read, sheet: fitSheet(career, read.sheet) }
      : read;
  const same =
    flow === nav.flow &&
    kept.length === nav.stack.length &&
    kept.every((f, i) => f === nav.stack[i]);
  return same ? world : { career, nav: { ...nav, stack: kept, flow } };
}

// Every rule a world breaks; empty when it is sound.
export function check(world: World): string[] {
  const { nav } = world,
    broken: string[] = [];
  if (nav.flow !== null && nav.stack.length > 0)
    broken.push('a flow with screens open over the lobby');
  if (fit(world) !== world)
    broken.push('screens open that the career no longer supports');
  const seen = new Set<string>();
  nav.stack.forEach((f, i) => {
    if (seen.has(f.screen)) broken.push(`${f.screen} open twice`);
    seen.add(f.screen);
    const under = i === 0 ? null : nav.stack[i - 1].screen;
    if (!PARENT[f.screen].includes(under))
      broken.push(`${f.screen} over ${under ?? 'the lobby'}`);
    if (f.screen === 'team' && f.enlarged === null && f.holder !== null)
      broken.push('team holds a person with no card enlarged');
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
  if (!isScreen(screen))
    return `no rule opens ${screen} from ${top?.screen ?? 'the lobby'}`;
  if (!PARENT[screen].includes(top?.screen ?? null))
    return `${screen} opens over ${PARENT[screen].map((p) => p ?? 'the lobby').join(' or ')} only`;
  switch (screen) {
    case 'team':
      return { screen, enlarged: null, holder: null };
    case 'ship':
      return { screen, stop: argument?.stop ?? 0 };
    case 'opponents':
      return { screen, sheet: null };
    case 'planet':
    case 'sponsors':
    case 'settings':
    case 'paint':
    case 'newCareer':
      return { screen };
    case 'deal': {
      const role = argument?.role;
      if (!role) return 'no role given';
      if (career.teams[YOURS].deals[role] === null)
        return `no deal for the ${role} seat`;
      return { screen, role, enlarged: null };
    }
    case 'negotiation': {
      const person = argument?.person;
      if (person === undefined) return 'no person given';
      if (negotiationView(career, person) === null)
        return `no one to talk to as ${person}`;
      if (signed(career, person)) return `${person} has signed already`;
      return { screen, person };
    }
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
    return done(
      withNav(world, { flow: { screen: 'paper', sheet: null } }),
      'paper'
    );
  return done(world, `SKIPPED: ${screen} is not next after ${at}`);
}

function send(world: World, command: Command): Outcome {
  const top = topOf(world.nav);
  const applied = apply(world.career, command);
  if (!applied.ok)
    return {
      world,
      refused: applied.reason,
      applied: [],
      said: `${command.type} refused: ${applied.reason}`,
    };
  let next: World = { career: applied.state, nav: world.nav };
  const painted = top?.screen === 'paint' && command.type === 'Repaint';
  if (painted) next = pop(next);
  return {
    world: next,
    refused: null,
    applied: [command],
    said: `${command.type} applied${painted ? '; paint closes' : ''}`,
  };
}

function heldSheet(world: World): Sheet | null | undefined {
  const top = topOf(world.nav),
    flow = world.nav.flow;
  if (flow !== null) return flow.screen === 'paper' ? flow.sheet : undefined;
  return top?.screen === 'opponents' ? top.sheet : undefined;
}

function withSheet(world: World, sheet: Sheet | null): World {
  const flow = world.nav.flow,
    top = topOf(world.nav);
  if (flow?.screen === 'paper')
    return withNav(world, { flow: { ...flow, sheet } });
  if (top?.screen === 'opponents') return replaceTop(world, { ...top, sheet });
  return world;
}

function pickedCard(
  career: CareerState,
  team: number,
  argument: ScreenArgument | undefined
): number | null {
  const person = argument?.person,
    seat = argument?.role;
  if (person === undefined && seat === undefined) return null;
  const i = teamSheetView(career, team).cards.findIndex((c) =>
    person !== undefined ? c.card?.person === person : c.seat === seat
  );
  return i < 0 || !shows(career, team, i) ? null : i;
}

function openSheet(world: World, argument: ScreenArgument | undefined) {
  const held = heldSheet(world),
    team = argument?.team;
  if (held === undefined)
    return done(world, 'SKIPPED: no screen holds team sheets');
  if (team === undefined || !hasTeam(world.career, team))
    return done(world, 'SKIPPED: no such team');
  const card = pickedCard(world.career, team, argument);
  if (held?.team === team) {
    if (card === null || card === held.enlarged)
      return done(world, `SKIPPED: the sheet of team ${team} is open`);
    return done(
      withSheet(world, { team, enlarged: card }),
      `sheet of team ${team} enlarges ${card}`
    );
  }
  return done(
    withSheet(world, { team, enlarged: card }),
    `sheet of team ${team}`
  );
}

function closeSheet(world: World, sheet: Sheet): Outcome {
  if (sheet.enlarged !== null)
    return done(
      withSheet(world, { ...sheet, enlarged: null }),
      `sheet of team ${sheet.team} card shrinks`
    );
  return done(withSheet(world, null), `sheet of team ${sheet.team} closes`);
}

function enlargeSheet(world: World, sheet: Sheet, card: Role | number | null) {
  if (card === null)
    return sheet.enlarged === null
      ? done(world, 'SKIPPED: nothing enlarged')
      : closeSheet(world, sheet);
  if (typeof card !== 'number' || !shows(world.career, sheet.team, card))
    return done(world, `SKIPPED: nothing to enlarge as ${card}`);
  if (card === sheet.enlarged)
    return done(world, `SKIPPED: ${card} is enlarged`);
  return done(
    withSheet(world, { ...sheet, enlarged: card }),
    `enlarge ${card}`
  );
}

// The one place the lobby's state changes. Pure: the same world and event
// always give the same outcome, whatever the time.
export function navigate(world: World, event: NavEvent): Outcome {
  const outcome = step(world, event);
  const fitted = fit(outcome.world);
  return fitted === outcome.world ? outcome : { ...outcome, world: fitted };
}

function step(world: World, event: NavEvent): Outcome {
  const { nav } = world,
    top = topOf(nav);
  switch (event.type) {
    case 'Open': {
      if (event.screen === 'teamSheet') return openSheet(world, event.argument);
      if (nav.flow !== null) return flowTo(world, event.screen, event.argument);
      const frame = frameFor(world, event.screen, event.argument);
      if (typeof frame === 'string') return done(world, `SKIPPED: ${frame}`);
      return done(push(world, frame), `open ${event.screen}`);
    }
    case 'Close': {
      const sheet = heldSheet(world);
      if (sheet) return closeSheet(world, sheet);
      if (nav.flow !== null)
        return done(world, `SKIPPED: in the ${nav.flow.screen} flow`);
      if (top === null) return done(world, 'SKIPPED: nothing open');
      const small = shrunk(top);
      if (small !== null)
        return done(replaceTop(world, small), `${top.screen} card shrinks`);
      return done(pop(world), `close ${top.screen}`);
    }
    case 'Enlarge': {
      const card = event.card,
        sheet = heldSheet(world);
      if (sheet) return enlargeSheet(world, sheet, card);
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
        candidate(world.career, top.role, card)
      )
        return done(
          replaceTop(world, { ...top, enlarged: card }),
          `enlarge ${card}`
        );
      return done(world, `SKIPPED: nothing to enlarge as ${card}`);
    }
    case 'Stop': {
      if (top?.screen !== 'ship')
        return done(world, 'SKIPPED: no ship on top to step round');
      if (!Number.isInteger(event.stop))
        return done(world, `SKIPPED: no stop ${event.stop}`);
      const n = LINES.length,
        stop = ((event.stop % n) + n) % n;
      if (stop === top.stop) return done(world, `SKIPPED: at stop ${stop}`);
      return done(replaceTop(world, { ...top, stop }), `ship stop ${stop}`);
    }
    case 'Send':
      return send(world, event.command);
  }
}
