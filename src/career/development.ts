import type { GunKind } from '../sim/gun-kinds.ts';
import { updateShip, updateTeam } from './change.ts';
import type { Reason } from './commands.ts';
import { targetOf } from './design.ts';
import { seatStat } from './lookup.ts';
import { buildCost, fitCost } from './rules/development.ts';
import type { CareerState, Focus, Line } from './state.ts';

const teamThrift = (state: CareerState, team: number): number | null =>
  seatStat(state, team, 'mechanic', 'thrift');

export function buildPrice(
  state: CareerState,
  team: number,
  slot: number,
  line: Line
): number {
  const { design, ships } = state.teams[team];
  return buildCost(
    targetOf(design, ships[slot], line),
    ships[slot].fitted[line],
    teamThrift(state, team)
  );
}

export const fitPrice = (
  state: CareerState,
  team: number,
  kind: GunKind
): number =>
  fitCost(state.teams[team].design.guns[kind], teamThrift(state, team));

export function buildRefusal(
  state: CareerState,
  team: number,
  slot: number,
  line: Line
): Reason | null {
  const { design, ships, balance } = state.teams[team];
  if (ships[slot].fitted[line] >= targetOf(design, ships[slot], line))
    return 'same';
  return balance < buildPrice(state, team, slot, line) ? 'funds' : null;
}

export function build(
  state: CareerState,
  team: number,
  slot: number,
  line: Line
): CareerState {
  const price = buildPrice(state, team, slot, line);
  return updateTeam(state, team, (t) => ({
    ...t,
    balance: t.balance - price,
    ships: updateShip(t.ships, slot, (ship) => ({
      ...ship,
      fitted: { ...ship.fitted, [line]: targetOf(t.design, ship, line) },
    })),
  }));
}

export function fitRefusal(
  state: CareerState,
  team: number,
  slot: number,
  kind: GunKind
): Reason | null {
  const { ships, balance } = state.teams[team];
  if (ships[slot].gun === kind) return 'same';
  return balance < fitPrice(state, team, kind) ? 'funds' : null;
}

export function fitGun(
  state: CareerState,
  team: number,
  slot: number,
  kind: GunKind
): CareerState {
  const price = fitPrice(state, team, kind);
  return updateTeam(state, team, (t) => ({
    ...t,
    balance: t.balance - price,
    ships: updateShip(t.ships, slot, (ship) => ({
      gun: kind,
      fitted: { ...ship.fitted, gun: t.design.guns[kind] },
    })),
  }));
}

export const sameFocus = (a: Focus, b: Focus): boolean =>
  a === null || b === null ? a === b : a.line === b.line;

export const focusRefusal = (
  state: CareerState,
  team: number,
  focus: Focus
): Reason | null => (sameFocus(state.teams[team].focus, focus) ? 'same' : null);

export const setFocus = (
  state: CareerState,
  team: number,
  focus: Focus
): CareerState =>
  updateTeam(state, team, (t) => ({
    ...t,
    focus: focus === null ? null : { line: focus.line },
  }));

export const pickRefusal = (
  state: CareerState,
  team: number,
  kind: GunKind
): Reason | null => (state.teams[team].pick === kind ? 'same' : null);

export const pickGun = (
  state: CareerState,
  team: number,
  kind: GunKind
): CareerState => updateTeam(state, team, (t) => ({ ...t, pick: kind }));
