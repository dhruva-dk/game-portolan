import { open, servicesOn, type Platform } from '../../src/app/compose.ts';
import { createSettings, deviceStore } from '../../src/app/settings-store.ts';
import { RELEASE, createStage } from '../../src/app/stage.ts';
import { createAudio } from '../../src/audio/audio.ts';
import { pageHost } from '../../src/ui/base/frames.ts';
import { loaded } from '../../src/render/load.ts';
import { wait } from '../../src/ui/base/timers.ts';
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

const platform: Pick<Platform, 'host' | 'device' | 'random' | 'audio'> = {
  host: pageHost,
  device: deviceStore(),
  random: Math.random,
  audio: createAudio,
};

const { frames, loading: cover } = open(platform);
await wait('cover hold', COVER_MS);
loaded('cover shown', pageHost.now);

async function run(plan: Plan) {
  const shown = await createStage(plan.setup, frames);
  const stage = {
    ...shown,
    rig: rigOf(plan.setup, shown.world),
    gun: plan.setup.gun,
  };
  if (plan.kind === 'sea') {
    const settings = createSettings(platform.device);
    const audio = platform.audio(stage.world.planet.height);
    audio.level(settings.get().sound);
    return plan.run({ stage, audio, settings }, cover);
  }
  plan.run(
    await servicesOn(platform, stage, {
      two: plan.two,
      kept: plan.hands === 'kept',
    }),
    cover
  );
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
