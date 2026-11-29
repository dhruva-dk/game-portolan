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

const PARSED = new Map<string, ts.SourceFile>();

export function parsed(file: string): ts.SourceFile {
  const known = PARSED.get(file);
  if (known) return known;
  const source = ts.createSourceFile(
    file,
    textOf(file),
    ts.ScriptTarget.Latest,
    true
  );
  PARSED.set(file, source);
  return source;
}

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
          throw new TypeError(`A table holds only plain keys: ${p.getText()}`);
        return [p.name.text, valueOf(p.initializer)];
      })
    );
  if (ts.isArrayLiteralExpression(node)) return node.elements.map(valueOf);
  if (ts.isStringLiteral(node)) return node.text;
  if (ts.isIdentifier(node) && node.text === 'ALL') return ALL;
  throw new TypeError(`A table holds only names and lists: ${node.getText()}`);
}

function recordOf(name: string): unknown {
  const source = parsed('eslint.config.js');
  for (const statement of source.statements)
    if (ts.isVariableStatement(statement))
      for (const d of statement.declarationList.declarations)
        if (ts.isIdentifier(d.name) && d.name.text === name && d.initializer)
          return valueOf(d.initializer);
  throw new Error(`eslint.config.js names no ${name} table`);
}

export const boxesTable = (): Record<string, Row> =>
  recordOf('BOXES') as Record<string, Row>;

export interface Content {
  readonly why: string;
  readonly pinned: string;
}

export const contentTable = (): Record<string, Content> =>
  recordOf('CONTENT_IN') as Record<string, Content>;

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

export const EVERY = '*';

const exported = (node: ts.Node): boolean =>
  ts.canHaveModifiers(node) &&
  (ts.getModifiers(node) ?? []).some(
    (m) => m.kind === ts.SyntaxKind.ExportKeyword
  );

function bound(name: ts.BindingName, out: ts.Identifier[]): void {
  if (ts.isIdentifier(name)) out.push(name);
  else
    for (const element of name.elements)
      if (!ts.isOmittedExpression(element)) bound(element.name, out);
}

function declaredBy(source: ts.SourceFile): ts.Identifier[] {
  const out: ts.Identifier[] = [];
  for (const s of source.statements) {
    if (!exported(s)) continue;
    if (ts.isVariableStatement(s))
      for (const d of s.declarationList.declarations) bound(d.name, out);
    else if (
      (ts.isFunctionDeclaration(s) ||
        ts.isClassDeclaration(s) ||
        ts.isInterfaceDeclaration(s) ||
        ts.isTypeAliasDeclaration(s) ||
        ts.isEnumDeclaration(s) ||
        ts.isModuleDeclaration(s)) &&
      s.name &&
      ts.isIdentifier(s.name)
    )
      out.push(s.name);
  }
  return out;
}

export function exportsOf(file: string): string[] {
  const source = parsed(file),
    names = declaredBy(source).map((id) => id.text);
  for (const s of source.statements)
    if (
      ts.isExportDeclaration(s) &&
      s.exportClause &&
      ts.isNamedExports(s.exportClause)
    )
      for (const e of s.exportClause.elements) names.push(e.name.text);
  return names;
}

const naming = (node: ts.Identifier): boolean => {
  const p = node.parent;
  return (
    (ts.isPropertyAccessExpression(p) && p.name === node) ||
    (ts.isQualifiedName(p) && p.right === node) ||
    ((ts.isPropertyAssignment(p) ||
      ts.isPropertySignature(p) ||
      ts.isPropertyDeclaration(p) ||
      ts.isMethodDeclaration(p) ||
      ts.isMethodSignature(p) ||
      ts.isGetAccessorDeclaration(p) ||
      ts.isSetAccessorDeclaration(p) ||
      ts.isEnumMember(p)) &&
      p.name === node) ||
    (ts.isBindingElement(p) && p.propertyName === node) ||
    ts.isExportSpecifier(p) ||
    ts.isImportSpecifier(p)
  );
};

export function usedInside(file: string): Set<string> {
  const source = parsed(file),
    own = new Set(declaredBy(source)),
    out = new Set<string>();
  for (const node of nodesOf(source))
    if (ts.isIdentifier(node) && !own.has(node) && !naming(node))
      out.add(node.text);
  return out;
}

function namespaceUses(source: ts.SourceFile, alias: string): string[] {
  const out: string[] = [];
  for (const node of nodesOf(source)) {
    if (!ts.isIdentifier(node) || node.text !== alias) continue;
    const p = node.parent;
    if (ts.isNamespaceImport(p)) continue;
    if (ts.isPropertyAccessExpression(p) && p.expression === node)
      out.push(p.name.text);
    else if (ts.isQualifiedName(p) && p.left === node) out.push(p.right.text);
    else return [EVERY];
  }
  return out;
}

