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
import { R, bearingAt, normalize, scale, type Vec3 } from '../math/sphere.ts';
import { IDLE, type Thumbs } from './player.ts';
import { teammateBerth, type Side } from './lobby-camera.ts';
import { createLobbySeat } from './lobby-seat.ts';
import { arriving } from './arrival-camera.ts';
import { createChase } from './chase-camera.ts';
import { endingShot, type Ending } from './ending-camera.ts';
import { seenOf } from './deeds.ts';
import { answerTo, createShake } from './camera-shake.ts';
import { createStops, stopFor } from './hit-stops.ts';
import { createState, debugOf, type Berth } from './state.ts';
import { createKit } from './kit.ts';
import { createLootDraw } from './loot-draw.ts';
import { leaderOf, nearestRival, raceOf } from './others.ts';
import {
  UNPRESSED,
  handsOf,
  helmOf,
  pressed,
  sent,
  stepped,
  stopped,
} from './orders.ts';
import { createStatusReport } from './status-report.ts';
import type { Rig } from '../sim/engine.ts';
import type { MatchSetup, ShipValues } from '../sim/setup.ts';
import { watered, type Berthed, type Soundings } from '../sim/depths.ts';
import type { Livery } from '../livery/livery.ts';

export type Jolt = 'built' | 'focused' | 'painted';

export interface DebugDamage {
  wear: 0 | 1 | 2;
}

interface View {
  watch: number;
  hands: boolean;
  look: boolean;
  end: Ending | null;
}

export function createGame(
  world: World,
  anchors: readonly Anchor[],
  soundings: Soundings,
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
    watered(world.planet, soundings, sea.hull),
    start,
    moored
  );
  const chase = createChase(ground, sea.at);
  const clock = fixedClock();
  let down = UNPRESSED,
    between = 0;
  let view: View = { watch: PLAYER, hands: true, look: true, end: null },
    ended = 0;
  let last: ShipPose = {
    position: scale(start.at, R),
    forward: bearingAt(start.at, start.bearing),
    up: start.at,
  };
  let arrival: number | null = null;
  let held: ((s: ShipState) => Helm) | null = null;
  let anchored = false;
  const seat = createLobbySeat(ground, sea.at);
  const shake = createShake(),
    stops = createStops();
  let answered = 0;
  let worn: DebugDamage | null = null;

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
    view = { watch: PLAYER, hands: true, look: true, end: null };
    ended = 0;
    anchored = anchor;
    seat.reset();
    shake.clear();
    stops.clear();
    answered = state.deeds().at(-1)?.seq ?? answered;
    held = null;
    arrival = null;
    last = pose;
    chase.reset(last, state.clock(1));
  };
  const steering = () => view.hands && !anchored && arrival === null;
  const answer = () => {
    const me = view.watch,
      lens = chase.eye();
    for (const d of state.deeds()) {
      if (d.seq <= answered) continue;
      answered = d.seq;
      const a = anchored || arrival !== null ? null : answerTo(d, me);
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
    steering,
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
      const hands = steering() ? read : IDLE;
      if (hands.stick || hands.look.held) held = null;
      down = pressed(down, hands);
      answer();
      shake.update(dt);
      const time = clock(stops.update(dt));
      for (let i = 0; i < time.steps; i++) {
        const v = state.mine();
        const helm = !v
          ? stopped()
          : held
            ? held(v.ship)
            : helmOf(hands.stick, chase.axes);
        state.step(handsOf(helm, chase.sight(), down, !!v));
        down = sent(down);
      }
      down = stepped(down, time.steps);
      between = time.between;
      last = state.poseOf(PLAYER, between) ?? last;
      if (anchored) {
        seat.step(last, read.look, dt, state.clock(between));
        return;
      }
      const followed =
        view.watch === PLAYER
          ? last
          : (state.poseOf(view.watch, between) ?? last);
      ended += dt;
      const look = view.look && arrival === null ? read.look : hands.look;
      chase.update(
        followed,
        look,
        dt,
        state.clock(1),
        state.storm(1),
        endingShot(view.end, ended)
      );
      if (arrival !== null && !arriving((arrival += dt), last, chase.eye()))
        arrival = null;
    },
    snapshot(): Snapshot {
      const eye = chase.eye(),
        time = state.clock(between),
        near = normalize(last.position);
      const seen = anchored
        ? seat.eye(last, time, shake.on)
        : (arrival !== null && arriving(arrival, last, eye)) || shake.on(eye);
      drawn.loot = lootOf(state.loot().pieces, seen.position, near, time);
      drawn.eye = seen;
      drawn.clock = time;
      const st = state.storm(between);
      storm.center = st.center;
      storm.radius = st.radius;
      storm.closing = st.closing && view.end !== 'won';
      drawn.ships = state.drawn(between);
      if (worn) for (const d of drawn.ships) if (d.afloat) d.wear = worn.wear;
      drawn.balls = state.balls(between);
      drawn.blasts = state.blasts();
      drawn.sea = state.sea(between);
      return drawn;
    },
    kit: () => kitOf(state.crew(PLAYER)),
    status: (width = 0, height = 0) =>
      statusOf(
        { watch: view.watch, steering: steering(), last, arrival, between },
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
    start(setup: MatchSetup, liveries: readonly Livery[], berthed?: Berthed) {
      restart(state.start(setup, liveries, berthed));
      arrival = 0;
    },
    anchor() {
      restart(state.anchor(start), true);
    },
    moor(two: boolean, side: Side = 1) {
      seat.side(side);
      const berth = two
        ? teammateBerth(normalize(last.position), last.forward, depth, side)
        : null;
      state.moor(TEAMMATE.id, berth);
    },
    view(next: View) {
      if (next.watch !== view.watch) chase.fly();
      if (next.end !== view.end) ended = 0;
      view = next;
    },
    debug: {
      atSea(setup: MatchSetup, others: readonly Berth[], rig?: Rig) {
        restart(debugOf(state).atSea(setup, start, others, rig));
      },
      rig(rig: Rig, setup: MatchSetup, liveries: readonly Livery[]) {
        restart(debugOf(state).rig(rig, setup, liveries));
        arrival = 0;
      },
      lash(helm: (s: ShipState) => Helm) {
        held = helm;
      },
      sink: debugOf(state).sink,
      shoot: debugOf(state).shoot,
      strew: debugOf(state).strew,
      hurt: debugOf(state).hurt,
      wear(w: DebugDamage | null) {
        worn = w;
      },
    },
  };
}

export type Game = ReturnType<typeof createGame>;
