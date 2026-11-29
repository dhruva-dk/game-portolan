import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, boxesTable, codeIn, foldersIn, importsOf } from './tree.ts';

const TOPS = readdirSync(join(ROOT, 'src'), { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name);

const topOf = (box: string) => box.split('/')[0];

const STILL_CROSSING = ['tests/sim/setups.ts -> src/career/fit.ts'];

function lowerThan(): Map<string, Set<string>> {
  const out = new Map(TOPS.map((t) => [t, new Set([t])]));
  for (const [box, row] of Object.entries(boxesTable()))
    for (const to of Object.keys(row)) out.get(topOf(box))?.add(topOf(to));
  return out;
}

test('every folder under tests and tools names a box, or is the repository checks', () => {
  const named = (folder: string) => {
    const [root, top] = folder.split('/');
    return TOPS.includes(top) || (root === 'tests' && top === 'repo');
  };
  assert.deepEqual(
    [...foldersIn('tests'), ...foldersIn('tools')].filter((f) => !named(f)),
    []
  );
});

test("a box's tests reach only that box and the boxes beneath it, in src, in tools and in other tests' helpers", () => {
  const lower = lowerThan(),
    wrong: string[] = [];
  for (const file of codeIn('tests')) {
    const top = file.split('/')[1];
    const may = lower.get(top);
    if (!may) continue;
    for (const target of importsOf(file)) {
      const [root, to] = target.split('/');
      if (!['src', 'tests', 'tools'].includes(root) || !TOPS.includes(to))
        continue;
      if (!may.has(to)) wrong.push(`${file} -> ${target}`);
    }
  }
  assert.deepEqual(
    wrong.filter((w) => !STILL_CROSSING.includes(w)),
    []
  );
  assert.deepEqual(
    STILL_CROSSING.filter((w) => !wrong.includes(w)),
    [],
    'a crossing no longer made leaves STILL_CROSSING'
  );
});
