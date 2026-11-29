import { TEAMMATE, CAMERA } from './tuning.ts';
import type { World } from '../planet/world.ts';
import {
  type MatchSpawns,
  type WaterCharts,
  watersFrom,
} from '../sim/depths.ts';
import {
  createMatch,
  fixedClock,
  STEP,
  type Afloat,
  type MatchResult,
  type Sinking,
} from '../sim/engine.ts';
import type { GunKind } from '../sim/gun-kinds.ts';
import { PLAYER, type Report } from '../sim/match.ts';
import type { ShipPose } from '../sim/pose.ts';
import type { MatchSetup, ShipValues } from '../sim/setup.ts';
import { RIDE } from '../sim/tuning.ts';
import type { Eye, Look, Snapshot, StormDraw } from '../render/snapshot.ts';
import { createSwell, type Swell } from '../planet/sea/swell.ts';
import type { Anchor } from '../planet/lattice.ts';
import { normalize, type Vec3 } from '../math/sphere.ts';
import type { Thumbs } from './thumbs.ts';
import { teammatePlace, type Side } from './lobby-camera.ts';
import {
  lobbySeatOf,
  resetSeat,
  seatEye,
  stageSeat,
  stepSeat,
  type Staging,
} from './lobby-seat.ts';
import { arriving } from './arrival-camera.ts';
import {
  chaseAxes,
  chaseEye,
  chaseOf,
  chaseSight,
  flyChase,
  followChase,
  resetChase,
} from './chase-camera.ts';
import { endingShot } from './ending-camera.ts';
import { seenOf } from './moments.ts';
import {
  answerTo,
  clearShake,
  playShake,
  shakeOf,
  shakenEye,
  stepShake,
} from './camera-shake.ts';
import {
  clearStops,
  requestStop,
  stopFor,
  slowed,
  stopsOf,
} from './hit-stops.ts';
import { createState, type PlayState } from './matches.ts';
import { teamLook } from './dressing.ts';
import { kitOf } from './kit.ts';
import { drawLoot, lootDrawnOf } from './loot-draw.ts';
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
  launched,
  lookFrom,
  restarted,
  steering,
  steppedTo,
  touched,
  unanswering,
  viewed,
  type GameState,
  type View,
} from './frame-state.ts';
import { statusAt, statusReportOf } from './status-report.ts';
import type { Kit, Status } from './status.ts';
import type { Livery } from '../livery/livery.ts';

export type Jolt = 'built' | 'focused' | 'painted';

interface GameParts {
  readonly sea: Swell;
  readonly state: PlayState;
}

export function idleAt(
  world: World,
  anchors: readonly Anchor[],
  charts: WaterCharts,
  start: { at: Vec3; bearing: number },
  idle: ShipValues
): GameParts {
  const sea = createSwell(anchors, world.planet.height, world.climate.seaWind, {
    shortest: RIDE.shortest,
  });
  const state = createState(
    watersFrom(world.planet, charts, sea.hull),
    start,
    idle,
    createMatch
  );
  state.anchor(start);
  return { sea, state };
}

export interface Game {
  steering(): boolean;
  wear(l: Livery): Livery;
  worn(): Livery;
  paint(look: Look): void;
  arm(kind: GunKind | null): void;
  jolt(kind: Jolt): void;
  stage(to: Staging | null, eased?: boolean): void;
  hasten(within: () => boolean): number;
  step(dt: number, read: Thumbs): void;
  snapshot(): Snapshot;
  kit(): Kit;
  status(width?: number, height?: number): Status;
  sinkings(): readonly Sinking[];
  forfeit(): void;
  share(): number;
  ships(): Afloat[];
  alive(): readonly number[];
  leader(): number | null;
  rival(): number | null;
  race(): Report['race'] | null;
  done(): boolean;
  result(): MatchResult;
  start(
    setup: MatchSetup,
    liveries: readonly Livery[],
    dealt?: MatchSpawns
  ): void;
  anchor(): void;
  teamUp(two: boolean, side?: Side): void;
  view(next: View): void;
}

