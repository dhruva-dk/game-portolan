import type { Audio } from '../audio/audio.ts';
import type { NewCareerService } from './new-career-service.ts';
import type { PlayService } from './play-service.ts';
import type { DeviceSettings } from './settings-store.ts';
import type { Stage } from './stage.ts';

export type Services = {
  stage: Stage;
  play: PlayService;
  audio: Audio;
  settings: DeviceSettings;
  newCareer: NewCareerService;
};
