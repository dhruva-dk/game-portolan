import { apply, newCareer, runPolicy } from '../../src/career/apply.ts';
import type { Command, Livery, Role } from '../../src/career/commands.ts';
import { matchSetup } from '../../src/career/fit.ts';
import { TEAM_NAMES } from '../../src/career/names.ts';
import { standInResult } from '../../src/career/standin.ts';
import {
  YOURS,
  type CareerState,
  type Talk,
  type Terms,
} from '../../src/career/state.ts';
import { talkWith } from '../../src/career/hiring/sign.ts';
import { willingness } from '../../src/career/hiring/talks.ts';
import { answerTo, standardClause } from '../../src/career/rules/hiring.ts';
import { personOf } from '../../src/career/people.ts';
import { NEGOTIATION } from '../../src/career/tuning.ts';
import { perKind, type GunKind } from '../../src/sim/gun-kinds.ts';

export const gunned = (
  state: CareerState,
  levels: Partial<Record<GunKind, number>>
): CareerState => ({
  ...state,
  teams: state.teams.map((t, i) =>
    i === YOURS
      ? {
          ...t,
          design: {
            ...t.design,
            guns: perKind((k) => levels[k] ?? t.design.guns[k]),
          },
        }
      : t
  ),
});

export function reported(state: CareerState, id: number): CareerState {
  const applied = apply(state, { type: 'BuyReport', team: YOURS, person: id });
  return applied.ok ? applied.state : state;
}

export function sponsored(state: CareerState, count: number): CareerState {
  let now = state;
  for (let n = 0; n < count; n++) {
    const team = now.teams[YOURS],
      slot = team.sponsors.findIndex((held) => held === null);
    if (slot < 0 || team.offers.length === 0) break;
    const applied = apply(now, {
      type: 'SignSponsor',
      team: YOURS,
      offer: 0,
      slot,
    });
    if (!applied.ok) throw new Error(`SignSponsor refused (${applied.reason})`);
    now = applied.state;
  }
  return now;
}

const REHEARSAL = {
  seed: 'test',
  livery: { dye: 0, pattern: 0 },
  emblem: 0,
} as const;

function sent(state: CareerState, command: Command): CareerState {
  const applied = apply(state, command);
  if (!applied.ok)
    throw new Error(`${command.type} refused (${applied.reason})`);
  return applied.state;
}

function withPolicy(state: CareerState, command: Command): CareerState {
  return sent(runPolicy(state, YOURS).state, command);
}

function approached(state: CareerState, roles: readonly Role[]) {
  let now = state;
  for (const role of roles) {
    const person = now.people.find(
      (p) => p.role === role && p.contract !== null && p.contract.team !== YOURS
    );
    if (!person) continue;
    const applied = apply(now, {
      type: 'Approach',
      team: YOURS,
      person: person.id,
    });
    if (applied.ok) now = applied.state;
  }
  return now;
}

type TeamChoice = { name?: string; livery?: Livery; emblem?: number };

export function rehearsed(
  seed: string = REHEARSAL.seed,
  races = 0,
  approach: readonly Role[] = [],
  chosen: TeamChoice = {}
): CareerState {
  let state = newCareer({
    seed,
    name: chosen.name ?? TEAM_NAMES[0],
    livery: chosen.livery ?? REHEARSAL.livery,
    emblem: chosen.emblem ?? REHEARSAL.emblem,
  });
  for (let n = 0; n < races; n++)
    state = sent(recorded(state, n === races - 1 ? approach : []), {
      type: 'MarkRead',
      team: YOURS,
    });
  return state;
}

export function recorded(
  state: CareerState,
  approach: readonly Role[] = []
): CareerState {
  let now = state;
  if (now.phase === 'offseason')
    now = withPolicy(now, { type: 'FinishOffseason', team: YOURS });
  now = withPolicy(approached(now, approach), {
    type: 'StartRace',
    team: YOURS,
  });
  const result = standInResult(matchSetup(now, { hands: 'player' }));
  return sent(now, { type: 'RecordRace', team: YOURS, result });
}

export function wintered(state: CareerState): CareerState {
  return state.phase === 'offseason'
    ? withPolicy(state, { type: 'FinishOffseason', team: YOURS })
    : state;
}

export function owing(state: CareerState, balance: number): CareerState {
  return {
    ...state,
    teams: state.teams.map((t, i) => (i === YOURS ? { ...t, balance } : t)),
  };
}

type Haggle = 'refuse' | 'counter' | 'sign';

const HEARD: Record<Haggle, ReturnType<typeof answerTo>> = {
  refuse: 'refuses',
  counter: 'counters',
  sign: 'signs',
};

const SAID: Record<Haggle, Talk['answer']> = {
  refuse: 'refused',
  counter: 'countered',
  sign: 'signed',
};

function* termsToTry(): Generator<Terms> {
  const { wage, fee, clause } = NEGOTIATION;
  const fees = [0, 1000, 5000, 20000].filter((f) => f <= fee.most),
    clauses = [null, clause.least, 5000, 50000, clause.most];
  for (const seasons of [2, 1, 3] as const)
    for (const f of fees)
      for (const c of clauses)
        for (let w = wage.least; w <= wage.most; w += wage.step)
          yield { wage: w, seasons, fee: f, clause: c ?? standardClause(w) };
}

function haggle(state: CareerState, id: number, want: Haggle): CareerState {
  const person = personOf(state, id);
  if (person === null) throw new Error(`haggled: no person ${id}`);
  const score = willingness(state, YOURS, person);
  for (const terms of termsToTry()) {
    if (answerTo(score(terms)) !== HEARD[want]) continue;
    const applied = apply(state, {
      type: 'Offer',
      team: YOURS,
      person: id,
      terms,
    });
    if (
      applied.ok &&
      talkWith(applied.state.teams[YOURS], id).answer === SAID[want]
    )
      return applied.state;
  }
  throw new Error(`haggled: no terms make ${person.name} answer ${want}`);
}

export const haggled = (
  state: CareerState,
  id: number,
  plan: readonly Haggle[]
): CareerState => plan.reduce((now, want) => haggle(now, id, want), state);
