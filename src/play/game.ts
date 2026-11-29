import { TEAMMATE, CAMERA } from './tuning.ts';
import type { World } from '../planet/world.ts';
import { fixedClock, STEP } from '../sim/fixed-step.ts';
import { RIDE } from '../sim/tuning.ts';
import { PLAYER } from '../sim/match.ts';
import type { Helm, ShipState } from '../sim/ship.ts';
import type { Snapshot, StormDraw } from '../render/snapshot.ts';
import { createSwell } from '../planet/sea/swell.ts';
import type { Anchor } from '../planet/lattice.ts';
import type { ShipPose } from '../sim/pose.ts';
import { normalize, type Vec3 } from '../math/sphere.ts';
import type { Thumbs } from './player.ts';
import { teammateBerth, type Side } from './lobby-camera.ts';
import { createLobbySeat } from './lobby-seat.ts';
import { arriving } from './arrival-camera.ts';
import { createChase } from './chase-camera.ts';
import { endingShot } from './ending-camera.ts';
import { seenOf } from './deeds.ts';
import { answerTo, createShake } from './camera-shake.ts';
import { createStops, stopFor } from './hit-stops.ts';
import { createState, debugOf, type Berth } from './state.ts';
import { createKit } from './kit.ts';
import { createLootDraw } from './loot-draw.ts';
import { leaderOf, nearestRival, raceOf } from './others.ts';
import { UNPRESSED, handsOf, helmOf, stopped } from './orders.ts';
import {
  answered,
  arrived,
  arrivedBy,
  endedBy,
  gameStateAt,
  handed,
  handsIn,
  withHeldHelm,
  launched,
  lookFrom,
  restarted,
  steering,
  steppedTo,
  touched,
  unanswering,
  viewed,
  withDebugDamage,
  type DebugDamage,
  type GameState,
  type View,
} from './game-state.ts';
import { createStatusReport } from './status-report.ts';
import type { Rig } from '../sim/engine.ts';
import type { MatchSetup, ShipValues } from '../sim/setup.ts';
import {
  watersFrom,
  type MatchBerths,
  type WaterCharts,
} from '../sim/depths.ts';
import type { Livery } from '../livery/livery.ts';

export type Jolt = 'built' | 'focused' | 'painted';

export type { DebugDamage };

