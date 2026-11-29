import { createNewCareerService } from '../../src/app/new-career-service.ts';
import { createFrames, pageHost } from '../../src/ui/base/frames.ts';
import { createPlayService } from '../../src/app/play-service.ts';
import { createSettings, deviceStore } from '../../src/app/settings-store.ts';
import { RELEASE, createStage } from '../../src/app/stage.ts';
import { createAudio } from '../../src/audio/audio.ts';
import { rolled } from '../../src/planet/seeds.ts';
import { loaded } from '../../src/render/load.ts';
import { wait } from '../../src/ui/base/timers.ts';
import { startTrace } from '../../src/ui/base/trace-start.ts';
import { createLoading } from '../../src/ui/widgets/loading.ts';
import { CAREER_SCREENS, careerScreen } from './career-screens.ts';
import { flyOver } from './fly-over.ts';
import { newCareer } from './new-career.ts';
import { flying, number, params, setupOf, type Setup } from './params.ts';
import type { Plan } from './plan.ts';
import { rigOf } from './race-setup.ts';
import { keep } from './saved.ts';
import { sea } from './sea.ts';
import { specimen } from './specimen.ts';

const COVER_MS = 250;

startTrace();
loaded('script', pageHost.now);

const frames = createFrames(pageHost);
const cover = createLoading();
void cover.show(true, true);
await wait('cover hold', COVER_MS);
loaded('cover shown', pageHost.now);

async function run(plan: Plan) {
  const shown = await createStage(plan.setup, frames);
  const stage = {
    ...shown,
    rig: rigOf(plan.setup, shown.world),
    gun: plan.setup.gun,
  };
  const settings = createSettings(deviceStore());
  const audio = createAudio(stage.world.planet.height);
  audio.level(settings.get().sound);
  if (plan.kind === 'sea') return plan.run({ stage, audio, settings }, cover);
  const play = await createPlayService(
    stage,
    plan.two,
    plan.hands === 'kept' ? settings.get : undefined
  );
  const newCareer = createNewCareerService(() => rolled(Math.random));
  plan.run({ stage, play, audio, settings, newCareer }, cover);
}

const release: Setup = { ...RELEASE, hold: null, gun: 'cannon' },
  screen = params().get('screen'),
  career = CAREER_SCREENS.find((c) => c === screen);

if (params().has('saved')) await keep(params().get('saved') ?? 'none');
else if (screen === 'glyphs') {
  void cover.show(false);
  specimen(number('page', 1));
} else if (screen === 'new') await run(newCareer(release));
else if (career) await run(careerScreen(career, release));
else if (flying) await run(flyOver(setupOf(release)));
else await run(sea(setupOf(release)));
