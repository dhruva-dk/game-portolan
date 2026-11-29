import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, normalize, relative } from 'node:path';
import ts from 'typescript';

export const ROOT = join(import.meta.dirname, '..', '..');
export const ALL = '*';

export type Row = Record<string, readonly string[] | typeof ALL>;

export const filesIn = (folder: string): string[] =>
  readdirSync(join(ROOT, folder), { recursive: true, encoding: 'utf8' })
    .map((f) => `${folder}/${f}`)
    .filter((f) => /\.\w+$/.test(f));

export const foldersIn = (folder: string): string[] =>
  readdirSync(join(ROOT, folder), {
    recursive: true,
    encoding: 'utf8',
    withFileTypes: true,
  })
    .filter((d) => d.isDirectory())
    .map((d) => relative(ROOT, join(d.parentPath, d.name)));

export const codeIn = (...folders: string[]): string[] =>
  folders.flatMap(filesIn).filter((f) => /\.(ts|js|mjs)$/.test(f));

export const textOf = (file: string): string =>
  readFileSync(join(ROOT, file), 'utf8');

export const parsed = (file: string): ts.SourceFile =>
  ts.createSourceFile(file, textOf(file), ts.ScriptTarget.Latest, true);

export function importsOf(file: string): string[] {
  return ts
    .preProcessFile(textOf(file), true, true)
    .importedFiles.map((m) => m.fileName)
    .filter((name) => name.startsWith('.'))
    .map((name) => normalize(join(dirname(file), name.split('?')[0])));
}

export function boxOf(file: string): string | null {
  const parts = file.split('/');
  if (parts[0] !== 'src' || parts.length < 3) return null;
  return parts.slice(1, parts[1] === 'ui' ? 3 : 2).join('/');
}

function valueOf(node: ts.Expression): unknown {
  if (ts.isObjectLiteralExpression(node))
    return Object.fromEntries(
      node.properties.map((p) => {
        if (
          !ts.isPropertyAssignment(p) ||
          !(ts.isIdentifier(p.name) || ts.isStringLiteral(p.name))
        )
          throw new TypeError(`BOXES holds only plain keys: ${p.getText()}`);
        return [p.name.text, valueOf(p.initializer)];
      })
    );
  if (ts.isArrayLiteralExpression(node)) return node.elements.map(valueOf);
  if (ts.isStringLiteral(node)) return node.text;
  if (ts.isIdentifier(node) && node.text === 'ALL') return ALL;
  throw new TypeError(`BOXES holds only names and lists: ${node.getText()}`);
}

export function boxesTable(): Record<string, Row> {
  const source = parsed('eslint.config.js');
  for (const statement of source.statements)
    if (ts.isVariableStatement(statement))
      for (const d of statement.declarationList.declarations)
        if (ts.isIdentifier(d.name) && d.name.text === 'BOXES' && d.initializer)
          return valueOf(d.initializer) as Record<string, Row>;
  throw new Error('eslint.config.js names no BOXES table');
}

export function nodesOf(source: ts.SourceFile): ts.Node[] {
  const out: ts.Node[] = [];
  const walk = (node: ts.Node) => {
    out.push(node);
    for (const child of node.getChildren(source)) walk(child);
  };
  walk(source);
  return out;
}

export const lineAt = (source: ts.SourceFile, pos: number): number =>
  source.getLineAndCharacterOfPosition(pos).line + 1;
