import { test } from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import { codeIn, filesIn, lineAt, nodesOf, parsed } from './tree.ts';

const VOICE = [
  'abeam',
  'aboard',
  'ahoy',
  'anchorage',
  'ashore',
  'astern',
  'avast',
  'becalm',
  'cargo',
  'consort',
  'finale',
  'flotsam',
  'founder',
  'grog',
  'gunner',
  'landlubber',
  'lash',
  'logbook',
  'loosed',
  'matey',
  'moor',
  'overboard',
  'purser',
  'shoal',
  'sounded',
  'sounder',
  'sounding',
  'soundings',
  'stow',
  'surveyor',
  'uncle',
  'watered',
];

const wordsOf = (name: string): string[] =>
  (name.match(/[A-Z]?[a-z]+|[A-Z]+(?![a-z])|\d+/g) ?? []).map((w) =>
    w.toLowerCase()
  );

const ENDINGS = ['', 's', 'd', 'ed', 'ing', 'er', 'est'];

const voiced = (name: string): string | undefined =>
  wordsOf(name).find((w) =>
    VOICE.some((v) => w.startsWith(v) && ENDINGS.includes(w.slice(v.length)))
  );

function namesIn(file: string): string[] {
  const source = parsed(file),
    out: string[] = [];
  for (const node of nodesOf(source)) {
    if (ts.isIdentifier(node) || ts.isPrivateIdentifier(node)) {
      if (voiced(node.text))
        out.push(`${file}:${lineAt(source, node.getStart())} ${node.text}`);
    } else if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === 'trace' &&
      node.arguments[0] &&
      ts.isStringLiteral(node.arguments[0]) &&
      voiced(node.arguments[0].text)
    )
      out.push(
        `${file}:${lineAt(source, node.getStart())} trace '${node.arguments[0].text}'`
      );
  }
  return out;
}

test('no identifier or trace channel in src, tests or tools speaks in the nautical voice', () => {
  assert.deepEqual(codeIn('src', 'tests', 'tools').flatMap(namesIn), []);
});

test('no file or folder name in src, tests or tools speaks in the nautical voice', () => {
  const paths = ['src', 'tests', 'tools'].flatMap(filesIn);
  assert.deepEqual(
    paths.filter((p) => p.split('/').some((part) => voiced(part))),
    []
  );
});
