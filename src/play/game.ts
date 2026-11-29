import { CAMERA } from './tuning.ts';
import type { World } from '../planet/world.ts';
import {
  type MatchSpawns,
  type WaterCharts,
  watersFrom,
} from '../sim/depths.ts';
import {
  createMatch,
  STEP,
  type Afloat,
  type MatchResult,
  type Sinking,
} from '../sim/engine.ts';
import type { GunKind } from '../sim/gun-kinds.ts';
import { PLAYER, type Report } from '../sim/match.ts';
import type { MatchSetup, ShipValues } from '../sim/setup.ts';
import { RIDE } from '../sim/tuning.ts';
import type { Look, Snapshot } from '../render/snapshot.ts';
import { createSwell, type Swell } from '../planet/sea/swell.ts';
import type { Anchor } from '../planet/lattice.ts';
import type { Vec3 } from '../math/sphere.ts';
import type { Thumbs } from './thumbs.ts';
import type { Side } from './lobby-camera.ts';
import { stageSeat, type Staging } from './lobby-seat.ts';
import { playShake } from './camera-shake.ts';
import {
  anchorDropped,
  playStateOf,
  sinkInPlace,
  type PlayState,
} from './matches.ts';
import {
  alive,
  crew,
  done,
  mine,
  order,
  result,
  share,
  ships,
  sinkings,
  teams,
  vessels,
} from './match-reads.ts';
import { inLivery, inLook, livery, withGun } from './outfit.ts';
import { kitOf } from './kit.ts';
import { leaderOf, nearestRival, raceOf } from './others.ts';
import { steering, type View } from './frame-state.ts';
import {
  anchoredAgain,
  drifted,
  playingOf,
  raceStarted,
  sceneAt,
  steppedBy,
  teamedUp,
  viewedAs,
  withPlay,
} from './playing.ts';
import { statusAt } from './status-report.ts';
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
  let at = playingOf(world, sea, state, start, idle);
  return {
    steering: () => steering(at.game),
    wear(l: Livery): Livery {
      at = withPlay(at, inLivery(at.play, l));
      return livery(at.play);
    },
    worn: () => livery(at.play),
    paint(look: Look) {
      at = withPlay(at, inLook(at.play, look));
    },
    arm(kind: GunKind | null) {
      at = withPlay(at, withGun(at.play, kind));
    },
    jolt(kind: Jolt) {
      playShake(at.shake, CAMERA[kind], 1);
    },
    stage: (to: Staging | null, eased?: boolean) =>
      stageSeat(at.seat, to, eased),
    hasten(within: () => boolean): number {
      let steps = 0;
      while (!done(at.play) && within()) {
        at = drifted(at);
        steps++;
      }
      return steps * STEP;
    },
    step(dt: number, read: Thumbs) {
      at = steppedBy(at, dt, read);
    },
    snapshot(): Snapshot {
      at = sceneAt(at);
      return at.scene;
    },
    kit: () => kitOf(crew(at.play, PLAYER)),
    status: (width = 0, height = 0) =>
      statusAt(
        at.report,
        at.play,
        {
          watch: at.game.view.watch,
          steering: steering(at.game),
          last: at.game.last,
          arrival: at.game.arrival,
          between: at.game.between,
        },
        width,
        height
      ),
    sinkings: () => sinkings(at.play),
    forfeit() {
      at = withPlay(at, sinkInPlace(at.play, PLAYER, null));
    },
    sink(id: number, by: number | null) {
      at = withPlay(at, sinkInPlace(at.play, id, by));
    },
    share: () => share(at.play, PLAYER),
    ships: () => ships(at.play),
    alive: () => alive(at.play),
    leader: () =>
      leaderOf(PLAYER, alive(at.play), teams(at.play), () => order(at.play)),
    rival(): number | null {
      const own = mine(at.play);
      if (!own) return null;
      return nearestRival(
        PLAYER,
        own.ship.at,
        vessels(at.play),
        alive(at.play),
        teams(at.play)
      );
    },
    race: () =>
      raceOf(PLAYER, teams(at.play), done(at.play), () => order(at.play)),
    done: () => done(at.play),
    result: () => result(at.play),
    start(setup: MatchSetup, liveries: readonly Livery[], dealt?: MatchSpawns) {
      at = raceStarted(at, setup, liveries, dealt);
    },
    anchor() {
      at = anchoredAgain(at);
    },
    teamUp(two: boolean, side: Side = 1) {
      at = teamedUp(at, two, side);
    },
    view(next: View) {
      at = viewedAs(at, next);
    },
  };
}
