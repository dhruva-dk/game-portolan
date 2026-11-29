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

const TITLED = ['test', 'describe', 'it'];

const textIn = (node: ts.Expression): string =>
  ts.isStringLiteralLike(node)
    ? node.text
    : ts.isTemplateExpression(node)
      ? [node.head.text, ...node.templateSpans.map((s) => s.literal.text)].join(
          ' '
        )
      : '';

const persisted = (node: ts.Node): boolean =>
  (ts.isPropertyAssignment(node.parent) &&
    node.parent.initializer === node &&
    ts.isIdentifier(node.parent.name) &&
    node.parent.name.text === 'id') ||
  (ts.isArrayLiteralExpression(node.parent) &&
    ts.isPropertyAssignment(node.parent.parent) &&
    ts.findAncestor(
      node,
      (up) =>
        ts.isVariableDeclaration(up) &&
        ts.isIdentifier(up.name) &&
        up.name.text === 'LINE_IDS'
    ) !== undefined);

function titlesIn(file: string): string[] {
  const source = parsed(file),
    out: string[] = [];
  for (const node of nodesOf(source))
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      TITLED.includes(node.expression.text) &&
      node.arguments[0]
    ) {
      const title = textIn(node.arguments[0]),
        word = title.split(/[^A-Za-z]+/).find((w) => voiced(w));
      if (word) out.push(`${file}:${lineAt(source, node.getStart())} ${word}`);
    }
  return out;
}

function idsIn(file: string): string[] {
  const source = parsed(file),
    out: string[] = [];
  for (const node of nodesOf(source))
    if (ts.isStringLiteral(node) && persisted(node) && voiced(node.text))
      out.push(`${file}:${lineAt(source, node.getStart())} '${node.text}'`);
  return out;
}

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

test('no test title in tests speaks in the nautical voice', () => {
  assert.deepEqual(codeIn('tests').flatMap(titlesIn), []);
});

test('no id a save keeps, a guide line or any other, speaks in the nautical voice', () => {
  assert.deepEqual(codeIn('src').flatMap(idsIn), []);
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
