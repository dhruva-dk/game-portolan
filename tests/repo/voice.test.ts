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
  'berth',
  'cargo',
  'consort',
  'finale',
  'flotsam',
  'founded',
  'founder',
  'founding',
  'grog',
  'gunner',
  'harbor',
  'harbour',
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
  'stow',
  'surveyor',
  'uncle',
  'watered',
];

const wordsOf = (name: string): string[] =>
  (name.match(/[A-Z]?[a-z]+|[A-Z]+(?![a-z])|\d+/g) ?? []).map((w) =>
    w.toLowerCase()
  );

const formsOf = (word: string): string[] => {
  const stem = word.endsWith('e') ? word.slice(0, -1) : word;
  return [
    word,
    `${word}s`,
    `${word}es`,
    `${stem}ed`,
    `${stem}ing`,
    `${stem}ings`,
    `${stem}er`,
    `${stem}ers`,
  ];
};

const FORMS = new Set(VOICE.flatMap(formsOf));

const voiced = (name: string): string | undefined =>
  wordsOf(name).find((w) => FORMS.has(w));

const CHANNELS = ['trace', 'edge', 'watch', 'later', 'wait', 'loop', 'tween'];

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
      CHANNELS.includes(node.expression.text) &&
      node.arguments[0] &&
      ts.isStringLiteral(node.arguments[0]) &&
      voiced(node.arguments[0].text)
    )
      out.push(
        `${file}:${lineAt(source, node.getStart())} ${node.expression.text} '${node.arguments[0].text}'`
      );
  }
  return out;
}

test('no identifier or trace or timer channel in src, tests or tools speaks in the nautical voice', () => {
  assert.deepEqual(codeIn('src', 'tests', 'tools').flatMap(namesIn), []);
});

test('a voice word is caught in any of its forms and any casing, and only as a whole word', () => {
  for (const name of [
    'sounding',
    'Soundings',
    'SOUNDING_DEPTH',
    'harbored',
    'harbouring',
    'founders',
    'stowed',
    'stowing',
    'becalmed',
    'lashes',
    'cargoes',
  ])
    assert.ok(voiced(name), name);
  for (const name of ['sound', 'flash', 'slash', 'stowaway', 'founds'])
    assert.equal(voiced(name), undefined, name);
});

test('no file or folder name in src, tests or tools speaks in the nautical voice', () => {
  const paths = ['src', 'tests', 'tools'].flatMap(filesIn);
  assert.deepEqual(
    paths.filter((p) => p.split('/').some((part) => voiced(part))),
    []
  );
});
