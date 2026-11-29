import { TEAMMATE } from './tuning.ts';
import type { MatchSpawns } from '../sim/depths.ts';
import { NO_TICK, ticked, type Tick } from '../sim/engine.ts';
import { PLAYER } from '../sim/match.ts';
import type { ShipPose } from '../sim/pose.ts';
import type { MatchSetup, ShipValues } from '../sim/setup.ts';
import type { Eye, Snapshot, StormDraw } from '../render/snapshot.ts';
import type { Swell } from '../planet/sea/swell.ts';
import type { World } from '../planet/world.ts';
import { normalize, type Vec3 } from '../math/sphere.ts';
import type { Livery } from '../livery/livery.ts';
import type { Thumbs } from './thumbs.ts';
import { teammatePlace, type Side } from './lobby-camera.ts';
import {
  lobbySeatOf,
  resetSeat,
  seatEye,
  stepSeat,
  type LobbySeat,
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
  type Chase,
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
  type Shake,
} from './camera-shake.ts';
import {
  clearStops,
  requestStop,
  stopFor,
  slowed,
  stopsOf,
  type Stops,
} from './hit-stops.ts';
import {
  anchorDropped,
  raceBegun,
  stepInPlace,
  type PlayState,
} from './matches.ts';
import { born, clock } from './match-clock.ts';
import { after, loot, mine, storm } from './match-reads.ts';
import {
  balls,
  blasts,
  deeds,
  drawn,
  poseOf,
  seaHeld,
  seaOf,
} from './match-draw.ts';
import { anchored, withMate } from './outfit.ts';
import { teamLook } from './dressing.ts';
import { drawLoot, lootDrawnOf, type LootDrawn } from './loot-draw.ts';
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
  steppedTo,
  touched,
  unanswering,
  viewed,
  type GameState,
  type View,
} from './frame-state.ts';
import { statusReportOf, type StatusReport } from './status-report.ts';

export interface Playing {
  readonly game: GameState;
  readonly play: PlayState;
  readonly tick: Tick;
  readonly start: { at: Vec3; bearing: number };
  readonly depth: (p: Vec3) => number;
  readonly chase: Chase;
  readonly axes: () => { ahead: Vec3; right: Vec3 };
  readonly seat: LobbySeat;
  readonly shake: Shake;
  readonly shaken: (eye: Eye) => Eye;
  readonly stops: Stops;
  readonly lootDrawn: LootDrawn;
  readonly report: StatusReport;
  readonly storm: StormDraw;
  readonly scene: Snapshot;
}

function restartedAt(at: Playing, pose: ShipPose, anchor = false): Playing {
  resetSeat(at.seat);
  clearShake(at.shake);
  clearStops(at.stops);
  const game = restarted(at.game, pose, anchor, deeds(at.play).at(-1)?.seq);
  resetChase(at.chase, game.last, clock(at.play, 1));
  return { ...at, game };
}

export function playingOf(
  world: World,
  sea: Swell,
  play: PlayState,
  start: { at: Vec3; bearing: number },
  idle: ShipValues
): Playing {
  const ground = world.planet.height,
    depth = (p: Vec3) => -ground(p),
    chase = chaseOf(ground, sea.at),
    axes = () => chaseAxes(chase),
    lens = { eye: () => chaseEye(chase), axes, sight: () => chaseSight(chase) },
    shake = shakeOf(),
    stormDraw: StormDraw = {
      center: storm(play, 0).center,
      radius: storm(play, 0).radius,
      closing: false,
    };
  return restartedAt(
    {
      game: gameStateAt(start),
      play,
      tick: NO_TICK,
      start,
      depth,
      chase,
      axes,
      seat: lobbySeatOf(ground, sea.at),
      shake,
      shaken: (eye: Eye) => shakenEye(shake, eye),
      stops: stopsOf(),
      lootDrawn: lootDrawnOf(sea.at),
      report: statusReportOf(
        start,
        idle,
        { depth, rises: world.planet.rises },
        lens
      ),
      storm: stormDraw,
      scene: {
        eye: chaseEye(chase),
        clock: 0,
        storm: stormDraw,
        ships: [],
        own: PLAYER,
        balls: [],
        loot: [],
        blasts: [],
      },
    },
    after(play, PLAYER)!,
    anchored(play)
  );
}

export const withPlay = (at: Playing, play: PlayState): Playing => ({
  ...at,
  play,
});

