import { test } from 'node:test';
import assert from 'node:assert/strict';
import { settingsPort } from '../../src/app/settings-port.ts';
import { createSettings, type Store } from '../../src/app/settings-store.ts';

function memory(): Store {
  const items = new Map<string, string>();
  return {
    getItem: (k) => items.get(k) ?? null,
    setItem: (k, v) => void items.set(k, String(v)),
  };
}

test('a settings sheet reads and writes the one device settings', () => {
  const settings = createSettings(memory());
  const port = settingsPort(settings, { sample() {} });
  port.set({ ...port.get(), sound: 0.25 });
  assert.equal(settings.get().sound, 0.25);
  assert.equal(port.get().sound, 0.25);
});

test('moving the sound level plays a sample, and no other level does', () => {
  let samples = 0;
  const port = settingsPort(createSettings(memory()), {
    sample: () => samples++,
  });
  port.heard?.('music');
  port.heard?.('sensitivity');
  assert.equal(samples, 0);
  port.heard?.('sound');
  assert.equal(samples, 1);
});
