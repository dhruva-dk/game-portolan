import { KINDS, type GunKind } from '../sim/gun-kinds.ts';
import { DYES, EMBLEMS, PATTERNS, type Livery } from '../livery/livery.ts';
import { designFrom, designOf } from './design.ts';
import { dealAfterRace } from './hiring/deal.ts';
import { ordered, pick, uniform, whole, type Key } from './draw.ts';
import { knowledgeYear } from './race-key.ts';
import { leagueLines } from './knowledge/ships.ts';
import { TEAM_NAMES } from './names.ts';
import { ask, standardClause } from './rules/hiring.ts';
import {
  startBalance,
  startDesign,
  startFitted,
  staffLevel,
} from './rules/league.ts';
import { standingMerit } from './rules/money.ts';
import { lineLeader } from './rules/standing.ts';
import { generateOwner, generatePerson, type Origin } from './rules/person.ts';
import { dealOffers, drawOffers, slotsOf } from './sponsors.ts';
import {
  FIRST_RACE,
  FIRST_SEASON,
  ROLES,
  perLine,
  perRole,
  type CareerState,
  type Line,
  type Person,
  type Role,
  type Ship,
  type Team,
} from './state.ts';
import {
  HEADCOUNT,
  LEAGUE,
  LEAGUE_START,
  STANDING,
  START,
  YOUR_START,
} from './tuning.ts';

export type CareerOptions = {
  seed: string;
  name: string;
  livery: Livery;
  emblem: number;
};

const CANNON: GunKind = 'cannon';

const LIVERIES: readonly Livery[] = DYES.flatMap((_, dye) =>
  PATTERNS.map((_, pattern) => ({ dye, pattern }))
);

export const sameLivery = (a: Livery, b: Livery): boolean =>
  a.dye === b.dye && a.pattern === b.pattern;

function distinct<T>(
  items: readonly T[],
  taken: (item: T) => boolean,
  seed: string,
  ...keys: readonly Key[]
): T {
  for (let attempt = 0; ; attempt++) {
    const item = pick(items, seed, ...keys, attempt);
    if (!taken(item)) return item;
  }
}

type Untouched =
  | 'focus'
  | 'scoutSeat'
  | 'approached'
  | 'deals'
  | 'talks'
  | 'sponsors'
  | 'offers';

export const emptyTeam = (): Pick<Team, Untouched> => ({
  focus: null,
  scoutSeat: 'designer',
  approached: perRole(() => null),
  deals: perRole(() => null),
  talks: [],
  sponsors: [null, null, null],
  offers: [],
});

const tasteOf = (seed: string, team: number): GunKind[] =>
  ordered(KINDS, (kind) => kind, seed, 'team', team, 'taste');

type StartingParts = 'design' | 'pick' | 'ships' | 'seats';

export function startingParts(): Pick<Team, StartingParts> {
  const ship = (): Ship => ({
    fitted: perLine(() => START.level),
    gun: CANNON,
  });
  return {
    design: designFrom(
      () => START.level,
      () => START.level
    ),
    pick: CANNON,
    ships: [ship(), ship()],
    seats: perRole(() => null),
  };
}

const yourTeam = (options: CareerOptions): Team => ({
  ...emptyTeam(),
  name: options.name,
  livery: options.livery,
  emblem: options.emblem,
  taste: tasteOf(options.seed, 0),
  owner: null,
  balance: YOUR_START.balance,
  ...startingParts(),
});

type Identity = {
  name: string;
  livery: Livery;
  ownerId: number;
  seats: Record<Role, number>;
};

