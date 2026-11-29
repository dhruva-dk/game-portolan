import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALL, boxOf, boxesTable, codeIn, importsOf } from './tree.ts';

const MOST_FILES = 9;
const GENERIC = ['ui/draw', 'ui/base'];

const BOXES = boxesTable();

const arrows = (): [string, string, readonly string[] | typeof ALL][] =>
  Object.entries(BOXES).flatMap(([from, row]) =>
    Object.entries(row).map(
      ([to, files]) => [from, to, files] as [string, string, typeof files]
    )
  );

test('the boxes reach one another without a loop', () => {
  const loops: string[] = [],
    done = new Set<string>();
  const walk = (box: string, path: readonly string[]) => {
    if (path.includes(box)) {
      loops.push([...path.slice(path.indexOf(box)), box].join(' -> '));
      return;
    }
    if (done.has(box)) return;
    for (const to of Object.keys(BOXES[box] ?? {})) walk(to, [...path, box]);
    done.add(box);
  };
  for (const box of Object.keys(BOXES)) walk(box, []);
  assert.deepEqual(loops, []);
});

test(`no box enters another through more than ${MOST_FILES} files`, () => {
  assert.deepEqual(
    arrows()
      .filter(([, , files]) => files !== ALL && files.length > MOST_FILES)
      .map(([from, to, files]) => `${from} -> ${to}: ${files.length}`),
    []
  );
});

test(`a box takes the whole of another only when it is ${GENERIC.join(' or ')}`, () => {
  assert.deepEqual(
    arrows()
      .filter(([, to, files]) => files === ALL && !GENERIC.includes(to))
      .map(([from, to]) => `${from} -> ${to}`),
    []
  );
});

test('every entry of every row is imported by some file of its box', () => {
  const taken = new Map<string, Set<string>>();
  for (const file of codeIn('src')) {
    const from = boxOf(file);
    for (const target of importsOf(file)) {
      const to = boxOf(target);
      if (!from || !to || to === from) continue;
      const key = `${from} -> ${to}`,
        seen = taken.get(key) ?? new Set();
      seen.add(target.slice(`src/${to}/`.length));
      taken.set(key, seen);
    }
  }
  const stale = arrows().flatMap(([from, to, files]) => {
    const seen = [...(taken.get(`${from} -> ${to}`) ?? [])];
    if (files === ALL) return seen.length > 0 ? [] : [`${from} -> ${to}`];
    return files
      .filter((entry) =>
        entry.endsWith('/')
          ? !seen.some((f) => f.startsWith(entry))
          : !seen.includes(entry)
      )
      .map((entry) => `${from} -> ${to}: ${entry}`);
  });
  assert.deepEqual(stale, []);
});
