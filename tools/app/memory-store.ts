import type { Entries, Store } from '../../src/app/save.ts';

function wrote(kept: Map<string, string>, entries: Entries): void {
  for (const [key, value] of Object.entries(entries)) kept.set(key, value);
}

export function memoryStore(initial: Entries = {}): Store {
  const kept = new Map(Object.entries(initial));
  return {
    read: async (key) => kept.get(key) ?? null,
    write: async (entries) => wrote(kept, entries),
  };
}
