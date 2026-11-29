import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import ts from 'typescript';
import { ROOT, codeIn, lineAt, nodesOf, parsed } from './tree.ts';

function listed(name: string): string[] {
  for (const s of parsed('eslint.config.js').statements)
    if (ts.isVariableStatement(s))
      for (const d of s.declarationList.declarations)
        if (
          ts.isIdentifier(d.name) &&
          d.name.text === name &&
          d.initializer &&
          ts.isArrayLiteralExpression(d.initializer)
        )
          return d.initializer.elements.map((e) => {
            if (!ts.isStringLiteral(e))
              throw new TypeError(`${name} holds only paths: ${e.getText()}`);
            return e.text;
          });
  throw new Error(`eslint.config.js names no ${name} list`);
}

const MUTATING = new Set([
  'push',
  'pop',
  'shift',
  'unshift',
  'splice',
  'sort',
  'reverse',
  'fill',
  'copyWithin',
  'set',
  'add',
  'delete',
  'clear',
]);

const bare = (e: ts.Expression): ts.Expression =>
  ts.isParenthesizedExpression(e) ||
  ts.isAsExpression(e) ||
  ts.isSatisfiesExpression(e) ||
  ts.isNonNullExpression(e)
    ? bare(e.expression)
    : e;

const literal = (e: ts.Expression | undefined): boolean =>
  e !== undefined &&
  (ts.isArrayLiteralExpression(bare(e)) ||
    ts.isObjectLiteralExpression(bare(e)));

function rootOf(e: ts.Expression): ts.Identifier | undefined {
  let at = bare(e);
  while (ts.isPropertyAccessExpression(at) || ts.isElementAccessExpression(at))
    at = bare(at.expression);
  return ts.isIdentifier(at) ? at : undefined;
}

const reached = (e: ts.Expression): boolean => {
  const at = bare(e);
  return ts.isPropertyAccessExpression(at) || ts.isElementAccessExpression(at);
};

function targetsOf(e: ts.Expression): ts.Expression[] {
  const at = bare(e);
  if (ts.isArrayLiteralExpression(at))
    return at.elements.flatMap((x) =>
      ts.isOmittedExpression(x)
        ? []
        : targetsOf(ts.isSpreadElement(x) ? x.expression : x)
    );
  if (ts.isObjectLiteralExpression(at))
    return at.properties.flatMap((p) =>
      ts.isPropertyAssignment(p)
        ? targetsOf(p.initializer)
        : ts.isSpreadAssignment(p)
          ? targetsOf(p.expression)
          : []
    );
  if (
    ts.isBinaryExpression(at) &&
    at.operatorToken.kind === ts.SyntaxKind.EqualsToken
  )
    return targetsOf(at.left);
  return reached(at) ? [at] : [];
}

const assigning = (k: ts.SyntaxKind): boolean =>
  k >= ts.SyntaxKind.FirstAssignment && k <= ts.SyntaxKind.LastAssignment;

const stepping = (k: ts.SyntaxKind): boolean =>
  k === ts.SyntaxKind.PlusPlusToken || k === ts.SyntaxKind.MinusMinusToken;

const OUTPUT_NAMES = new Set(['out', 'into']);

interface Flow {
  from: ts.Symbol;
  to: readonly ts.Symbol[] | 'written';
  hit: string;
}

function boundBy(name: ts.BindingName, out: ts.Identifier[]): ts.Identifier[] {
  if (ts.isIdentifier(name)) out.push(name);
  else
    for (const e of name.elements)
      if (!ts.isOmittedExpression(e)) boundBy(e.name, out);
  return out;
}