export function createGame(
  world: World,
  anchors: readonly Anchor[],
  charts: WaterCharts,
  start: { at: Vec3; bearing: number },
  moored: ShipValues
) {
  const ground = world.planet.height,
    depth = (p: Vec3) => -ground(p),
    rises = world.planet.rises;
  const sea = createSwell(anchors, ground, world.climate.seaWind, {
    shortest: RIDE.shortest,
  });
  const state = createState(
    watersFrom(world.planet, charts, sea.hull),
    start,
    moored
  );
  const chase = createChase(ground, sea.at);
  const clock = fixedClock();
  let g: GameState = gameStateAt(start);
  const seat = createLobbySeat(ground, sea.at);
  const shake = createShake(),
    stops = createStops();

  const kitOf = createKit();
  const lootOf = createLootDraw({ rise: sea.at, born: state.born });
  const statusOf = createStatusReport(
    state,
    start,
    moored,
    { depth, rises },
    chase
  );
  const storm: StormDraw = {
    center: state.storm(0).center,
    radius: state.storm(0).radius,
    closing: false,
  };
  const drawn: Snapshot = {
    eye: chase.eye(),
    clock: 0,
    storm,
    ships: [],
    own: PLAYER,
    balls: [],
    loot: [],
    blasts: [],
  };

  const restart = (pose: ShipPose, anchor = false) => {
    seat.reset();
    shake.clear();
    stops.clear();
    g = restarted(g, pose, anchor, state.deeds().at(-1)?.seq);
    chase.reset(g.last, state.clock(1));
  };
  const answer = () => {
    const me = g.view.watch,
      lens = chase.eye();
    for (const d of state.deeds()) {
      if (d.seq <= g.answered) continue;
      g = answered(g, d.seq);
      const a = unanswering(g) ? null : answerTo(d, me);
      if (!a) continue;
      const seen = seenOf(d, lens, 0, 0);
      shake.play(
        a.answer,
        a.strength,
        d.ship === me ? undefined : seen.bearing,
        seen.meters
      );
      const stop = stopFor(d, me);
      if (stop) stops.request(stop.stop, stop.strength);
    }
  };
  restart(state.anchor(start), true);

  return {
    steering: () => steering(g),
    wear: state.wear,
    worn: state.worn,
    paint: state.paint,
    arm: state.arm,
    jolt(kind: Jolt) {
      shake.play(CAMERA[kind], 1);
    },
    stage: seat.stage,
    hasten(within: () => boolean): number {
      let steps = 0;
      while (!state.done() && within()) {
        state.step(handsOf(stopped(), chase.sight(), UNPRESSED, false));
        steps++;
      }
      return steps * STEP;
    },
    step(dt: number, read: Thumbs) {
      const hands = handsIn(g, read);
      g = touched(g, hands);
      answer();
      shake.update(dt);
      const time = clock(stops.update(dt));
      for (let i = 0; i < time.steps; i++) {
        const v = state.mine();
        const helm = !v
          ? stopped()
          : g.held
            ? g.held(v.ship)
            : helmOf(hands.stick, chase.axes);
        state.step(handsOf(helm, chase.sight(), g.down, !!v));
        g = handed(g);
      }
      g = steppedTo(
        g,
        time.steps,
        time.between,
        state.poseOf(PLAYER, time.between)
      );
      if (g.anchored) {
        seat.step(g.last, read.look, dt, state.clock(g.between));
        return;
      }
      const followed =
        g.view.watch === PLAYER
          ? g.last
          : (state.poseOf(g.view.watch, g.between) ?? g.last);
      g = endedBy(g, dt);
      chase.update(
        followed,
        lookFrom(g, read, hands),
        dt,
        state.clock(1),
        state.storm(1),
        endingShot(g.view.end, g.ended)
      );
      g = arrivedBy(g, dt);
      if (g.arrival !== null && !arriving(g.arrival, g.last, chase.eye()))
        g = arrived(g);
    },
    snapshot(): Snapshot {
      const eye = chase.eye(),
        time = state.clock(g.between),
        near = normalize(g.last.position);
      const seen = g.anchored
        ? seat.eye(g.last, time, shake.on)
        : (g.arrival !== null && arriving(g.arrival, g.last, eye)) ||
          shake.on(eye);
      drawn.loot = lootOf(state.loot().pieces, seen.position, near, time);
      drawn.eye = seen;
      drawn.clock = time;
      const st = state.storm(g.between);
      storm.center = st.center;
      storm.radius = st.radius;
      storm.closing = st.closing && g.view.end !== 'won';
      drawn.ships = state.drawn(g.between);
      const damage = g.debugDamage;
      if (damage)
        for (const d of drawn.ships) if (d.afloat) d.wear = damage.wear;
      drawn.balls = state.balls(g.between);
      drawn.blasts = state.blasts();
      drawn.sea = state.sea(g.between);
      return drawn;
    },
    kit: () => kitOf(state.crew(PLAYER)),
    status: (width = 0, height = 0) =>
      statusOf(
        {
          watch: g.view.watch,
          steering: steering(g),
          last: g.last,
          arrival: g.arrival,
          between: g.between,
        },
        width,
        height
      ),
    sinkings: state.sinkings,
    forfeit: () => debugOf(state).sink(PLAYER, null),
    share: () => state.share(PLAYER),
    ships: state.ships,
    alive: state.alive,
    leader: () => leaderOf(PLAYER, state.alive(), state.teams(), state.order),
    rival(): number | null {
      const mine = state.mine();
      if (!mine) return null;
      return nearestRival(
        PLAYER,
        mine.ship.at,
        state.vessels(),
        state.alive(),
        state.teams()
      );
    },
    race: () => raceOf(PLAYER, state.teams(), state.done(), state.order),
    done: state.done,
    result: state.result,
    start(
      setup: MatchSetup,
      liveries: readonly Livery[],
      berthed?: MatchBerths
    ) {
      restart(state.start(setup, liveries, berthed));
      g = launched(g);
    },
    anchor() {
      restart(state.anchor(start), true);
    },
    moor(two: boolean, side: Side = 1) {
      seat.side(side);
      const berth = two
        ? teammateBerth(normalize(g.last.position), g.last.forward, depth, side)
        : null;
      state.moor(TEAMMATE.id, berth);
    },
    view(next: View) {
      if (next.watch !== g.view.watch) chase.fly();
      g = viewed(g, next);
    },
    debug: {
      atSea(setup: MatchSetup, others: readonly Berth[], rig?: Rig) {
        restart(debugOf(state).atSea(setup, start, others, rig));
      },
      rig(rig: Rig, setup: MatchSetup, liveries: readonly Livery[]) {
        restart(debugOf(state).rig(rig, setup, liveries));
        g = launched(g);
      },
      holdHelm(helm: (s: ShipState) => Helm) {
        g = withHeldHelm(g, helm);
      },
      sink: debugOf(state).sink,
      shoot: debugOf(state).shoot,
      strew: debugOf(state).strew,
      hurt: debugOf(state).hurt,
      wear(w: DebugDamage | null) {
        g = withDebugDamage(g, w);
      },
    },
  };
}

export type Game = ReturnType<typeof createGame>;
