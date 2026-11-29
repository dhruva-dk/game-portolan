import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { ROOT, codeIn, contentTable, valueImportsOf } from './tree.ts';

function loadedBy(pinned: string): Set<string> {
  const seen = new Set<string>(),
    next = [pinned];
  for (let file = next.pop(); file !== undefined; file = next.pop())
    for (const target of valueImportsOf(file))
      if (!seen.has(target) && existsSync(join(ROOT, target))) {
        seen.add(target);
        next.push(target);
      }
  return seen;
}

function unloaded(folder: string, pinned: string): string[] {
  const loaded = loadedBy(pinned);
  return codeIn(folder.replace(/\/$/, ''))
    .filter((file) => file.endsWith('.ts') && !loaded.has(file))
    .map((file) => file.slice(folder.length));
}

test('each content folder says why its numbers stay in place and is pinned to the byte by a test that loads every file in it', () => {
  const table = Object.entries(contentTable());
  assert.ok(table.length > 0);
  for (const [folder, { why, pinned }] of table) {
    assert.ok(folder.endsWith('/'), `${folder} is a folder: end it with /`);
    assert.ok(existsSync(join(ROOT, folder)), `${folder} is gone`);
    assert.ok(why.length >= 20, `${folder} gives no reason`);
    assert.ok(existsSync(join(ROOT, pinned)), `${pinned} is gone`);
    assert.deepEqual(
      unloaded(folder, pinned),
      [],
      `${pinned} does not load all of ${folder}`
    );
  }
});

function folderOf(files: Record<string, string>): [string, string] {
  const dir = mkdtempSync(join(tmpdir(), 'content-'));
  mkdirSync(join(dir, 'drawn'));
  for (const [name, text] of Object.entries(files))
    writeFileSync(join(dir, name), text);
  return [
    `${relative(ROOT, join(dir, 'drawn'))}/`,
    relative(ROOT, join(dir, 'pin.test.ts')),
  ];
}

test('a file in a content folder that its pinning test never loads is found', () => {
  const pin =
    "import { a } from './drawn/a.ts';\nimport { c } from './drawn/c.ts';\nexport const pin = a + c;\n";
  const typed = folderOf({
    'pin.test.ts': pin,
    'drawn/a.ts': 'export const a = 3;\n',
    'drawn/b.ts': 'export type B = 4;\n',
    'drawn/c.ts': "import type { B } from './b.ts';\nexport const c: B = 4;\n",
  });
  assert.deepEqual(unloaded(...typed), ['b.ts']);
  const loaded = folderOf({
    'pin.test.ts': pin,
    'drawn/a.ts': 'export const a = 3;\n',
    'drawn/b.ts': 'export const b = 4;\n',
    'drawn/c.ts': "import { b } from './b.ts';\nexport const c = b;\n",
  });
  assert.deepEqual(unloaded(...loaded), []);
});