function written(program: ts.Program, files: readonly string[]): string[] {
  const checker = program.getTypeChecker(),
    sources = files.flatMap((f) => program.getSourceFile(f) ?? []);
  const named = (id: ts.Node): ts.Symbol | undefined => {
    const s = checker.getSymbolAtLocation(id);
    return s && s.flags & ts.SymbolFlags.Alias
      ? checker.getAliasedSymbol(s)
      : s;
  };
  const kept = new Map<ts.Symbol, string>(),
    tracked = new Map<ts.Symbol, ts.Symbol>();
  for (const source of sources)
    for (const s of source.statements)
      if (ts.isVariableStatement(s))
        for (const d of s.declarationList.declarations) {
          const symbol = named(d.name);
          if (ts.isIdentifier(d.name) && symbol && literal(d.initializer)) {
            kept.set(symbol, d.name.text);
            tracked.set(symbol, symbol);
          }
        }
  const targetOf = (e: ts.Expression): ts.Symbol | undefined => {
    const id = rootOf(e),
      symbol = id && named(id);
    return symbol && tracked.get(symbol);
  };
  const follow = (name: ts.BindingName, from: ts.Expression | undefined) => {
    const target = from && targetOf(from),
      at = from && bare(from);
    if (!target || !at || !(ts.isIdentifier(at) || reached(at))) return;
    for (const id of boundBy(name, [])) {
      const symbol = named(id);
      if (symbol) tracked.set(symbol, target);
    }
  };
  const paramsOf = (p: ts.ParameterDeclaration): ts.Symbol[] =>
    boundBy(p.name, []).flatMap((id) => named(id) ?? []);
  const receiver = (
    call: ts.CallExpression | ts.NewExpression,
    i: number
  ): readonly ts.Symbol[] | 'written' | undefined => {
    const decl = checker.getResolvedSignature(call)?.declaration;
    if (!decl || ts.isJSDocSignature(decl)) return undefined;
    const ps = decl.parameters,
      last = ps[ps.length - 1],
      p = ps[i] ?? (last?.dotDotDotToken ? last : undefined);
    if (!p) return undefined;
    const body = 'body' in decl && decl.body !== undefined,
      ours = files.includes(decl.getSourceFile().fileName);
    if (body) return paramsOf(p);
    return ours && ts.isIdentifier(p.name) && OUTPUT_NAMES.has(p.name.text)
      ? 'written'
      : undefined;
  };
  const flows: Flow[] = [];
  for (const source of sources) {
    const where = (at: ts.Node) =>
      `${relative(ROOT, source.fileName)}:${lineAt(source, at.getStart())}`;
    const note = (
      at: ts.Node,
      e: ts.Expression,
      how: string,
      to: Flow['to'] = 'written'
    ) => {
      const from = targetOf(e);
      if (from)
        flows.push({
          from,
          to,
          hit: `${where(at)} ${kept.get(from) ?? ''} ${how}`,
        });
    };
    for (const n of nodesOf(source)) {
      if (ts.isParameter(n))
        for (const symbol of paramsOf(n)) tracked.set(symbol, symbol);
      if (ts.isVariableDeclaration(n)) {
        const list = n.parent,
          loop = list.parent;
        if (ts.isForOfStatement(loop) && loop.initializer === list) {
          const target = targetOf(loop.expression);
          if (target)
            for (const id of boundBy(n.name, [])) {
              const symbol = named(id);
              if (symbol) tracked.set(symbol, target);
            }
        } else follow(n.name, n.initializer);
      }
      if (ts.isBinaryExpression(n) && assigning(n.operatorToken.kind))
        for (const target of targetsOf(n.left)) note(n, target, 'assigned');
      if (
        (ts.isPrefixUnaryExpression(n) || ts.isPostfixUnaryExpression(n)) &&
        stepping(n.operator) &&
        reached(n.operand)
      )
        note(n, n.operand, 'stepped');
      if (ts.isDeleteExpression(n)) note(n, n.expression, 'deleted from');
      if (
        ts.isCallExpression(n) &&
        ts.isPropertyAccessExpression(n.expression)
      ) {
        const method = n.expression.name.text,
          on = n.expression.expression;
        if (MUTATING.has(method)) note(n, on, `changed by .${method}()`);
        if (
          ts.isIdentifier(on) &&
          on.text === 'Object' &&
          (method === 'assign' || method === 'defineProperty') &&
          n.arguments[0]
        )
          note(n, n.arguments[0], `changed by Object.${method}()`);
      }
      if ((ts.isCallExpression(n) || ts.isNewExpression(n)) && n.arguments)
        n.arguments.forEach((a, i) => {
          const to = targetOf(a) && receiver(n, i);
          if (to) note(n, a, 'passed to be written', to);
        });
    }
  }
  const changed = new Set<ts.Symbol>();
  for (let grew = true; grew; ) {
    grew = false;
    for (const f of flows)
      if (
        !changed.has(f.from) &&
        (f.to === 'written' || f.to.some((s) => changed.has(s)))
      ) {
        changed.add(f.from);
        grew = true;
      }
  }
  return flows
    .filter(
      (f) =>
        kept.has(f.from) &&
        (f.to === 'written' || f.to.some((s) => changed.has(s)))
    )
    .map((f) => f.hit);
}

