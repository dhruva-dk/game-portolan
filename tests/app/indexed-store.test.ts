import { test } from 'node:test';
import assert from 'node:assert/strict';
import { indexedStore, opened } from '../../src/app/save.ts';

type Request = {
  result: unknown;
  error: Error | null;
  onsuccess: (() => void) | null;
  onerror: (() => void) | null;
  onupgradeneeded: (() => void) | null;
};

function fakeIndexedDb(refusals: number) {
  const kept = new Map<string, string>();
  const opened: string[] = [];
  const request = (): Request => ({
    result: undefined,
    error: null,
    onsuccess: null,
    onerror: null,
    onupgradeneeded: null,
  });
  const database = {
    transaction: (_: string, mode: string) => {
      const t = {
        oncomplete: null as (() => void) | null,
        onerror: null as (() => void) | null,
        onabort: null as (() => void) | null,
        error: null,
        objectStore: () => ({
          get(key: string) {
            const r = request();
            setTimeout(() => {
              r.result = kept.get(key);
              r.onsuccess?.();
            });
            return r;
          },
          put(value: string, key: string) {
            assert.equal(mode, 'readwrite');
            kept.set(key, value);
          },
        }),
      };
      setTimeout(() => t.oncomplete?.());
      return t;
    },
    createObjectStore: () => undefined,
  };
  const factory = {
    open(name: string) {
      opened.push(name);
      const r = request();
      const refused = opened.length <= refusals;
      setTimeout(() => {
        if (refused) {
          r.error = new Error('blocked');
          r.onerror?.();
          return;
        }
        r.result = database;
        r.onupgradeneeded?.();
        r.onsuccess?.();
      });
      return r;
    },
  };
  return { factory, opened, kept };
}

test('the device store opens its database once, opens it again after a refusal, and reads back what it wrote', async () => {
  const fake = fakeIndexedDb(1);
  const was = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
  Object.defineProperty(globalThis, 'indexedDB', {
    value: fake.factory,
    configurable: true,
  });
  try {
    const store = indexedStore('test');
    await assert.rejects(store.read('career'), /blocked/);
    assert.deepEqual(fake.opened, ['test']);
    assert.equal(await store.read('career'), null);
    assert.deepEqual(fake.opened, ['test', 'test']);
    await store.write({ career: 'one', 'career.bak': 'zero' });
    assert.equal(await store.read('career'), 'one');
    assert.equal(await store.read('career.bak'), 'zero');
    assert.deepEqual(fake.opened, ['test', 'test']);
    const both = indexedStore('both');
    await Promise.all([both.read('a'), both.read('b')]);
    assert.deepEqual(fake.opened, ['test', 'test', 'both']);
  } finally {
    if (was) Object.defineProperty(globalThis, 'indexedDB', was);
    else Reflect.deleteProperty(globalThis, 'indexedDB');
  }
});

test('an open is kept until it is refused, and a refusal of an open already replaced leaves the new one', () => {
  const one = Promise.resolve({} as IDBDatabase),
    two = Promise.resolve({} as IDBDatabase);
  const first = opened({ database: null }, { type: 'Opening', database: one });
  assert.equal(first.database, one);
  assert.deepEqual(opened(first, { type: 'Refused', database: one }), {
    database: null,
  });
  const second = opened(first, { type: 'Opening', database: two });
  assert.equal(opened(second, { type: 'Refused', database: one }), second);
  assert.equal(opened(second, { type: 'Frame', at: 1 }), second);
});