function rivalTeam(seed: string, index: number, identity: Identity): Team {
  const merit = standingMerit(index);
  const jitter = LEAGUE_START.designJitter;
  const taste = tasteOf(seed, index);
  const pick = taste[0];
  const drawn = (line: Line): number =>
    startDesign(
      merit,
      uniform(-jitter, jitter, seed, 'team', index, 'design', line)
    );
  const design = designFrom(drawn, (kind) =>
    kind === pick ? drawn('gun') : START.level
  );
  const { lo, hi } = LEAGUE_START.fittedShortfall;
  const ship = (slot: number): Ship => ({
    fitted: perLine((line) =>
      startFitted(
        designOf({ design, pick }, line),
        uniform(lo, hi, seed, 'team', index, 'fitted', slot, line)
      )
    ),
    gun: pick,
  });
  return {
    ...emptyTeam(),
    name: identity.name,
    livery: identity.livery,
    emblem: whole(0, EMBLEMS - 1, seed, 'team', index, 'emblem'),
    taste,
    owner: generateOwner(seed, identity.ownerId),
    balance: startBalance(merit),
    design,
    pick,
    ships: [ship(0), ship(1)],
    seats: identity.seats,
    sponsors: slotsOf(
      drawOffers({
        seed,
        season: FIRST_SEASON,
        race: FIRST_RACE,
        team: index,
        reputation: index,
        held: [],
        races: LEAGUE_START.sponsorRaces,
      })
    ),
  };
}

function staffMember(
  seed: string,
  id: number,
  role: Role,
  team: number
): Person {
  const origin: Origin = {
    level: staffLevel(standingMerit(team)),
    age: HEADCOUNT.staffAge,
  };
  const person = generatePerson(seed, id, role, origin);
  const wage = ask(person);
  return {
    ...person,
    contract: {
      team,
      wage,
      clause: standardClause(wage),
      racesLeft: pick(
        LEAGUE_START.contractRaces,
        seed,
        'person',
        id,
        'racesLeft'
      ),
    },
  };
}

interface Ids {
  next: number;
}

const issued = (ids: Ids): number => ids.next++;

export function newCareer(options: CareerOptions): CareerState {
  const { seed } = options;
  const ids: Ids = { next: 0 };
  const people: Person[] = [];
  const teams: Team[] = [yourTeam(options)];
  for (let index = 1; index < LEAGUE.teams; index++) {
    const name = distinct(
      TEAM_NAMES,
      (n) => teams.some((team, i) => i > 0 && team.name === n),
      seed,
      'team',
      index,
      'name'
    );
    const livery = distinct(
      LIVERIES,
      (l) => teams.some((team) => sameLivery(team.livery, l)),
      seed,
      'team',
      index,
      'livery'
    );
    const ownerId = issued(ids);
    const seats = perRole(() => issued(ids));
    for (const role of ROLES)
      people.push(staffMember(seed, seats[role], role, index));
    teams.push(rivalTeam(seed, index, { name, livery, ownerId, seats }));
  }
  const origin: Origin = {
    level: HEADCOUNT.freeAgentLevel,
    age: HEADCOUNT.freeAgentAge,
  };
  for (const role of ROLES)
    for (let n = 0; n < HEADCOUNT.freeAgentsPerRole; n++)
      people.push(generatePerson(seed, issued(ids), role, origin));
  const standing = teams.map((_, index) =>
    index === 0 ? LEAGUE.teams : index
  );
  const started: CareerState = {
    seed,
    season: FIRST_SEASON,
    race: FIRST_RACE,
    phase: 'lobby',
    unread: false,
    teams,
    people,
    nextPersonId: ids.next,
    points: teams.map(() => 0),
    bestPlace: teams.map(() => STANDING.noRaceYet),
    previousStanding: standing,
    lastStanding: [...standing],
    winStreak: null,
    lineLeaders: perLine((line) => lineLeader(teams, line)),
    knowledge: {
      reports: [],
      lines: leagueLines(
        seed,
        teams,
        knowledgeYear({ season: FIRST_SEASON, phase: 'lobby' })
      ),
    },
    lastRace: null,
    lastOffseason: null,
    pendingEvents: [],
    news: [],
    seen: [],
  };
  return dealOffers(dealAfterRace(started));
}