function dynamicNames(call: ts.CallExpression): string[] {
  const at = ts.isAwaitExpression(call.parent)
    ? call.parent.parent
    : call.parent;
  if (ts.isVariableDeclaration(at) && ts.isObjectBindingPattern(at.name))
    return at.name.elements.map((e) => {
      const key = e.propertyName ?? e.name;
      return ts.isIdentifier(key) ? key.text : EVERY;
    });
  return [EVERY];
}

const qualified = (name: ts.EntityName): string =>
  ts.isIdentifier(name) ? name.text : qualified(name.left);

export function takenBy(file: string): Map<string, Set<string>> {
  const source = parsed(file),
    out = new Map<string, Set<string>>();
  const take = (from: ts.Node | undefined, names: string[]) => {
    if (!from || !ts.isStringLiteral(from) || !from.text.startsWith('.'))
      return;
    const target = normalize(join(dirname(file), from.text.split('?')[0]));
    const seen = out.get(target) ?? new Set();
    for (const n of names) seen.add(n);
    out.set(target, seen);
  };
  for (const s of source.statements) {
    if (ts.isImportDeclaration(s)) {
      const c = s.importClause,
        names: string[] = [];
      if (c?.name) names.push('default');
      const named = c?.namedBindings;
      if (named && ts.isNamespaceImport(named))
        names.push(...namespaceUses(source, named.name.text));
      else if (named)
        for (const e of named.elements)
          names.push((e.propertyName ?? e.name).text);
      take(s.moduleSpecifier, names);
    } else if (ts.isExportDeclaration(s)) {
      const c = s.exportClause;
      take(
        s.moduleSpecifier,
        c && ts.isNamedExports(c)
          ? c.elements.map((e) => (e.propertyName ?? e.name).text)
          : [EVERY]
      );
    }
  }
  for (const node of nodesOf(source))
    if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword
    )
      take(node.arguments[0], dynamicNames(node));
    else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument))
      take(node.argument.literal, [
        node.qualifier ? qualified(node.qualifier) : EVERY,
      ]);
  return out;
}

export function takersOf(
  files: readonly string[]
): (file: string, name: string) => string[] {
  const takers = new Map<string, Set<string>>();
  for (const file of files)
    for (const [target, names] of takenBy(file))
      for (const name of names) {
        const key = `${target} ${name}`,
          seen = takers.get(key) ?? new Set();
        seen.add(file);
        takers.set(key, seen);
      }
  return (file, name) =>
    [
      ...new Set([
        ...(takers.get(`${file} ${name}`) ?? []),
        ...(takers.get(`${file} ${EVERY}`) ?? []),
      ]),
    ].filter((taker) => taker !== file);
}

const typeOnly = (
  bindings: ts.NamedImportBindings | ts.NamedExportBindings | undefined
): boolean =>
  bindings !== undefined &&
  (ts.isNamedImports(bindings) || ts.isNamedExports(bindings)) &&
  bindings.elements.length > 0 &&
  bindings.elements.every((e) => e.isTypeOnly);

export function valueImportsOf(file: string): string[] {
  const out: string[] = [];
  const source = parsed(file);
  for (const node of nodesOf(source))
    if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments[0] &&
      ts.isStringLiteral(node.arguments[0]) &&
      node.arguments[0].text.startsWith('.')
    )
      out.push(
        normalize(join(dirname(file), node.arguments[0].text.split('?')[0]))
      );
  for (const s of source.statements) {
    const from = ts.isImportDeclaration(s)
      ? s.importClause?.isTypeOnly ||
        (!s.importClause?.name && typeOnly(s.importClause?.namedBindings))
        ? undefined
        : s.moduleSpecifier
      : ts.isExportDeclaration(s) && !s.isTypeOnly && !typeOnly(s.exportClause)
        ? s.moduleSpecifier
        : undefined;
    if (from && ts.isStringLiteral(from) && from.text.startsWith('.'))
      out.push(normalize(join(dirname(file), from.text.split('?')[0])));
  }
  return out;
}

export function tableOf(name: string): Record<string, string> {
  for (const s of parsed('eslint.config.js').statements)
    if (ts.isVariableStatement(s))
      for (const d of s.declarationList.declarations)
        if (
          ts.isIdentifier(d.name) &&
          d.name.text === name &&
          d.initializer &&
          ts.isObjectLiteralExpression(d.initializer)
        )
          return Object.fromEntries(
            d.initializer.properties.map((p) => {
              if (!ts.isPropertyAssignment(p) || !ts.isStringLiteral(p.name))
                throw new TypeError(`${name} names paths: ${p.getText()}`);
              return [p.name.text, p.initializer.getText()];
            })
          );
  throw new Error(`eslint.config.js names no ${name} table`);
}
