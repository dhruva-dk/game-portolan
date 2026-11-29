import { apply, type Applied } from '../career/apply.ts';
import type { Command } from '../career/commands.ts';
import { withLinesRenamed } from '../career/guide.ts';
import { YOURS, type CareerState } from '../career/state.ts';
import { hold, type Clocked } from '../ui/base/hold.ts';

export type Entries = Readonly<Record<string, string>>;

export type Store = {
  read(key: string): Promise<string | null>;
  write(entries: Entries): Promise<void>;
};

export const CAREER_KEY = 'career';
export const BACKUP_KEY = 'career.bak';

const DATABASE = 'portolan';
const DATABASE_VERSION = 1;
const OBJECTS = 'saves';

function openDatabase(name: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(OBJECTS);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export interface Opening {
  readonly database: Promise<IDBDatabase> | null;
}

export type OpenEvent = {
  readonly type: 'Opening' | 'Refused';
  readonly database: Promise<IDBDatabase>;
};

export function opened(s: Opening, e: OpenEvent | Clocked): Opening {
  switch (e.type) {
    case 'Opening':
      return { database: e.database };
    case 'Refused':
      return s.database === e.database ? { database: null } : s;
    default:
      return s;
  }
}

export function indexedStore(name: string = DATABASE): Store {
  const held = hold<Opening, OpenEvent>(
    { database: null },
    opened,
    () => undefined
  );
  const open = (): Promise<IDBDatabase> => {
    const known = held.state.database;
    if (known) return known;
    const database: Promise<IDBDatabase> = openDatabase(name).catch(
      (error: unknown) => {
        held.send({ type: 'Refused', database });
        throw error;
      }
    );
    held.send({ type: 'Opening', database });
    return database;
  };
  return {
    async read(key) {
      const db = await open();
      return new Promise((resolve, reject) => {
        const request = db
          .transaction(OBJECTS, 'readonly')
          .objectStore(OBJECTS)
          .get(key);
        request.onsuccess = () =>
          resolve(typeof request.result === 'string' ? request.result : null);
        request.onerror = () => reject(request.error);
      });
    },
    async write(entries) {
      const db = await open();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction(OBJECTS, 'readwrite');
        const objects = transaction.objectStore(OBJECTS);
        for (const [key, value] of Object.entries(entries))
          objects.put(value, key);
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
      });
    },
  };
}

export type SaveQueue = {
  save(previous: CareerState, next: CareerState): Promise<void>;
  settled(): Promise<void>;
};

type Persist = {
  retry(attempt: number): Promise<void>;
  failing(on: boolean): void;
};

async function persisted(
  store: Store,
  entries: Entries,
  persist: Persist
): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      await store.write(entries);
      if (attempt > 1) persist.failing(false);
      return;
    } catch {
      if (attempt === 1) persist.failing(true);
      await persist.retry(attempt);
    }
  }
}

export interface Queued {
  readonly last: Promise<void>;
}

export type QueueEvent = {
  readonly type: 'Queued';
  readonly last: Promise<void>;
};

export const queued = (s: Queued, e: QueueEvent | Clocked): Queued =>
  e.type === 'Queued' ? { last: e.last } : s;

export function saveQueue(store: Store, persist?: Persist): SaveQueue {
  const held = hold<Queued, QueueEvent>(
    { last: Promise.resolve() },
    queued,
    () => undefined
  );
  const enqueue = (entries: Entries): Promise<void> => {
    const written = held.state.last.then(() =>
      persist ? persisted(store, entries, persist) : store.write(entries)
    );
    held.send({
      type: 'Queued',
      last: written.then(
        () => undefined,
        () => undefined
      ),
    });
    return written;
  };
  return {
    save: (previous, next) =>
      enqueue({
        [BACKUP_KEY]: JSON.stringify(previous),
        [CAREER_KEY]: JSON.stringify(next),
      }),
    async settled() {
      let awaited: Promise<void> | null = null;
      while (awaited !== held.state.last) {
        awaited = held.state.last;
        await awaited;
      }
    },
  };
}

export type Sent = { applied: Applied; saved: Promise<void> };

export function sendAndSave(
  queue: SaveQueue,
  state: CareerState,
  command: Command
): Sent {
  const applied = apply(state, command);
  const saved =
    applied.ok && command.team === YOURS
      ? queue.save(state, applied.state)
      : Promise.resolve();
  return { applied, saved };
}

const isCareer = (value: unknown): value is CareerState =>
  typeof value === 'object' &&
  value !== null &&
  'teams' in value &&
  Array.isArray(value.teams);

async function careerAt(
  store: Store,
  key: string
): Promise<CareerState | null> {
  try {
    const text = await store.read(key);
    const value: unknown = text === null ? null : JSON.parse(text);
    return isCareer(value) ? withLinesRenamed(value) : null;
  } catch {
    return null;
  }
}

export async function loadCareer(store: Store): Promise<CareerState | null> {
  return (
    (await careerAt(store, CAREER_KEY)) ?? (await careerAt(store, BACKUP_KEY))
  );
}
