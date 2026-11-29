import type { Hands } from '../../src/sim/controls.ts';
import type { Waters } from '../../src/sim/depths.ts';
import type { Match } from '../../src/sim/engine.ts';
import { PLAYER } from '../../src/sim/match.ts';
import type { MatchResult } from '../../src/sim/result.ts';
import { rulesOf } from '../../src/sim/rules.ts';
import type { MatchSetup } from '../../src/sim/setup.ts';
import { checkedSetup } from '../../src/sim/setup-check.ts';
import type { Helm, ShipState } from '../../src/sim/ship.ts';
import { simStateOf, type SimState } from '../../src/sim/match-state.ts';
import { started } from '../../src/sim/race-start.ts';
import { standingOf, viewOf } from '../../src/sim/match-view.ts';
import { sinkOutright } from '../../src/sim/step/sink.ts';
import { stepSim } from '../../src/sim/step/step.ts';
import { closings, createStorm } from '../../src/sim/storm.ts';
import { createTally } from '../../src/sim/tally.ts';

export interface HeldMatch extends Match {
  readonly state: SimState;
  helm: ((s: ShipState) => Helm) | null;
}

export function heldMatch(setup: MatchSetup, waters: Waters): HeldMatch {
  const { ships } = checkedSetup(setup);
  const table = rulesOf(setup.storm, setup.stormSpeed).storm;
  const s = simStateOf(waters, {
    seed: setup.match,
    heals: setup.heals,
    storm: createStorm(setup.match, waters.depth, table),
    closed: closings(table),
  });
  const view = viewOf(s);
  const held: HeldMatch = {
    helm: null,
    step(hands: Hands) {
      const hold = held.helm,
        mine = view.mine();
      if (!hold || !mine) return stepSim(s, hands);
      const { course, throttle } = hold(mine.ship);
      stepSim(s, { ...hands, course, throttle });
    },
    sink(id: number, by: number | null) {
      sinkOutright(s, id, by);
    },
    get done() {
      return s.tally?.made() != null;
    },
    result(): MatchResult {
      const by = s.teams ?? [PLAYER];
      return (s.tally ?? createTally(by, [])).result(standingOf(s));
    },
    view,
    state: s,
  };
  started(s, ships, waters.berthed);
  return held;
}