export function createGame(
  world: World,
  { sea, state }: GameParts,
  start: { at: Vec3; bearing: number },
  idle: ShipValues
): Game {
  const ground = world.planet.height,
    depth = (p: Vec3) => -ground(p),
    rises = world.planet.rises;
  const chase = chaseOf(ground, sea.at),
    axes = () => chaseAxes(chase),
    lens = { eye: () => chaseEye(chase), axes, sight: () => chaseSight(chase) };
  const clock = fixedClock();
  let g: GameState = gameStateAt(start);
  const seat = lobbySeatOf(ground, sea.at);
  const shake = shakeOf(),
    shakeOn = (eye: Eye) => shakenEye(shake, eye),
    stops = stopsOf();

  const lootDrawn = lootDrawnOf({ rise: sea.at, born: state.born });
  const statusReport = statusReportOf(
    state,
    start,
    idle,
    { depth, rises },
    lens
  );
  const storm: StormDraw = {
    center: state.storm(0).center,
    radius: state.storm(0).radius,
    closing: false,
  };
  const drawn: Snapshot = {
    eye: chaseEye(chase),
    clock: 0,
    storm,
    ships: [],
    own: PLAYER,
    balls: [],
    loot: [],
    blasts: [],
  };

  const restart = (pose: ShipPose, anchor = false) => {
    resetSeat(seat);
    clearShake(shake);
    clearStops(stops);
    g = restarted(g, pose, anchor, state.deeds().at(-1)?.seq);
    resetChase(chase, g.last, state.clock(1));
  };
  const answer = () => {
    const me = g.view.watch,
      eyeNow = chaseEye(chase);
    for (const d of state.deeds()) {
      if (d.seq <= g.answered) continue;
      g = answered(g, d.seq);
      const a = unanswering(g) ? null : answerTo(d, me);
      if (!a) continue;
      const seen = seenOf(d, eyeNow, 0, 0);
      playShake(
        shake,
        a.answer,
        a.strength,
        d.ship === me ? undefined : seen.bearing,
        seen.meters
      );
      const stop = stopFor(d, me);
      if (stop) requestStop(stops, stop.stop, stop.strength);
    }
  };
  restart(state.after(PLAYER)!, state.anchored());

  return {
    steering: () => steering(g),
    wear: state.wear,
    worn: state.worn,
    paint: state.paint,
    arm: state.arm,
    jolt(kind: Jolt) {
      playShake(shake, CAMERA[kind], 1);
    },
    stage: (to: Staging | null, eased?: boolean) => stageSeat(seat, to, eased),
    hasten(within: () => boolean): number {
      let steps = 0;
      while (!state.done() && within()) {
        state.step(handsOf(stopped(), chaseSight(chase), UNPRESSED, false));
        steps++;
      }
      return steps * STEP;
    },
    step(dt: number, read: Thumbs) {
      const hands = handsIn(g, read);
      g = touched(g, hands);
      answer();
      stepShake(shake, dt);
      const time = clock(slowed(stops, dt));
      for (let i = 0; i < time.steps; i++) {
        const v = state.mine();
        const helm = v ? helmOf(hands.stick, axes) : stopped();
        state.step(handsOf(helm, chaseSight(chase), g.down, !!v));
        g = handed(g);
      }
      g = steppedTo(
        g,
        time.steps,
        time.between,
        state.poseOf(PLAYER, time.between)
      );
      if (g.anchored) {
        stepSeat(seat, g.last, read.look, dt, state.clock(g.between));
        return;
      }
      const followed =
        g.view.watch === PLAYER
          ? g.last
          : (state.poseOf(g.view.watch, g.between) ?? g.last);
      g = endedBy(g, dt);
      followChase(
        chase,
        followed,
        lookFrom(g, read, hands),
        dt,
        state.clock(1),
        state.storm(1),
        endingShot(g.view.end, g.ended)
      );
      g = arrivedBy(g, dt);
      if (g.arrival !== null && !arriving(g.arrival, g.last, chaseEye(chase)))
        g = arrived(g);
    },
    snapshot(): Snapshot {
      const eye = chaseEye(chase),
        time = state.clock(g.between),
        near = normalize(g.last.position);
      const seen = g.anchored
        ? seatEye(seat, g.last, time, shakeOn)
        : (g.arrival !== null && arriving(g.arrival, g.last, eye)) ||
          shakeOn(eye);
      drawn.loot = drawLoot(
        lootDrawn,
        state.loot().pieces,
        seen.position,
        near,
        time
      );
      drawn.eye = seen;
      drawn.clock = time;
      const st = state.storm(g.between);
      storm.center = st.center;
      storm.radius = st.radius;
      storm.closing = st.closing && g.view.end !== 'won';
      drawn.ships = state.drawn(g.between);
      drawn.balls = state.balls(g.between);
      drawn.blasts = state.blasts();
      drawn.sea = state.sea(g.between);
      return drawn;
    },
    kit: () => kitOf(state.crew(PLAYER)),
    status: (width = 0, height = 0) =>
      statusAt(
        statusReport,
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
    forfeit: () => state.sink(PLAYER, null),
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
    start(setup: MatchSetup, liveries: readonly Livery[], dealt?: MatchSpawns) {
      restart(state.start(setup, teamLook(setup, liveries), dealt));
      g = launched(g);
    },
    anchor() {
      restart(state.anchor(start), true);
    },
    teamUp(two: boolean, side: Side = 1) {
      seat.seat.side = side;
      const place = two
        ? teammatePlace(normalize(g.last.position), g.last.forward, depth, side)
        : null;
      state.placeMate(TEAMMATE.id, place);
    },
    view(next: View) {
      if (next.watch !== g.view.watch) flyChase(chase);
      g = viewed(g, next);
    },
  };
}
