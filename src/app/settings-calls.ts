import type { Audio } from '../audio/audio.ts';
import type { SettingsCalls } from '../ui/widgets/settings.ts';
import type { DeviceSettings } from './settings-store.ts';

export const settingsCalls = (
  settings: DeviceSettings,
  audio: Pick<Audio, 'sample'>
): SettingsCalls => ({
  get: settings.get,
  set: settings.set,
  heard(id) {
    if (id === 'sound') audio.sample();
  },
});
