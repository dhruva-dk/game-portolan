import { loaded } from '../render/load.ts';
import { startTrace } from '../ui/base/trace.ts';
import { createFrames } from './frames.ts';
import { RELEASE, createStage, type Setup } from './stage.ts';

const DEMO = import.meta.env.MODE === 'demo';

startTrace();
loaded('script');

const frames = createFrames();
const stage = (setup: Setup) => createStage(setup, frames);

if (DEMO) {
  const [{ home }, { demoRace, stageDemo }, { indexedStore }] =
    await Promise.all([
      import('./start.ts'),
      import('./demo.ts'),
      import('./save.ts'),
    ]);
  await stageDemo(indexedStore(), sessionStorage);
  await home(RELEASE, stage, demoRace);
} else {
  const { home } = await import('./start.ts');
  await home(RELEASE, stage);
}
