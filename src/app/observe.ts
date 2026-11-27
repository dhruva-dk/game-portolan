import type { Command } from '../career/commands.ts';
import { YOURS, type CareerState } from '../career/state.ts';

// Your team's part of the career, small enough to log after every command.
export function careerSummary(state: CareerState) {
  const team = state.teams[YOURS];
  return {
    phase: state.phase,
    season: state.season,
    race: state.race,
    unread: state.unread,
    balance: Math.round(team.balance),
    seats: team.seats,
    scoutSeat: team.scoutSeat,
    deals: team.deals,
    approached: team.approached,
    talks: team.talks.map((t) => ({
      person: t.person,
      attempts: t.attempts,
      answer: t.answer,
      counter: t.counter?.wage ?? null,
    })),
    sponsors: team.sponsors.map((s) => s?.sponsor ?? null),
    offers: team.offers.length,
    focus: team.focus,
    reports: state.knowledge.reports,
    seen: state.seen,
  };
}

// Which fields a command replaced: the career's own, and your team's as "you.*".
export function changedFields(before: CareerState, after: CareerState) {
  const differ = (a: object, b: object, prefix: string) => {
    const was = new Map(Object.entries(a));
    return Object.entries(b)
      .filter(([key, value]) => was.get(key) !== value)
      .map(([key]) => prefix + key);
  };
  return [
    ...differ(before, after, '').filter((key) => key !== 'teams'),
    ...differ(before.teams[YOURS], after.teams[YOURS], 'you.'),
  ];
}

// A command without the race result it may carry, which is too big to log.
export const commandOf = (command: Command) =>
  command.type === 'RecordRace'
    ? { type: command.type, forfeited: command.forfeited ?? false }
    : command;
