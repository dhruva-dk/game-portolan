import { apply, newCareer, runPolicy, type Applied } from './apply.ts';
import type { Command } from './commands.ts';
import { matchSetup } from './fit.ts';
import type { CareerOptions } from './start.ts';
import { standInResult } from './standin.ts';
import { YOURS, type CareerState } from './state.ts';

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

export const racedCareer = (options: CareerOptions, races: number): Applied =>
  racedOn(newCareer(options), races, true);
