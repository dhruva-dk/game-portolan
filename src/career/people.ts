import {
  ROLES,
  STATS,
  type CareerState,
  type Owner,
  type Person,
  type Role,
} from './state.ts';

export const personOf = (state: CareerState, id: number): Person | null =>
  state.people.find((person) => person.id === id) ?? null;

export function ownerOf(state: CareerState, id: number): Owner | null {
  for (const { owner } of state.teams)
    if (owner !== null && owner.id === id) return owner;
  return null;
}

export const employees = (state: CareerState, team: number): Person[] =>
  ROLES.flatMap((role) =>
    state.people.filter(
      (person) => person.role === role && person.contract?.team === team
    )
  );

export function seatHolder(
  state: CareerState,
  team: number,
  role: Role
): Person | null {
  const id = state.teams[team].seats[role];
  return id === null ? null : personOf(state, id);
}

export function seatStat(
  state: CareerState,
  team: number,
  role: Role,
  stat: string
): number | null {
  const person = seatHolder(state, team, role);
  return person === null ? null : person.stats[STATS[role].indexOf(stat)];
}
