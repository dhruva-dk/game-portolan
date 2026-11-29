import { test } from 'node:test';
import assert from 'node:assert/strict';
import { codeIn, valueImportsOf } from './tree.ts';

function cyclesIn(files: readonly string[]): string[][] {
  const known = new Set(files),
    next = new Map(
      files.map((f) => [f, valueImportsOf(f).filter((t) => known.has(t))])
    ),
    order = new Map<string, number>(),
    low = new Map<string, number>(),
    stack: string[] = [],
    held = new Set<string>(),
    found: string[][] = [];
  const visit = (file: string) => {
    order.set(file, order.size);
    low.set(file, order.get(file)!);
    stack.push(file);
    held.add(file);
    for (const to of next.get(file) ?? []) {
      if (!order.has(to)) visit(to);
      if (held.has(to)) low.set(file, Math.min(low.get(file)!, low.get(to)!));
    }
    if (low.get(file) !== order.get(file)) return;
    const ring: string[] = [];
    for (let top = ''; top !== file; ) {
      top = stack.pop()!;
      held.delete(top);
      ring.push(top);
    }
    if (ring.length > 1 || next.get(file)?.includes(file))
      found.push(ring.sort());
  };
  for (const file of files) if (!order.has(file)) visit(file);
  return found;
}

test('no file in src reaches itself through the values it imports', () => {
  assert.deepEqual(
    cyclesIn(codeIn('src').filter((f) => f.endsWith('.ts'))),
    []
  );
});

test('a type-only import is no edge, a value import is, and so is a dynamic import', () => {
  assert.ok(valueImportsOf('src/app/compose.ts').includes('src/app/demo.ts'));
  assert.ok(
    !valueImportsOf('src/career/guide/lobby.ts').includes(
      'src/career/guide/said.ts'
    )
  );
  assert.ok(
    valueImportsOf('src/career/known.ts').includes('src/career/guide/said.ts')
  );
});
