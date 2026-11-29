import { test } from 'node:test';
import assert from 'node:assert/strict';
import { codeIn, exportsOf, takersOf, usedInside } from './tree.ts';

const STILL_UNUSED = ['src/sim/read.ts: Territory'];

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
  assert.deepEqual(unused, STILL_UNUSED);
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
