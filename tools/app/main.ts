import { createFrames } from '../../src/app/frames.ts';
import { RELEASE, createStage } from '../../src/app/stage.ts';
import { loaded } from '../../src/render/load.ts';
import { wait } from '../../src/ui/base/timers.ts';
import { startTrace } from '../../src/ui/base/trace.ts';
import { createLoading } from '../../src/ui/widgets/loading.ts';
import { scenario, type Setup } from './debug.ts';
import { rigOf } from './race-setup.ts';

const COVER_MS = 250;

startTrace();
loaded('script');

const frames = createFrames();
const cover = createLoading();
cover.show(true, true);
await wait('cover hold', COVER_MS);
loaded('cover shown');

await scenario(
  { ...RELEASE, hold: null, gun: 'cannon' },
  async (setup: Setup) => {
    const s = await createStage(setup, frames);
    return { ...s, rig: rigOf(setup, s.world), gun: setup.gun };
  },
  cover
);
