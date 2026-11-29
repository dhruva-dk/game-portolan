import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { ESLint } from 'eslint';
import { ROOT } from './tree.ts';

const eslint = new ESLint({ cwd: ROOT });

async function found(file: string, code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath: join(ROOT, file) });
  return result.messages.map((m) => `${m.line} ${m.ruleId}`);
}

test('a type the engine hands on is named, never derived from the maker that makes it', async () => {
  const code = [
    'const make = () => ({ n: 1 });',
    'export type Made = ReturnType<typeof make>;',
    'export type Taken = Parameters<typeof make>;',
    'export const twice = (m: ReturnType<typeof make>) => m.n;',
    'export interface Named { n: number }',
    'export type Keys = (typeof KEYS)[number];',
    "const KEYS = ['a'] as const;",
    '',
  ].join('\n');
  assert.deepEqual(await found('src/sim/made.ts', code), [
    '2 boxes/named',
    '3 boxes/named',
    '4 boxes/named',
  ]);
});

test('a tool reaches its own box and the boxes beneath it, never a box above or a test', async () => {
  const code = [
    "import { SEED } from '../../src/planet/world.ts';",
    "import { PLAYER } from '../../src/sim/match.ts';",
    "import type { Hands } from '../../src/career/fit.ts';",
    "import { runMatch } from '../app/match.ts';",
    "import { small } from '../../tests/sim/small.ts';",
    "import { outDir } from '../out.ts';",
    'export const all = [SEED, PLAYER, runMatch, small, outDir];',
    'export type Taken = Hands;',
    '',
  ].join('\n');
  assert.deepEqual(await found('tools/sim/made.ts', code), [
    '3 boxes/imports',
    '4 boxes/imports',
    '5 boxes/imports',
  ]);
});

test('a tool keeps no state, reads no wall time and rolls no unseeded dice outside the named tables', async () => {
  const code = [
    'let runs = 0;',
    'export const took = () => performance.now();',
    'export const roll = () => Math.random() + runs++;',
    '',
  ].join('\n');
  assert.deepEqual(await found('tools/sim/made.ts', code), [
    '1 boxes/state',
    '2 no-restricted-globals',
    '3 boxes/sources',
  ]);
  assert.deepEqual(await found('tools/stopwatch.ts', code), [
    '1 boxes/state',
    '3 boxes/sources',
  ]);
});
