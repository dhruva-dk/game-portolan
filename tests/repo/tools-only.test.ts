import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join, normalize } from 'node:path';
import ts from 'typescript';
import { codeIn, parsed } from './tree.ts';

const EVERY = '*';

function takenBy(file: string): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  const take = (from: ts.Expression | undefined, names: string[]) => {
    if (!from || !ts.isStringLiteral(from) || !from.text.startsWith('.'))
      return;
    const target = normalize(join(dirname(file), from.text.split('?')[0]));
    const seen = out.get(target) ?? new Set();
    for (const n of names) seen.add(n);
    out.set(target, seen);
  };
  for (const s of parsed(file).statements) {
    if (ts.isImportDeclaration(s)) {
      const c = s.importClause,
        names: string[] = [];
      if (c?.name) names.push('default');
      const bound = c?.namedBindings;
      if (bound && ts.isNamespaceImport(bound)) names.push(EVERY);
      else if (bound)
        for (const e of bound.elements)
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
  return out;
}

const exported = (node: ts.Node): boolean =>
  ts.canHaveModifiers(node) &&
  (ts.getModifiers(node) ?? []).some(
    (m) => m.kind === ts.SyntaxKind.ExportKeyword
  );

function exportsOf(file: string): string[] {
  const names: string[] = [];
  for (const s of parsed(file).statements) {
    if (ts.isExportDeclaration(s) && s.exportClause) {
      if (ts.isNamedExports(s.exportClause))
        for (const e of s.exportClause.elements) names.push(e.name.text);
    } else if (exported(s)) {
      if (ts.isVariableStatement(s))
        for (const d of s.declarationList.declarations) {
          if (ts.isIdentifier(d.name)) names.push(d.name.text);
        }
      else if (
        (ts.isFunctionDeclaration(s) ||
          ts.isClassDeclaration(s) ||
          ts.isInterfaceDeclaration(s) ||
          ts.isTypeAliasDeclaration(s) ||
          ts.isEnumDeclaration(s)) &&
        s.name
      )
        names.push(s.name.text);
    }
  }
  return names;
}

test('no name src exports is taken only by tools', () => {
  const takers = new Map<string, Set<string>>();
  for (const file of codeIn('src', 'tests', 'tools'))
    for (const [target, names] of takenBy(file))
      for (const name of names) {
        const key = `${target}: ${name}`,
          seen = takers.get(key) ?? new Set();
        seen.add(file);
        takers.set(key, seen);
      }
  const only = codeIn('src')
    .filter((f) => f.endsWith('.ts'))
    .flatMap((file) =>
      exportsOf(file)
        .map((name) => `${file}: ${name}`)
        .filter((key) => {
          const by = [
            ...(takers.get(key) ?? []),
            ...(takers.get(`${key.split(':')[0]}: ${EVERY}`) ?? []),
          ];
          return by.length > 0 && by.every((f) => f.startsWith('tools/'));
        })
    );
  assert.deepEqual(only, []);
});
