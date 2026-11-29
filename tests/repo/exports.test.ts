import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boxOf, codeIn, exportsOf, takersOf, usedInside } from './tree.ts';

test('every name src exports is imported by another file or used in its own', () => {
  const takers = takersOf(codeIn('src', 'tests', 'tools'));
  const unused = codeIn('src')
    .filter((file) => file.endsWith('.ts'))
    .flatMap((file) => {
      const inside = usedInside(file);
      return exportsOf(file)
        .filter((name) => !inside.has(name) && takers(file, name).length === 0)
        .map((name) => `${file}: ${name}`);
    });
  assert.deepEqual(unused, []);
});

test('a name counts as used by an import of it or a use in its own file, not by the same word anywhere', () => {
  const inside = usedInside('src/ui/draw/marks.ts');
  assert.ok(!inside.has('laurel'));
  assert.ok(
    takersOf(['src/ui/lobby/lobby.ts'])('src/ui/draw/marks.ts', 'laurel')
      .length > 0
  );
  assert.deepEqual(
    takersOf(['src/ui/lobby/lobby.ts'])('src/ui/draw/marks.ts', 'die'),
    []
  );
});

const boxOfTest = (file: string): string | null => {
  const [root, top, sub] = file.split('/');
  if (root !== 'tests') return null;
  return top === 'ui' ? `ui/${sub}` : top;
};

const testOnly = (files: readonly string[], within: readonly string[]) => {
  const takers = takersOf(files);
  return within
    .filter((file) => file.startsWith('src/') && file.endsWith('.ts'))
    .flatMap((file) => {
      const inside = usedInside(file),
        box = boxOf(file);
      return exportsOf(file)
        .filter((name) => {
          const by = takers(file, name);
          return (
            !inside.has(name) &&
            by.length > 0 &&
            !by.some((f) => f.startsWith('src/')) &&
            !by.some((f) => boxOfTest(f) === box)
          );
        })
        .map((name) => `${file}: ${name}`);
    });
};

test('a name src exports and no src file uses is there for the tests of its own box', () => {
  const files = codeIn('src', 'tests', 'tools');
  assert.deepEqual(testOnly(files, files), []);
});

test("a test of another box taking a name does not make it the name's own unit under test", () => {
  const fit = 'src/career/fit.ts';
  assert.deepEqual(
    testOnly([fit, 'tests/app/demo.test.ts'], [fit]).filter((found) =>
      found.endsWith(': matchSetup')
    ),
    [`${fit}: matchSetup`]
  );
  assert.deepEqual(
    testOnly(
      [fit, 'tests/app/demo.test.ts', 'tests/career/fit.test.ts'],
      [fit]
    ),
    []
  );
});
