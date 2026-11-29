import { createAudio } from '../audio/audio.ts';
import { YOURS, type CareerState } from '../career/state.ts';
import { rolled, seedOf } from '../planet/seeds.ts';
import { loaded } from '../render/load.ts';
import type { MatchSetup } from '../sim/setup.ts';
import { wait } from '../ui/base/timers.ts';
import { startTrace } from '../ui/base/trace-start.ts';
import { trace } from '../ui/base/trace.ts';
import { createLoading } from '../ui/widgets/loading.ts';
import { careerSummary } from './career-trace.ts';
import { createNewCareerService } from './new-career-service.ts';
import { createFrames, pageHost } from '../ui/base/frames.ts';
import {
  launchOf,
  marked,
  recordOf,
  type Begun,
  type Racing,
  type RacingEvent,
} from './launch.ts';
import { hold } from '../ui/base/hold.ts';
import { runLobby } from './lobby-scene.ts';
import { createPlayService } from './play-service.ts';
import { runNewCareer } from './new-career-scene.ts';
import { runRace } from './race-scene.ts';
import { indexedStore, loadCareer, saveQueue, sendAndSave } from './save.ts';
import type { Services } from './services.ts';
import { createSettings, deviceStore } from './settings-store.ts';
import { RELEASE, createStage } from './stage.ts';

const RETRY = { first: 500, most: 8000 } as const;

startTrace();
loaded('script', pageHost.now);

const frames = createFrames(pageHost);
const loading = createLoading();
void loading.show(true, true);
const store = indexedStore();
const queue = saveQueue(store, {
  retry: (attempt) =>
    wait('save retry', Math.min(RETRY.most, RETRY.first * 2 ** (attempt - 1))),
  failing: (on) => {
    trace('life', `saving ${on ? 'FAILING' : 'recovered'}`);
    loading.refused(on);
  },
});

async function stagedRace(): Promise<
  ((setup: MatchSetup) => MatchSetup) | undefined
> {
  if (import.meta.env.MODE !== 'demo') return undefined;
  const { demoRace, stageDemo } = await import('./demo.ts');
  await stageDemo(store, sessionStorage);
  return demoRace;
}

const staged = await stagedRace();

const launch = launchOf(await loadCareer(store));
trace('life', `launch: ${launch.kind}`, {
  planet: launch.planet,
  ...('state' in launch && { career: careerSummary(launch.state) }),
});
const stage = await createStage(
  { ...RELEASE, seed: seedOf(launch.planet), name: launch.planet },
  frames
);
const settings = createSettings(deviceStore());
const inLobby = launch.kind === 'lobby' || launch.kind === 'flow';
const play = await createPlayService(
  stage,
  inLobby,
  launch.kind === 'new' ? undefined : settings.get
);
const audio = createAudio(stage.world.planet.height);
audio.level(settings.get().sound);
const newCareer = createNewCareerService(() => rolled(Math.random));
const services: Services = { stage, play, audio, settings, newCareer };

async function reload(saved: Promise<void>) {
  trace('life', 'reloading after the save settles');
  await Promise.all([saved, queue.settled(), loading.show(true)]);
  location.replace(location.href);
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