const programOf = (files: readonly string[]): ts.Program => {
  const config = ts.getParsedCommandLineOfConfigFile(
    join(ROOT, 'tsconfig.json'),
    {},
    { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => undefined }
  );
  return ts.createProgram(files, config?.options ?? { strict: true });
};

test('a module writes no literal of its own after making it, but the listed holders', () => {
  const holders = new Set(listed('MODULE_STATE_IN')),
    files = codeIn('src')
      .filter((f) => f.endsWith('.ts'))
      .map((f) => join(ROOT, f));
  assert.deepEqual(
    written(programOf(files), files).filter(
      (hit) => !holders.has(hit.slice(0, hit.indexOf(':')))
    ),
    []
  );
});

test('the check sees each way a literal is written, in its own file and in those that take it', () => {
  const dir = mkdtempSync(join(tmpdir(), 'written-'));
  const kept = join(dir, 'kept.ts'),
    taker = join(dir, 'taker.ts');
  writeFileSync(
    kept,
    [
      'export const xs: number[] = [0, 0];',
      'export const at: { n: number; list: number[] } = { n: 0, list: [] };',
      'export const still: readonly number[] = [1, 2];',
      'const into = (v: number, out: number[]) => ((out[0] = v), out);',
      'const read = (v: readonly number[]) => v[0];',
      'const relay = (o: number[]) => into(6, o);',
      'export const rows: { n: number }[] = [{ n: 0 }];',
      'export function go(): number {',
      '  xs[0] = 1;',
      '  at.n++;',
      '  at.list.push(2);',
      '  [xs[1]] = [3];',
      '  into(4, xs);',
      '  const alias = at.list;',
      '  alias[0] = 5;',
      '  relay(at.list);',
      '  for (const row of rows) row.n = 7;',
      '  return read(still) + read(xs) + read(at.list);',
      '}',
    ].join('\n')
  );
  writeFileSync(
    taker,
    [
      "import { at, still, xs } from './kept.ts';",
      'type Fill = (seed: number, out: number[]) => void;',
      'export function also(fill: Fill): number {',
      '  Object.assign(at, { n: 1 });',
      '  delete xs[0];',
      '  fill(8, at.list);',
      '  return still[0];',
      '}',
    ].join('\n')
  );
  const files = [kept, taker],
    program = ts.createProgram(files, {
      strict: true,
      allowImportingTsExtensions: true,
      noEmit: true,
    });
  assert.deepEqual(
    written(program, files).map((hit) => hit.slice(hit.indexOf(':') + 1)),
    [
      '9 xs assigned',
      '10 at stepped',
      '11 at changed by .push()',
      '12 xs assigned',
      '13 xs passed to be written',
      '15 at assigned',
      '16 at passed to be written',
      '17 rows assigned',
      '4 at changed by Object.assign()',
      '5 xs deleted from',
      '6 at passed to be written',
    ]
  );
});
