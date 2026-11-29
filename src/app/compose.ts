import type { Audio } from '../audio/audio.ts';
import { YOURS, type CareerState } from '../career/state.ts';
import type { Vec3 } from '../math/sphere.ts';
import { rolled, seedOf } from '../planet/seeds.ts';
import { loaded } from '../render/load.ts';
import type { MatchSetup } from '../sim/setup.ts';
import {
  createFrames,
  type FrameHost,
  type Frames,
} from '../ui/base/frames.ts';
import { hold } from '../ui/base/hold.ts';
import { wait } from '../ui/base/timers.ts';
import { startTrace } from '../ui/base/trace-start.ts';
import { trace } from '../ui/base/trace.ts';
import { createLoading, type Loading } from '../ui/widgets/loading.ts';
import { careerSummary } from './career-trace.ts';
import {
  launchOf,
  marked,
  recordOf,
  type Begun,
  type Racing,
  type RacingEvent,
} from './launch.ts';
import { runLobby } from './lobby-scene.ts';
import { createNewCareerService } from './new-career-service.ts';
import { runNewCareer } from './new-career-scene.ts';
import { createPlayService } from './play-service.ts';
import { runRace } from './race-scene.ts';
import { loadCareer, saveQueue, sendAndSave, type Store } from './save.ts';
import type { Services } from './services.ts';
import { createSettings, type Store as DeviceStore } from './settings-store.ts';
import { RELEASE, type Setup, type Stage } from './stage.ts';

const RETRY = { first: 500, most: 8000 } as const;

export interface Platform {
  readonly host: FrameHost;
  readonly store: Store;
  readonly device: DeviceStore | null;
  readonly session: DeviceStore;
  readonly demo: boolean;
  readonly random: () => number;
  reload(): void;
  stage(setup: Setup, frames: Frames): Promise<Stage>;
  audio(ground: (p: Vec3) => number): Audio;
}

export interface Opened {
  readonly frames: Frames;
  readonly loading: Loading;
}

export function open(platform: Pick<Platform, 'host'>): Opened {
  startTrace();
  loaded('script', platform.host.now);
  const frames = createFrames(platform.host);
  const loading = createLoading();
  void loading.show(true, true);
  return { frames, loading };
}

export async function servicesOn(
  platform: Pick<Platform, 'device' | 'random' | 'audio'>,
  stage: Stage,
  o: { two: boolean; kept: boolean }
): Promise<Services> {
  const settings = createSettings(platform.device);
  const play = await createPlayService(
    stage,
    o.two,
    o.kept ? settings.get : undefined
  );
  const audio = platform.audio(stage.world.planet.height);
  audio.level(settings.get().sound);
  const newCareer = createNewCareerService(() => rolled(platform.random));
  return { stage, play, audio, settings, newCareer };
}

async function stagedRace(
  platform: Platform
): Promise<((setup: MatchSetup) => MatchSetup) | undefined> {
  if (!platform.demo) return undefined;
  const { demoRace, stageDemo } = await import('./demo.ts');
  await stageDemo(platform.store, platform.session);
  return demoRace;
}

export async function compose(platform: Platform): Promise<void> {
  const { frames, loading } = open(platform);
  const queue = saveQueue(platform.store, {
    retry: (attempt) =>
      wait(
        'save retry',
        Math.min(RETRY.most, RETRY.first * 2 ** (attempt - 1))
      ),
    failing: (on) => {
      trace('life', `saving ${on ? 'FAILING' : 'recovered'}`);
      loading.refused(on);
    },
  });

  const staged = await stagedRace(platform);

  const launch = launchOf(await loadCareer(platform.store));
  trace('life', `launch: ${launch.kind}`, {
    planet: launch.planet,
    ...('state' in launch && { career: careerSummary(launch.state) }),
  });
  const stage = await platform.stage(
    { ...RELEASE, seed: seedOf(launch.planet), name: launch.planet },
    frames
  );
  const services = await servicesOn(platform, stage, {
    two: launch.kind === 'lobby' || launch.kind === 'flow',
    kept: launch.kind !== 'new',
  });

  async function reload(saved: Promise<void>) {
    trace('life', 'reloading after the save settles');
    await Promise.all([saved, queue.settled(), loading.show(true)]);
    platform.reload();
  }

  const started = (b: Begun) => void reload(queue.save(b.before, b.state));

  function runRaceFrom(start: CareerState, lobbyGone: Promise<void> | null) {
    const racing = hold<Racing, RacingEvent>(
      { career: start },
      marked,
      () => undefined
    );
    return runRace(services, start, {
      lobbyGone,
      ...(staged && { staged }),
      seen: () => racing.state.career.seen,
      mark(id) {
        const { applied } = sendAndSave(queue, racing.state.career, {
          type: 'MarkSeen',
          team: YOURS,
          id,
        });
        trace(
          'career',
          `MarkSeen ${id} ${applied.ok ? 'applied' : `refused: ${applied.reason}`}`
        );
        if (applied.ok) racing.send({ type: 'Applied', career: applied.state });
      },
      ended({ result, forfeited, settle }) {
        trace('career', `race ended${forfeited ? ' (forfeited)' : ''}`);
        const { saved } = sendAndSave(
          queue,
          racing.state.career,
          recordOf(result, forfeited)
        );
        void settle().then(() => reload(saved));
      },
    });
  }

  if (launch.kind === 'new')
    runNewCareer(services, null, {
      ready: () => loading.show(false),
      started,
      closed: () => undefined,
    });
  else if (launch.kind === 'race') {
    await runRaceFrom(launch.state, null);
    void stage.ready.then(() => loading.show(false));
  } else {
    const lobby = runLobby(services, launch.state, {
      queue,
      ready: () => loading.show(false),
      started,
      racing: (state) => void runRaceFrom(state, lobby.leave()),
    });
  }
}
