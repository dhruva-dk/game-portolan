import { test } from 'node:test';
import assert from 'node:assert/strict';
import { codeIn, exportsOf, takersOf, usedInside } from './tree.ts';

const EXPECTED = [
  'src/livery/livery.ts: liveryAt',
  'src/math/sphere.ts: fromLatLon',
  'src/play/livery-look.ts: rivalLivery',
  'src/sim/controls.ts: STILL',
  'src/sim/depths.ts: watersAt',
  'src/sim/storm.ts: closedBy',
];

const toolsOnly = (files: readonly string[], within: readonly string[]) => {
  const takers = takersOf(files);
  return within
    .filter((file) => file.startsWith('src/') && file.endsWith('.ts'))
    .flatMap((file) => {
      const inside = usedInside(file);
      return exportsOf(file)
        .filter((name) => {
          const by = takers(file, name);
          return (
            !inside.has(name) &&
            by.some((f) => f.startsWith('tools/')) &&
            !by.some((f) => f.startsWith('src/'))
          );
        })
        .map((name) => `${file}: ${name}`);
    });
};

test('no name src exports is there only for tools: a tool takes it and no src file uses it, its own included', () => {
  const files = codeIn('src', 'tests', 'tools');
  assert.deepEqual(toolsOnly(files, files), EXPECTED);
});

test('a test taking a tool fixture does not make it product code', () => {
  assert.deepEqual(
    toolsOnly(
      ['src/sim/storm.ts', 'tests/sim/storm.test.ts', 'tools/sim/match.ts'],
      ['src/sim/storm.ts']
    ).filter((found) => found.endsWith(': closedBy')),
    ['src/sim/storm.ts: closedBy']
  );
});
