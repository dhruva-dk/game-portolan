import { createAudio } from '../audio/audio.ts';
import { pageHost } from '../ui/base/frames.ts';
import { compose } from './compose.ts';
import { indexedStore } from './save.ts';
import { deviceStore } from './settings-store.ts';
import { createStage } from './stage.ts';

await compose({
  host: pageHost,
  store: indexedStore(),
  device: deviceStore(),
  session: sessionStorage,
  demo: import.meta.env.MODE === 'demo',
  random: Math.random,
  reload: () => location.replace(location.href),
  stage: createStage,
  audio: createAudio,
});
