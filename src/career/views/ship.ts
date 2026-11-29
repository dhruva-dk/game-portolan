import { KINDS, type GunKind } from '../../sim/gun-kinds.ts';
import {
  buildPrice,
  buildRefusal,
  fitPrice,
  fitRefusal,
} from '../development.ts';
import { designOf, targetOf } from '../design.ts';
import { nextRace } from '../fit.ts';
import { seatHolder, seatStat } from '../people.ts';
import { designGain, gainRate } from '../rules/development.ts';
import {
  LINES,
  YOURS,
  type CareerState,
  type Line,
  type Team,
} from '../state.ts';
import { LEVEL_SPAN } from '../tuning.ts';

const SHOWN_PER_UNIT = 10;

export type Sailor =
  | { who: 'you' }
  | { who: 'driver'; portrait: number }
  | { who: 'standIn' };

type BuildWhy = 'same' | 'funds';

export type BuildView = {
  fit: GunKind | null;
  cost: number;
  to: number;
  down: boolean;
  faint: boolean;
  why: BuildWhy | null;
};

type FitView = { kind: GunKind; fitted: boolean; build: BuildView };

export type ShipRowView = {
  slot: 0 | 1;
  sailor: Sailor;
  fitted: number;
  build: BuildView;
  fits: FitView[] | null;
};

export type KindView = { kind: GunKind; design: number };

type StopView = { line: Line; focused: boolean };

export type ShipView = {
  line: Line;
  stop: number;
  stops: StopView[];
  designer: number | null;
  design: number;
  scale: { least: number; most: number };
  rows: [ShipRowView, ShipRowView];
  focus: { on: boolean; gain: number; faint: boolean };
  kinds: KindView[] | null;
  pick: GunKind;
  race: number | null;
};

export const shown = (level: number): number =>
  Math.round(level * SHOWN_PER_UNIT) / SHOWN_PER_UNIT;

const lineFocused = (team: Team, line: Line) => team.focus?.line === line;

function sailorOf(state: CareerState, slot: 0 | 1): Sailor {
  if (slot === 0) return { who: 'you' };
  const driver = seatHolder(state, YOURS, 'driver');
  return driver === null
    ? { who: 'standIn' }
    : { who: 'driver', portrait: driver.portrait };
}

function buildOf(state: CareerState, slot: 0 | 1, line: Line): BuildView {
  const team = state.teams[YOURS],
    why = buildRefusal(state, YOURS, slot, line);
  return {
    fit: null,
    cost: why === 'same' ? 0 : buildPrice(state, YOURS, slot, line),
    to: shown(
      Math.max(
        targetOf(team.design, team.ships[slot], line),
        team.ships[slot].fitted[line]
      )
    ),
    down: false,
    faint: why !== null,
    why: why === 'same' || why === 'funds' ? why : null,
  };
}

function fitOf(state: CareerState, slot: 0 | 1, kind: GunKind): BuildView {
  const team = state.teams[YOURS],
    why = fitRefusal(state, YOURS, slot, kind),
    to = shown(team.design.guns[kind]);
  return {
    fit: kind,
    cost: fitPrice(state, YOURS, kind),
    to,
    down: to < shown(team.ships[slot].fitted.gun),
    faint: why !== null,
    why: why === 'same' || why === 'funds' ? why : null,
  };
}

function rowOf(state: CareerState, slot: 0 | 1, line: Line): ShipRowView {
  const team = state.teams[YOURS],
    ship = team.ships[slot],
    build = buildOf(state, slot, line);
  return {
    slot,
    sailor: sailorOf(state, slot),
    fitted: shown(ship.fitted[line]),
    build,
    fits:
      line === 'gun'
        ? KINDS.map((kind) => ({
            kind,
            fitted: ship.gun === kind,
            build: ship.gun === kind ? build : fitOf(state, slot, kind),
          }))
        : null,
  };
}

const kindsOf = (team: Team): KindView[] =>
  KINDS.map((kind) => ({ kind, design: shown(team.design.guns[kind]) }));

export function shipView(state: CareerState, line: Line): ShipView {
  const team = state.teams[YOURS],
    designer = seatHolder(state, YOURS, 'designer'),
    skill = seatStat(state, YOURS, 'designer', line);
  const gain =
    skill === null ? 0 : designGain(skill, gainRate(team.focus, line));
  return {
    line,
    stop: LINES.indexOf(line),
    stops: LINES.map((l) => ({ line: l, focused: lineFocused(team, l) })),
    designer: designer?.portrait ?? null,
    design: shown(designOf(team, line)),
    scale: LEVEL_SPAN,
    rows: [rowOf(state, 0, line), rowOf(state, 1, line)],
    focus: {
      on: lineFocused(team, line),
      gain: Math.round(gain * SHOWN_PER_UNIT) / SHOWN_PER_UNIT,
      faint: designer === null,
    },
    kinds: line === 'gun' ? kindsOf(team) : null,
    pick: team.pick,
    race: state.phase === 'offseason' ? null : nextRace(state).race,
  };
}
