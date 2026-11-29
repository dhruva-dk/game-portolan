import type { Audio } from '../audio/audio.ts';
import type { Founding } from './founding.ts';
import type { Moored } from './moored-game.ts';
import type { DeviceSettings } from './settings-store.ts';
import type { Stage } from './stage.ts';

export type Services = {
  stage: Stage;
  moored: Moored;
  audio: Audio;
  settings: DeviceSettings;
  founding: Founding;
};