function answeredFor(at: Playing, game: GameState): GameState {
  const me = game.view.watch,
    eye = chaseEye(at.chase);
  for (const d of deeds(at.play)) {
    if (d.seq <= game.answered) continue;
    game = answered(game, d.seq);
    const a = unanswering(game) ? null : answerTo(d, me);
    if (!a) continue;
    const seen = seenOf(d, eye, 0, 0);
    playShake(
      at.shake,
      a.answer,
      a.strength,
      d.ship === me ? undefined : seen.bearing,
      seen.meters
    );
    const stop = stopFor(d, me);
    if (stop) requestStop(at.stops, stop.stop, stop.strength);
  }
  return game;
}

export const drifted = (at: Playing): Playing =>
  withPlay(
    at,
    stepInPlace(
      at.play,
      handsOf(stopped(), chaseSight(at.chase), UNPRESSED, false)
    )
  );

export function steppedBy(at: Playing, dt: number, read: Thumbs): Playing {
  const hands = handsIn(at.game, read);
  let game = answeredFor(at, touched(at.game, hands)),
    play = at.play;
  stepShake(at.shake, dt);
  const tick = ticked(at.tick, slowed(at.stops, dt));
  for (let i = 0; i < tick.steps; i++) {
    const v = mine(play);
    const helm = v ? helmOf(hands.stick, at.axes) : stopped();
    play = stepInPlace(
      play,
      handsOf(helm, chaseSight(at.chase), game.down, !!v)
    );
    game = handed(game);
  }
  game = steppedTo(
    game,
    tick.steps,
    tick.between,
    poseOf(play, PLAYER, tick.between)
  );
  if (game.anchored) {
    stepSeat(at.seat, game.last, read.look, dt, clock(play, game.between));
    return { ...at, game, play, tick };
  }
  const followed =
    game.view.watch === PLAYER
      ? game.last
      : (poseOf(play, game.view.watch, game.between) ?? game.last);
  game = endedBy(game, dt);
  followChase(
    at.chase,
    followed,
    lookFrom(game, read, hands),
    dt,
    clock(play, 1),
    storm(play, 1),
    endingShot(game.view.end, game.ended)
  );
  game = arrivedBy(game, dt);
  if (
    game.arrival !== null &&
    !arriving(game.arrival, game.last, chaseEye(at.chase))
  )
    game = arrived(game);
  return { ...at, game, play, tick };
}

export function sceneAt(at: Playing): Playing {
  const { game, scene, storm: drawnStorm } = at,
    play = seaHeld(at.play),
    eye = chaseEye(at.chase),
    time = clock(play, game.between),
    near = normalize(game.last.position);
  const seen = game.anchored
    ? seatEye(at.seat, game.last, time, at.shaken)
    : (game.arrival !== null && arriving(game.arrival, game.last, eye)) ||
      at.shaken(eye);
  scene.loot = drawLoot(
    at.lootDrawn,
    loot(play).pieces,
    seen.position,
    near,
    time,
    (id) => born(play, id)
  );
  scene.eye = seen;
  scene.clock = time;
  const st = storm(play, game.between);
  drawnStorm.center = st.center;
  drawnStorm.radius = st.radius;
  drawnStorm.closing = st.closing && game.view.end !== 'won';
  scene.ships = drawn(play, game.between);
  scene.balls = balls(play, game.between);
  scene.blasts = blasts(play);
  scene.sea = seaOf(play);
  return play === at.play ? at : withPlay(at, play);
}

export function raceStarted(
  at: Playing,
  setup: MatchSetup,
  liveries: readonly Livery[],
  dealt?: MatchSpawns
): Playing {
  const play = raceBegun(at.play, setup, teamLook(setup, liveries), dealt),
    begun = restartedAt(withPlay(at, play), after(play, PLAYER)!);
  return { ...begun, game: launched(begun.game) };
}

export function anchoredAgain(at: Playing): Playing {
  const play = anchorDropped(at.play, at.start);
  return restartedAt(withPlay(at, play), after(play, PLAYER)!, true);
}

export function teamedUp(at: Playing, two: boolean, side: Side): Playing {
  at.seat.seat.side = side;
  const { last } = at.game,
    place = two
      ? teammatePlace(normalize(last.position), last.forward, at.depth, side)
      : null;
  return withPlay(at, withMate(at.play, TEAMMATE.id, place));
}

export function viewedAs(at: Playing, next: View): Playing {
  if (next.watch !== at.game.view.watch) flyChase(at.chase);
  return { ...at, game: viewed(at.game, next) };
}
