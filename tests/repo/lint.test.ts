import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { ESLint } from 'eslint';
import { existsSync } from 'node:fs';
import { ROOT, filesIn, tableOf, textOf } from './tree.ts';

const eslint = new ESLint({ cwd: ROOT });

async function found(file: string, code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath: join(ROOT, file) });
  return result.messages.map((m) => `${m.line} ${m.ruleId}`);
}

test('a type any box hands on is named, never derived from the maker that makes it', async () => {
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
  const flagged = ['2 boxes/named', '3 boxes/named', '4 boxes/named'];
  assert.deepEqual(await found('src/sim/made.ts', code), flagged);
  assert.deepEqual(await found('src/ui/widgets/made.ts', code), flagged);
  assert.deepEqual(await found('src/app/made.ts', code), flagged);
});

test('a tuned number in the engine is named at the top of its module or sits in a tuning.ts, only the structural numbers and indexes are written bare, and a file in a content folder on CONTENT_IN keeps its numbers in place', async () => {
  const code = [
    'const RATE = 0.3;',
    'export const TUNE = { reach: 40, sides: [3, 4] };',
    'export const eased = (x: number) => x * RATE * 0.7;',
    'export const half = (x: number) => x * 0.5 - 1 + 2 * x;',
    'export const third = (xs: number[], i: number) => xs[i * 3 + 2];',
    'export const away = (x: number) => -40 + x;',
    'export const kind: 3 | 4 = 3 as const;',
    'export const keyed = { 7: 1 };',
    '',
  ].join('\n');
  assert.deepEqual(await found('src/math/made.ts', code), [
    '3 boxes/tuning',
    '6 boxes/tuning',
  ]);
  assert.deepEqual(await found('src/render/sky/tuning.ts', code), []);
  assert.deepEqual(await found('src/render/ship/form/hull.ts', code), []);
  assert.deepEqual(await found('src/audio/sounds/made.ts', code), []);
  assert.deepEqual(await found('src/ui/made.ts', code), []);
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

test('no code in src keeps a let a nested function holds or writes a captured object, array, map or set from one, but the named holders', async () => {
  const code = [
    'export function view(el: HTMLElement) {',
    '  let shown = 0;',
    '  let local = 0;',
    '  local += 1;',
    '  const s = { n: 0 }, rows: number[] = [], seen = new Map<string, number>();',
    "  const box = document.createElement('div');",
    '  const read = { n: local };',
    '  return () => {',
    '    shown++;',
    '    s.n = 1;',
    '    rows.push(1);',
    '    rows.length = 0;',
    "    seen.set('a', 1);",
    '    Object.assign(s, { n: 2 });',
    "    box.textContent = String(read.n + rows[0] + (seen.get('a') ?? 0));",
    '    el.append(box);',
    '  };',
    '}',
    '',
  ].join('\n');
  const flagged = [
    '2 boxes/captured',
    '10 boxes/captured',
    '11 boxes/captured',
    '12 boxes/captured',
    '13 boxes/captured',
    '14 boxes/captured',
  ];
  assert.deepEqual(await found('src/ui/widgets/made.ts', code), flagged);
  assert.deepEqual(await found('src/app/made.ts', code), flagged);
  assert.deepEqual(await found('src/sim/made.ts', code), flagged);
  assert.deepEqual(await found('src/ui/base/hold.ts', code), []);
  assert.deepEqual(await found('src/play/game.ts', code), []);
});

const capturedIn = async (file: string): Promise<number> => {
  const [result] = await eslint.lintText(textOf(file), {
    filePath: join(ROOT, 'src/ui/widgets/held.ts'),
  });
  return result.messages.filter((m) => m.ruleId === 'boxes/captured').length;
};

test('each holder of captured state is a file there that still keeps some, so a holder made clean leaves the table', async () => {
  const holders = Object.keys(tableOf('HOLDERS_IN'));
  assert.ok(holders.length > 0);
  for (const file of holders) {
    assert.ok(existsSync(join(ROOT, file)), file);
    assert.ok(
      (await capturedIn(file)) > 0,
      `${file} keeps no captured state: take it off HOLDERS_IN`
    );
  }
});

const LAYOUT_SAID = 'Draw from your own numbers';

const EXEMPTS: Record<
  string,
  { readonly rules: readonly string[]; readonly said?: string }
> = {
  MODULE_STATE_IN: { rules: ['boxes/state'] },
  TOOL_STATE_IN: { rules: ['boxes/state'] },
  WALL_TIME_IN: {
    rules: ['no-restricted-globals', 'no-restricted-properties'],
  },
  TOOL_WALL_TIME_IN: {
    rules: ['no-restricted-globals', 'no-restricted-properties'],
  },
  LAYOUT_EXEMPT: { rules: ['no-restricted-syntax'], said: LAYOUT_SAID },
  LAYOUT_READ_IN: { rules: ['no-restricted-syntax'], said: LAYOUT_SAID },
};

const REASON = /['"`][^'"`]{20,}['"`]/;

const brokenUnnamed = async (
  file: string,
  rules: readonly string[],
  said = ''
): Promise<number> => {
  const [result] = await eslint.lintText(textOf(file), {
    filePath: join(ROOT, dirname(file), 'exempt-probe.ts'),
  });
  return result.messages.filter(
    (m) => rules.includes(m.ruleId ?? '') && m.message.startsWith(said)
  ).length;
};

test('each exemption names a file there, says why, and is still needed: the file breaks its rule under any other name', async () => {
  for (const [table, { rules, said }] of Object.entries(EXEMPTS)) {
    const entries = Object.entries(tableOf(table));
    assert.ok(entries.length > 0, `${table} is empty: remove the table`);
    for (const [file, why] of entries) {
      assert.ok(existsSync(join(ROOT, file)), `${table}: ${file} is gone`);
      assert.match(why, REASON, `${table}: ${file} gives no reason`);
      assert.ok(
        (await brokenUnnamed(file, rules, said)) > 0,
        `${file} no longer needs ${table}: take it off`
      );
    }
  }
});

test('each place three.js is let in says why and still imports it', () => {
  for (const [place, why] of Object.entries(tableOf('THREE_IN'))) {
    assert.match(why, REASON, `THREE_IN: ${place} gives no reason`);
    const files = place.endsWith('/') ? filesIn(place.slice(0, -1)) : [place];
    assert.ok(
      files.some((f) => /from 'three[/']/.test(textOf(f))),
      `${place} imports no three.js: take it off THREE_IN`
    );
  }
});
