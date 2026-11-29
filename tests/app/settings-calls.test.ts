import { test } from 'node:test';
import assert from 'node:assert/strict';
import { settingsCalls } from '../../src/app/settings-calls.ts';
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
  const calls = settingsCalls(settings, { sample() {} });
  calls.set({ ...calls.get(), sound: 0.25 });
  assert.equal(settings.get().sound, 0.25);
  assert.equal(calls.get().sound, 0.25);
});

test('moving the sound level plays a sample, and no other level does', () => {
  let samples = 0;
  const calls = settingsCalls(createSettings(memory()), {
    sample: () => samples++,
  });
  calls.heard?.('music');
  calls.heard?.('sensitivity');
  assert.equal(samples, 0);
  calls.heard?.('sound');
  assert.equal(samples, 1);
});
