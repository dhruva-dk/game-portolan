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
