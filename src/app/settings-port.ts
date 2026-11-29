import type { Audio } from '../audio/audio.ts';
import type { SettingsPort } from '../ui/widgets/settings.ts';
import type { DeviceSettings } from './settings-store.ts';

export const settingsPort = (
  settings: DeviceSettings,
  audio: Pick<Audio, 'sample'>
): SettingsPort => ({
  get: settings.get,
  set: settings.set,
  heard(id) {
    if (id === 'sound') audio.sample();
  },
});
