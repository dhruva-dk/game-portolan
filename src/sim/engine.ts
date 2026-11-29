import { checkedSetup } from './setup-check.ts';
import type { Hands } from './controls.ts';
import type { Waters } from './depths.ts';
import { PLAYER } from './match.ts';
import type { MatchResult } from './result.ts';
import { rulesOf } from './rules.ts';
import type { MatchSetup, ShipValues } from './setup.ts';
import { calm, closings, createStorm } from './storm.ts';
import { resultOf, tallyOf } from './tally.ts';
import { simStateOf, type Course, type SimState } from './match-state.ts';
import { anchored } from './launch.ts';
import { started } from './race-start.ts';
import { standingOf, viewOf, type MatchView } from './match-view.ts';
import { sinkOutright } from './step/sink.ts';
import { stepSim } from './step/step.ts';
import type { Vec3 } from '../math/sphere.ts';

export type { Sinking, Stepped } from './match-state.ts';
export type { Afloat } from './match-view.ts';
export type { MatchResult } from './result.ts';
export type { Storm } from './storm.ts';
export type { LootField } from './loot.ts';
export type { Hands } from './controls.ts';
export { NO_TICK, STEP, blendPose, ticked, type Tick } from './fixed-step.ts';
export { pose, ride, settled, type Ride } from './ride.ts';
export { shipAt, type Helm, type ShipState } from './ship.ts';

export type Match = {
  step(hands: Hands): void;
  sink(id: number, by: number | null): void;
  readonly done: boolean;
  result(): MatchResult;
  readonly view: MatchView;
};

function courseOf(setup: MatchSetup, depth: (p: Vec3) => number): Course {
  const table = rulesOf(setup.storm, setup.stormSpeed).storm;
  return {
    seed: setup.match,
    heals: setup.heals,
    storm: createStorm(setup.match, depth, table),
    closed: closings(table),
  };
}

function played(
  waters: Waters,
  course: Course,
  begin: (s: SimState) => void
): Match {
  const s = simStateOf(waters, course);
  const view = viewOf(s);
  const match: Match = {
    step(hands: Hands) {
      stepSim(s, hands);
    },
    sink(id: number, by: number | null) {
      sinkOutright(s, id, by);
    },
    get done() {
      return s.tally?.made != null;
    },
    result(): MatchResult {
      const by = s.teams ?? [PLAYER];
      return resultOf(s.tally ?? tallyOf(by, []), standingOf(s));
    },
    view,
  };
  begin(s);
  return match;
}

export function createMatch(setup: MatchSetup, waters: Waters): Match {
  const { ships } = checkedSetup(setup);
  return played(waters, courseOf(setup, waters.depth), (s) =>
    started(s, ships, waters.dealt)
  );
}

export function createIdleMatch(
  waters: Waters,
  at: { at: Vec3; bearing: number },
  values: ShipValues
): Match {
  return played(
    waters,
    { seed: 0, heals: null, storm: () => calm(at.at), closed: [] },
    (s) => anchored(s, at, values)
  );
}
