import type { GunKind } from '../sim/gun-kinds.ts';
import { apply, newCareer, runPolicy, type Applied } from './apply.ts';
import { updateTeam } from './change.ts';
import type { Command } from './commands.ts';
import { designFrom } from './design.ts';
import { matchSetup } from './fit.ts';
import type { CareerOptions } from './start.ts';
import { standInResult } from './standin.ts';
import {
  perLine,
  YOURS,
  type CareerState,
  type Part,
  type Ship,
} from './state.ts';
import { LEVEL_SPAN } from './tuning.ts';

export type Start = { level: number; gun: GunKind; balance: number };

export const startedCareer = (
  options: CareerOptions,
  { level, gun, balance }: Start
): CareerState =>
  updateTeam(newCareer(options), YOURS, (team) => {
    const ship = (): Ship => ({ fitted: perLine(() => level), gun });
    return {
      ...team,
      taste: [gun, ...team.taste.filter((kind) => kind !== gun)],
      balance,
      design: designFrom(
        () => level,
        () => level
      ),
      pick: gun,
      ships: [ship(), ship()],
    };
  });

export const designedAhead = (
  state: CareerState,
  part: Part,
  levels: number
): CareerState =>
  updateTeam(state, YOURS, (team) => ({
    ...team,
    design: {
      ...team.design,
      [part]: Math.min(
        LEVEL_SPAN.most,
        Math.max(...team.ships.map((s) => s.fitted[part])) + levels
      ),
    },
  }));

type Step = (state: CareerState) => Applied;

const kept = (state: CareerState): Applied => ({
  ok: true,
  state,
  refused: [],
});

const then = (applied: Applied, next: Step): Applied =>
  applied.ok ? next(applied.state) : applied;

const withPolicy = (state: CareerState, command: Command): Applied =>
  apply(runPolicy(state, YOURS).state, command);

const decided = (hiring: boolean) => (state: CareerState, command: Command) =>
  hiring ? withPolicy(state, command) : apply(state, command);

const raceSteps = (hiring: boolean): readonly Step[] => [
  (now) =>
    now.phase === 'offseason'
      ? decided(hiring)(now, { type: 'FinishOffseason', team: YOURS })
      : kept(now),
  (now) => decided(hiring)(now, { type: 'StartRace', team: YOURS }),
  (now) =>
    apply(now, {
      type: 'RecordRace',
      team: YOURS,
      result: standInResult(matchSetup(now, { hands: 'player' })),
    }),
  (now) => apply(now, { type: 'MarkRead', team: YOURS }),
];

export const racedOn = (
  state: CareerState,
  races: number,
  hiring: boolean
): Applied =>
  Array.from({ length: races }, () => raceSteps(hiring))
    .flat()
    .reduce(then, kept(state));
