import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

const ROOT = join(import.meta.dirname, '..', '..');
const FOLDERS = ['src/ui', 'src/app', 'tools/app', 'tests/ui', 'tests/app'];

const VOICE = new Set([
  'abeam',
  'aboard',
  'ahoy',
  'anchorage',
  'ashore',
  'becalm',
  'becalmed',
  'berth',
  'berthed',
  'berths',
  'casting',
  'founded',
  'founder',
  'founding',
  'harbor',
  'harbour',
  'lash',
  'lashed',
  'moor',
  'moored',
  'mooring',
  'sailed',
  'shoal',
  'sounding',
  'stow',
  'stowed',
  'uncle',
  'voyage',
]);

const OWNED_ELSEWHERE = new Set(['berths']);

const files = FOLDERS.flatMap((folder) =>
  readdirSync(join(ROOT, folder), { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.ts'))
    .map((f) => `${folder}/${f}`)
);

const parsed = (file: string) => {
  const text = readFileSync(join(ROOT, file), 'utf8');
  return {
    text,
    source: ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true),
  };
};

const words = (name: string): string[] =>
  name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((w) => w.toLowerCase());

const voiced = (name: string) => words(name).filter((w) => VOICE.has(w));

function declaredNames(source: ts.SourceFile): string[] {
  const names: string[] = [];
  const named = (n: ts.Node | undefined) => {
    if (n && (ts.isIdentifier(n) || ts.isPrivateIdentifier(n)))
      names.push(n.text);
  };
  const visit = (node: ts.Node) => {
    if (
      ts.isVariableDeclaration(node) ||
      ts.isFunctionDeclaration(node) ||
      ts.isParameter(node) ||
      ts.isPropertySignature(node) ||
      ts.isPropertyAssignment(node) ||
      ts.isPropertyDeclaration(node) ||
      ts.isMethodDeclaration(node) ||
      ts.isMethodSignature(node) ||
      ts.isTypeAliasDeclaration(node) ||
      ts.isInterfaceDeclaration(node) ||
      ts.isClassDeclaration(node) ||
      ts.isEnumDeclaration(node) ||
      ts.isBindingElement(node)
    )
      named(node.name);
    if (ts.isShorthandPropertyAssignment(node)) named(node.name);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return names;
}

function commentsIn(text: string, source: ts.SourceFile): string[] {
  const found = new Map<number, string>();
  const visit = (node: ts.Node) => {
    for (const r of ts.getLeadingCommentRanges(text, node.getFullStart()) ?? [])
      found.set(r.pos, text.slice(r.pos, r.end));
    for (const child of node.getChildren(source)) visit(child);
  };
  visit(source);
  return [...found.values()];
}

function channels(source: ts.SourceFile): string[] {
  const out: string[] = [];
  const visit = (node: ts.Node) => {
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      ['trace', 'edge', 'watch', 'later', 'wait', 'loop', 'tween'].includes(
        node.expression.text
      )
    ) {
      const [first] = node.arguments;
      if (first && ts.isStringLiteralLike(first)) out.push(first.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return out;
}

test('the shell and its tests carry no comments: what a comment would say, a name or a test says', () => {
  const found = files.flatMap((file) => {
    const { text, source } = parsed(file);
    return commentsIn(text, source).map((c) => `${file}: ${c.slice(0, 60)}`);
  });
  assert.deepEqual(found, []);
});

test('no name declared in the shell, no file name and no trace or timer channel uses the voice’s words', () => {
  const found = files.flatMap((file) => {
    const { source } = parsed(file);
    const named = [file, ...declaredNames(source), ...channels(source)];
    return named
      .filter((n) => !OWNED_ELSEWHERE.has(n) && voiced(n).length > 0)
      .map((n) => `${file}: ${n}`);
  });
  assert.deepEqual([...new Set(found)], []);
});

test('the voice’s words are found inside a name by its parts, not by its letters', () => {
  assert.deepEqual(voiced('mooredLoop'), ['moored']);
  assert.deepEqual(voiced('createFounding'), ['founding']);
  assert.deepEqual(voiced('flash'), []);
  assert.deepEqual(voiced('slash'), []);
  assert.deepEqual(voiced('src/app/moored-ship.ts'), ['moored']);
  assert.deepEqual(voiced('MOORED_SHIP'), ['moored']);
});
