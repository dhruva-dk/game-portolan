import type { Entries, Store } from '../../src/app/save.ts';

export function memoryStore(initial: Entries = {}): Store {
  const kept = new Map(Object.entries(initial));
  return {
    read: async (key) => kept.get(key) ?? null,
    async write(entries) {
      for (const [key, value] of Object.entries(entries)) kept.set(key, value);
    },
  };
}
