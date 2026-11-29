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
import {
  anchorDropped,
  playStateOf,
  raceBegun,
  sinkInPlace,
  stepInPlace,
  type PlayState,
} from './matches.ts';
import { born, clock } from './match-clock.ts';
import {
  after,
  alive,
  crew,
  done,
  loot,
  mine,
  order,
  result,
  share,
  ships,
  sinkings,
  storm,
  teams,
  vessels,
} from './match-reads.ts';
import {
  balls,
  blasts,
  deeds,
  drawn,
  poseOf,
  seaHeld,
  seaOf,
} from './match-draw.ts';
import {
  anchored,
  inLivery,
  inLook,
  livery,
  withGun,
  withMate,
} from './outfit.ts';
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
  const state = anchorDropped(
    playStateOf(
      watersFrom(world.planet, charts, sea.hull),
      start,
      idle,
      createMatch
    ),
    start
  );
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
  sink(id: number, by: number | null): void;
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
  const ticks = fixedClock();
  let g: GameState = gameStateAt(start),
    play = state;
  const seat = lobbySeatOf(ground, sea.at);
  const shake = shakeOf(),
    shakeOn = (eye: Eye) => shakenEye(shake, eye),
    stops = stopsOf();

  const lootDrawn = lootDrawnOf(sea.at);
  const statusReport = statusReportOf(start, idle, { depth, rises }, lens);
  const stormDraw: StormDraw = {
    center: storm(play, 0).center,
    radius: storm(play, 0).radius,
    closing: false,
  };
  const scene: Snapshot = {
    eye: chaseEye(chase),
    clock: 0,
    storm: stormDraw,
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
    g = restarted(g, pose, anchor, deeds(play).at(-1)?.seq);
    resetChase(chase, g.last, clock(play, 1));
  };
  const answer = () => {
    const me = g.view.watch,
      eyeNow = chaseEye(chase);
    for (const d of deeds(play)) {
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
  restart(after(play, PLAYER)!, anchored(play));

  return {
    steering: () => steering(g),
    wear(l: Livery): Livery {
      play = inLivery(play, l);
      return livery(play);
    },
    worn: () => livery(play),
    paint(look: Look) {
      play = inLook(play, look);
    },
    arm(kind: GunKind | null) {
      play = withGun(play, kind);
    },
    jolt(kind: Jolt) {
      playShake(shake, CAMERA[kind], 1);
    },
    stage: (to: Staging | null, eased?: boolean) => stageSeat(seat, to, eased),
    hasten(within: () => boolean): number {
      let steps = 0;
      while (!done(play) && within()) {
        play = stepInPlace(
          play,
          handsOf(stopped(), chaseSight(chase), UNPRESSED, false)
        );
        steps++;
      }
      return steps * STEP;
    },
    step(dt: number, read: Thumbs) {
      const hands = handsIn(g, read);
      g = touched(g, hands);
      answer();
      stepShake(shake, dt);
      const time = ticks(slowed(stops, dt));
      for (let i = 0; i < time.steps; i++) {
        const v = mine(play);
        const helm = v ? helmOf(hands.stick, axes) : stopped();
        play = stepInPlace(play, handsOf(helm, chaseSight(chase), g.down, !!v));
        g = handed(g);
      }
      g = steppedTo(
        g,
        time.steps,
        time.between,
        poseOf(play, PLAYER, time.between)
      );
      if (g.anchored) {
        stepSeat(seat, g.last, read.look, dt, clock(play, g.between));
        return;
      }
      const followed =
        g.view.watch === PLAYER
          ? g.last
          : (poseOf(play, g.view.watch, g.between) ?? g.last);
      g = endedBy(g, dt);
      followChase(
        chase,
        followed,
        lookFrom(g, read, hands),
        dt,
        clock(play, 1),
        storm(play, 1),
        endingShot(g.view.end, g.ended)
      );
      g = arrivedBy(g, dt);
      if (g.arrival !== null && !arriving(g.arrival, g.last, chaseEye(chase)))
        g = arrived(g);
    },
    snapshot(): Snapshot {
      const eye = chaseEye(chase),
        time = clock(play, g.between),
        near = normalize(g.last.position);
      const seen = g.anchored
        ? seatEye(seat, g.last, time, shakeOn)
        : (g.arrival !== null && arriving(g.arrival, g.last, eye)) ||
          shakeOn(eye);
      scene.loot = drawLoot(
        lootDrawn,
        loot(play).pieces,
        seen.position,
        near,
        time,
        (id) => born(play, id)
      );
      scene.eye = seen;
      scene.clock = time;
      const st = storm(play, g.between);
      stormDraw.center = st.center;
      stormDraw.radius = st.radius;
      stormDraw.closing = st.closing && g.view.end !== 'won';
      scene.ships = drawn(play, g.between);
      scene.balls = balls(play, g.between);
      scene.blasts = blasts(play);
      play = seaHeld(play);
      scene.sea = seaOf(play);
      return scene;
    },
    kit: () => kitOf(crew(play, PLAYER)),
    status: (width = 0, height = 0) =>
      statusAt(
        statusReport,
        play,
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
    sinkings: () => sinkings(play),
    forfeit() {
      play = sinkInPlace(play, PLAYER, null);
    },
    sink(id: number, by: number | null) {
      play = sinkInPlace(play, id, by);
    },
    share: () => share(play, PLAYER),
    ships: () => ships(play),
    alive: () => alive(play),
    leader: () => leaderOf(PLAYER, alive(play), teams(play), () => order(play)),
    rival(): number | null {
      const own = mine(play);
      if (!own) return null;
      return nearestRival(
        PLAYER,
        own.ship.at,
        vessels(play),
        alive(play),
        teams(play)
      );
    },
    race: () => raceOf(PLAYER, teams(play), done(play), () => order(play)),
    done: () => done(play),
    result: () => result(play),
    start(setup: MatchSetup, liveries: readonly Livery[], dealt?: MatchSpawns) {
      play = raceBegun(play, setup, teamLook(setup, liveries), dealt);
      restart(after(play, PLAYER)!);
      g = launched(g);
    },
    anchor() {
      play = anchorDropped(play, start);
      restart(after(play, PLAYER)!, true);
    },
    teamUp(two: boolean, side: Side = 1) {
      seat.seat.side = side;
      const place = two
        ? teammatePlace(normalize(g.last.position), g.last.forward, depth, side)
        : null;
      play = withMate(play, TEAMMATE.id, place);
    },
    view(next: View) {
      if (next.watch !== g.view.watch) flyChase(chase);
      g = viewed(g, next);
    },
  };
}
