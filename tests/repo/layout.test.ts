import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boxesTable, codeIn, foldersIn, importsOf } from './tree.ts';

const TABLE = boxesTable();
const NAMES = Object.keys(TABLE);

function boxAt(path: string): string | null {
  const [, top, sub] = path.split('/');
  const box = top === 'ui' ? `ui/${sub}` : top;
  return NAMES.includes(box) ? box : null;
}

function lowerThan(): Map<string, Set<string>> {
  const out = new Map(
    NAMES.map((box) => [box, new Set([box, ...Object.keys(TABLE[box])])])
  );
  for (let grew = true; grew; ) {
    grew = false;
    for (const beneath of out.values())
      for (const box of [...beneath])
        for (const lower of out.get(box) ?? [])
          if (!beneath.has(lower)) grew = !!beneath.add(lower);
  }
  return out;
}

test('every folder under tests and tools names a box, a ui folder holding them, or the repository checks', () => {
  const named = (folder: string) =>
    boxAt(folder) !== null ||
    folder === 'tests/repo' ||
    folder === 'tests/ui' ||
    folder === 'tools/ui';
  assert.deepEqual(
    [...foldersIn('tests'), ...foldersIn('tools')].filter((f) => !named(f)),
    []
  );
});

test('no file sits in a ui folder of tests or tools outside the box it serves', () => {
  assert.deepEqual(
    codeIn('tests', 'tools').filter((f) => {
      const parts = f.split('/');
      return parts[1] === 'ui' && parts.length === 3;
    }),
    []
  );
});

test("a box's tests reach only that box and the boxes beneath it, in src, in tools and in other tests' helpers", () => {
  const lower = lowerThan(),
    wrong: string[] = [];
  for (const file of codeIn('tests')) {
    const box = boxAt(file);
    const may = box ? lower.get(box) : undefined;
    if (!may) continue;
    for (const target of importsOf(file)) {
      if (!['src', 'tests', 'tools'].includes(target.split('/')[0])) continue;
      const to = boxAt(target);
      if (to && !may.has(to)) wrong.push(`${file} -> ${target}`);
    }
  }
  assert.deepEqual(wrong, []);
});
